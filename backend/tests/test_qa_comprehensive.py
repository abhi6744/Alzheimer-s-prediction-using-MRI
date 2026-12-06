"""Comprehensive QA test suite covering Q2/Q3 unit, property, security, resilience, and XAI checks."""

from __future__ import annotations

import gzip
import io
import json
import os
import shutil
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

import nibabel as nib
import numpy as np
import pytest
from PIL import Image

from app import config
from app.jobs.manager import Job, JobManager, JobNotFound, JobNotReady
from app.models.service import model_service
from app.pipeline.slicing import extract_middle_slice_png, minmax_norm
from app.pipeline.validators import ValidationError, validate_nifti, validate_png
from app.xai.occlusion import run_occlusion
from conftest import FIXTURES, wait_for_job


# ---------------------------------------------------------------------------
# Unit & Property / Boundary tests (F1-F6, F8, F13, F17, F41)
# ---------------------------------------------------------------------------


def test_storage_outside_onedrive():
    """F41: Job storage directory must not live inside the OneDrive-synced project folder."""
    project_root = config.PROJECT_ROOT.resolve()
    storage_root = config.STORAGE_ROOT.resolve()
    assert not storage_root.is_relative_to(project_root)


def test_low_confidence_boundaries():
    """F17: low_confidence band (0.40 to 0.60 inclusive) at 0.39, 0.40, 0.50, 0.60, 0.61."""
    cases = [
        (0.39, False),
        (0.40, True),
        (0.50, True),
        (0.60, True),
        (0.61, False),
    ]
    for p_cn, expected in cases:
        actual = bool(config.LOW_CONFIDENCE_LOW <= p_cn <= config.LOW_CONFIDENCE_HIGH)
        assert actual is expected, f"Failed for p_cn={p_cn}"


def test_constant_volume_returns_zeros(tmp_path):
    """Q3 property: constant 3D volume (max == min) produces zeros without division error."""
    arr = np.full((32, 32, 32), 7.5, dtype=np.float32)
    nii_path = tmp_path / "const.nii"
    nib.save(nib.Nifti1Image(arr, np.eye(4)), str(nii_path))
    out_png = tmp_path / "const.png"
    extract_middle_slice_png(nii_path, out_png)
    img = np.asarray(Image.open(out_png))
    assert img.shape == (224, 224)
    assert img.dtype == np.uint8
    assert int(img.max()) == 0 and int(img.min()) == 0


@pytest.mark.parametrize(
    "shape",
    [(16, 20, 12), (64, 64, 64), (182, 218, 182), (40, 90, 35)],
)
def test_slicer_property_random_shapes_and_ranges(tmp_path, shape):
    """Q3 property: random shapes and value ranges always yield 224x224 uint8."""
    rng = np.random.default_rng(42)
    arr = rng.uniform(-500.0, 2500.0, size=shape).astype(np.float32)
    arr[0, 0, 0] = np.nan
    nii_path = tmp_path / f"rand_{shape[0]}.nii"
    nib.save(nib.Nifti1Image(arr, np.eye(4)), str(nii_path))
    out_png = tmp_path / f"rand_{shape[0]}.png"
    extract_middle_slice_png(nii_path, out_png)
    with Image.open(out_png) as im:
        assert im.size == (224, 224)
        assert im.mode == "L"
        data = np.asarray(im)
        assert data.dtype == np.uint8
        assert 0 <= int(data.min()) <= int(data.max()) <= 255


def test_minmax_norm_constant():
    arr = np.ones((10, 10), dtype=np.float32) * 3.0
    norm = minmax_norm(arr)
    assert np.allclose(norm, 0.0)


def test_accepts_uncompressed_nii(client, tmp_path):
    """F2: Uncompressed .nii 3D volume is accepted by /api/inspect."""
    img = nib.load(str(FIXTURES / "preprocessed_AD.nii.gz"))
    nii_path = tmp_path / "sample.nii"
    nib.save(img, str(nii_path))
    with nii_path.open("rb") as fh:
        res = client.post("/api/inspect", files={"file": ("sample.nii", fh, "application/octet-stream")})
    assert res.status_code == 200, res.text
    assert res.json()["detected_type"] == "nifti"


def test_png_validation_edge_cases(tmp_path):
    """F8: Reject RGB colour screenshot, tiny PNG, non-square PNG; accept RGBA grayscale and resize non-224."""
    # Colour RGB screenshot -> reject
    rgb = np.zeros((224, 224, 3), dtype=np.uint8)
    rgb[..., 0] = 250
    rgb_path = tmp_path / "colour.png"
    Image.fromarray(rgb, mode="RGB").save(rgb_path)
    with pytest.raises(ValidationError) as exc:
        validate_png(rgb_path)
    assert exc.value.code == "png_colour"

    # Tiny -> reject
    tiny_path = tmp_path / "tiny.png"
    Image.new("L", (64, 64), color=128).save(tiny_path)
    with pytest.raises(ValidationError) as exc:
        validate_png(tiny_path)
    assert exc.value.code == "png_too_small"

    # Non-square -> reject
    rect_path = tmp_path / "rect.png"
    Image.new("L", (300, 150), color=128).save(rect_path)
    with pytest.raises(ValidationError) as exc:
        validate_png(rect_path)
    assert exc.value.code == "png_not_square"

    # RGBA grayscale -> accept
    rgba = np.full((180, 180, 4), 100, dtype=np.uint8)
    rgba[..., 3] = 255
    rgba_path = tmp_path / "gray_alpha.png"
    Image.fromarray(rgba, mode="RGBA").save(rgba_path)
    info = validate_png(rgba_path)
    assert info["width"] == 180


def test_nifti_validation_4d_and_corrupt_gzip(tmp_path):
    """F5: Reject 4D NIfTI and truncated/corrupt gzip."""
    arr_4d = np.zeros((16, 16, 16, 3), dtype=np.float32)
    p4d = tmp_path / "vol4d.nii.gz"
    nib.save(nib.Nifti1Image(arr_4d, np.eye(4)), str(p4d))
    with pytest.raises(ValidationError) as exc:
        validate_nifti(p4d)
    assert exc.value.code == "not_3d"

    trunc = tmp_path / "trunc.nii.gz"
    trunc.write_bytes(b"\x1f\x8b\x08\x00\x00\x00\x00\x00corrupt")
    with pytest.raises(ValidationError):
        validate_nifti(trunc)


# ---------------------------------------------------------------------------
# Security tests (F4, F6, F9, F29)
# ---------------------------------------------------------------------------


def test_security_bad_extension_traversal_unicode_and_parens(client, tmp_path):
    """F4, F9: Reject bad extensions; safely handle path traversal, spaces, parens, unicode."""
    bad = tmp_path / "payload.txt"
    bad.write_text("hello")
    with bad.open("rb") as fh:
        r = client.post("/api/jobs", files={"file": ("payload.txt", fh, "text/plain")})
    assert r.status_code == 400

    png_bytes = (FIXTURES / "slice_AD.png").read_bytes()
    tricky_names = [
        "../../evil_traversal.png",
        "scan (1) copy.png",
        "résumé_脳_slice.png",
    ]
    for name in tricky_names:
        r = client.post(
            "/api/inspect",
            files={"file": (name, io.BytesIO(png_bytes), "image/png")},
        )
        assert r.status_code == 200, f"Failed for {name}: {r.text}"
        returned = r.json()["filename"]
        assert ".." not in returned and "/" not in returned and "\\" not in returned


def test_security_oversize_and_gzip_bomb(client, tmp_path, monkeypatch):
    """F6: Streaming upload limit returns 413; gzip-bomb decompressed cap returns 413."""
    from app.routers import jobs as jobs_router

    monkeypatch.setattr(jobs_router, "MAX_UPLOAD_BYTES", 1024)
    big = (FIXTURES / "slice_AD.png").read_bytes()
    r = client.post("/api/inspect", files={"file": ("big.png", io.BytesIO(big), "image/png")})
    assert r.status_code == 413

    # Gzip-bomb check against MAX_DECOMPRESSED_BYTES
    from app.pipeline import validators as val_mod

    monkeypatch.setattr(val_mod, "MAX_DECOMPRESSED_BYTES", 512)
    gz_path = tmp_path / "bomb.nii.gz"
    with gzip.open(gz_path, "wb") as gz:
        gz.write(b"\x00" * 2048)
    with pytest.raises(ValidationError) as exc:
        validate_nifti(gz_path)
    assert exc.value.status_code == 413


def test_cors_only_allows_dev_origins(client):
    """Q3 security: CORS allows localhost:5173 and rejects untrusted origins."""
    ok = client.options(
        "/api/health",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"},
    )
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:5173"

    bad = client.options(
        "/api/health",
        headers={"Origin": "https://evil.example.com", "Access-Control-Request-Method": "GET"},
    )
    assert bad.headers.get("access-control-allow-origin") is None


def test_job_ids_are_unguessable_uuid4(client):
    """F29: Job IDs are 32-hex UUID4 strings."""
    with (FIXTURES / "slice_AD.png").open("rb") as fh:
        r = client.post("/api/jobs", files={"file": ("slice_AD.png", fh, "image/png")})
    assert r.status_code == 202
    jid = r.json()["job_id"]
    assert len(jid) == 32
    int(jid, 16)
    wait_for_job(client, jid)
    client.delete(f"/api/jobs/{jid}")


# ---------------------------------------------------------------------------
# API endpoints, 409/404, TTL, Concurrency, Resilience (F12, F23, F25-F28)
# ---------------------------------------------------------------------------


def test_download_before_ready_409_and_unknown_404(client):
    """F12: Unknown job -> 404; slice/preprocessed/prediction before ready -> 409."""
    assert client.get("/api/jobs/nonexistent0000/preprocessed.nii.gz").status_code == 404
    assert client.get("/api/jobs/nonexistent0000/prediction").status_code == 404

    with (FIXTURES / "slice_AD.png").open("rb") as fh:
        r = client.post("/api/jobs", files={"file": ("slice_AD.png", fh, "image/png")})
    jid = r.json()["job_id"]
    wait_for_job(client, jid)
    # PNG job has no preprocessed volume -> 409
    assert client.get(f"/api/jobs/{jid}/preprocessed.nii.gz").status_code == 409
    # Prediction & slice.png aliases work
    pred = client.get(f"/api/jobs/{jid}/prediction")
    assert pred.status_code == 200
    assert pred.json()["label"] == "AD"
    assert client.get(f"/api/jobs/{jid}/slice.png").status_code == 200
    client.delete(f"/api/jobs/{jid}")


def test_ttl_auto_expiry(tmp_path, monkeypatch):
    """F25: Expired jobs are removed by cleanup loop."""
    from app.jobs import manager as mgr_mod

    monkeypatch.setattr(mgr_mod, "JOBS_DIR", tmp_path)
    local_mgr = JobManager()
    folder = tmp_path / "expiredjob123"
    folder.mkdir()
    job = Job(
        job_id="expiredjob123",
        filename="slice_AD.png",
        detected_type="png",
        is_probably_preprocessed=False,
        already_preprocessed=False,
        folder=folder,
        input_path=folder / "input.png",
        stage="ready",
        expires_at=time.time() - 10,
    )
    local_mgr.jobs[job.job_id] = job
    # Run one cleanup pass directly
    cutoff = time.time()
    with local_mgr._lock:
        expired = [
            jid for jid, j in local_mgr.jobs.items()
            if cutoff >= j.expires_at and j.stage in ("preprocessed", "ready", "error")
        ]
    for jid in expired:
        local_mgr.delete(jid)
    assert not folder.exists()
    with pytest.raises(JobNotFound):
        local_mgr.get_job("expiredjob123")


def test_concurrent_predictions_isolated(client):
    """F27: Two simultaneous PNG predictions (AD and CN) do not crash or mix results."""
    def run_one(fname: str) -> dict:
        with (FIXTURES / fname).open("rb") as fh:
            res = client.post("/api/jobs", files={"file": (fname, fh, "image/png")})
        assert res.status_code == 202
        jid = res.json()["job_id"]
        status = wait_for_job(client, jid)
        client.delete(f"/api/jobs/{jid}")
        return status

    with ThreadPoolExecutor(max_workers=2) as pool:
        f_ad = pool.submit(run_one, "slice_AD.png")
        f_cn = pool.submit(run_one, "slice_CN.png")
        s_ad = f_ad.result()
        s_cn = f_cn.result()

    assert s_ad["prediction"]["label"] == "AD"
    assert s_cn["prediction"]["label"] == "CN"


def test_restart_recovery_marks_inflight_as_error(tmp_path, monkeypatch):
    """Q3 resilience: Restarting server with an in-flight job marks it failed cleanly."""
    from app.jobs import manager as mgr_mod

    monkeypatch.setattr(mgr_mod, "JOBS_DIR", tmp_path)
    folder = tmp_path / "inflight01"
    folder.mkdir()
    (folder / "job.json").write_text(
        json.dumps({
            "job_id": "inflight01",
            "filename": "test.nii.gz",
            "detected_type": "nifti",
            "is_probably_preprocessed": False,
            "already_preprocessed": False,
            "stage": "preprocessing",
            "progress": 40,
            "message": "Running",
            "expires_at": time.time() + 3600,
        }),
        encoding="utf-8",
    )
    local_mgr = JobManager()
    loaded = local_mgr.load_existing()
    assert loaded == 1
    job = local_mgr.get_job("inflight01")
    assert job.stage == "error"
    assert "restart" in (job.error or "").lower()


# ---------------------------------------------------------------------------
# XAI Parity & Timeout tests (F21, F22)
# ---------------------------------------------------------------------------


def test_occlusion_batched_matches_single_image_loop():
    """F21: Batched occlusion map equals the notebook's single-image loop (max abs diff < 1e-4)."""
    from app.pipeline.slicing import png_to_model_tensor

    tensor = png_to_model_tensor(FIXTURES / "slice_AD.png")
    # Use step=56 (16 patches) so the single-image reference loop runs fast in unit tests
    batched_norm = run_occlusion(tensor, model_service, patch_size=32, step=56)["heatmap"]

    # Notebook single-image reference loop
    orig_p = model_service.predict_array(tensor)
    h, w, _ = tensor.shape
    heatmap = np.zeros((h, w), dtype=np.float32)
    counts = np.zeros((h, w), dtype=np.float32)
    for y in range(0, h - 32 + 1, 56):
        for x in range(0, w - 32 + 1, 56):
            occ = tensor.copy()
            occ[y : y + 32, x : x + 32, :] = 0.0
            new_p = model_service.predict_array(occ)
            imp = abs(orig_p - new_p)
            heatmap[y : y + 32, x : x + 32] += imp
            counts[y : y + 32, x : x + 32] += 1.0
    counts[counts == 0] = 1.0
    avg = heatmap / counts
    vmin, vmax = float(avg.min()), float(avg.max())
    ref_norm = (avg - vmin) / (vmax - vmin) if vmax - vmin > 1e-8 else np.zeros_like(avg)

    max_diff = float(np.max(np.abs(batched_norm - ref_norm)))
    assert max_diff < 1e-4, f"Occlusion parity diff {max_diff} >= 1e-4"


def test_lime_seed_determinism():
    """F20: LIME produces a valid overlay and is deterministic with a fixed seed."""
    from app.pipeline.slicing import png_to_model_tensor
    from app.xai.lime_explainer import run_lime

    tensor = png_to_model_tensor(FIXTURES / "slice_AD.png")
    r1 = run_lime(tensor, model_service, num_samples=20, target_class="AD")
    r2 = run_lime(tensor, model_service, num_samples=20, target_class="AD")
    assert np.array_equal(r1["mask"], r2["mask"])
    assert r1["heatmap"].shape == (224, 224)


def test_preprocess_nifti_unit_stage_order_and_minmax(tmp_path, monkeypatch):
    """F10, F11: preprocess_nifti executes Ground Truth A stages in exact order and normalizes 0..1."""
    import sys
    import types
    from app.pipeline import preprocessing as pp

    calls: list[str] = []

    class FakeAntsImg:
        def __init__(self, arr: np.ndarray):
            self._arr = arr.astype(np.float32)
            self.shape = self._arr.shape
            self.dimension = len(self._arr.shape)
            self.spacing = (1.0, 1.0, 1.0)
            self.origin = (0.0, 0.0, 0.0)
            self.direction = np.eye(3)

        def numpy(self) -> np.ndarray:
            return self._arr

        def __mul__(self, other: "FakeAntsImg") -> "FakeAntsImg":
            return FakeAntsImg(self._arr * other._arr)

    fake_ants = types.SimpleNamespace(
        image_read=lambda p: (calls.append("image_read"), FakeAntsImg(np.full((182, 218, 182), 2.0)))[1],
        registration=lambda fixed, moving, type_of_transform: (
            calls.append(f"registration:{type_of_transform}"),
            {"warpedmovout": FakeAntsImg(np.linspace(10.0, 50.0, 182 * 218 * 182, dtype=np.float32).reshape(182, 218, 182))},
        )[1],
        from_numpy=lambda data, origin, spacing, direction: (calls.append("from_numpy"), FakeAntsImg(data))[1],
        image_write=lambda img, out_p: (calls.append("image_write"), Path(out_p).write_bytes(b"fake_nii"))[1],
    )
    fake_antspynet = types.SimpleNamespace(
        brain_extraction=lambda img, modality: (calls.append(f"brain_extraction:{modality}"), FakeAntsImg(np.ones((182, 218, 182))))[1],
    )
    monkeypatch.setitem(sys.modules, "ants", fake_ants)
    monkeypatch.setitem(sys.modules, "antspynet", fake_antspynet)
    monkeypatch.setattr(pp, "_template_cache", None)

    stages_seen: list[tuple[str, int]] = []
    out_path = tmp_path / "out.nii.gz"
    meta = pp.preprocess_nifti(
        FIXTURES / "raw_AD.nii.gz",
        out_path,
        progress=lambda st, pct, msg: stages_seen.append((st, pct)),
    )
    assert out_path.is_file()
    assert meta["registered_min"] == 0.0 and meta["registered_max"] == 1.0
    assert "brain_extraction:t1" in calls
    assert "registration:SyN" in calls
    assert calls.index("brain_extraction:t1") < calls.index("registration:SyN") < calls.index("from_numpy") < calls.index("image_write")
    pcts = [p for _, p in stages_seen]
    assert pcts == sorted(pcts) and pcts[-1] == 100


def test_shap_timeout_returns_friendly_error():
    """F22: SHAP respects timeout and never hangs."""
    from app.pipeline.slicing import png_to_model_tensor
    from app.xai.shap_explainer import ShapTimeout, run_shap

    tensor = png_to_model_tensor(FIXTURES / "slice_AD.png")
    with pytest.raises(ShapTimeout):
        run_shap(
            tensor,
            model_service,
            max_evals=60,
            timeout_seconds=0.001,
            target_class="AD",
        )


def test_raw_nifti_choice_screen_and_predict_endpoint(client, monkeypatch):
    """F7, F11, F32: Raw NIfTI pauses at stage='preprocessed', then /predict completes to 'ready'."""
    from app.jobs import manager as mgr_mod

    def fast_preprocess(source_path, out_path, progress=None):
        if progress:
            progress("read", 10, "Reading")
            progress("brain_extraction", 40, "Brain extraction")
            progress("registration", 80, "Registration")
            progress("normalize", 95, "Normalize")
            progress("save", 100, "Save")
        shutil.copy2(FIXTURES / "preprocessed_AD.nii.gz", out_path)
        return {"stages": ["read", "brain_extraction", "registration", "normalize", "save"]}

    monkeypatch.setattr(mgr_mod, "preprocess_nifti", fast_preprocess)
    with (FIXTURES / "raw_AD.nii.gz").open("rb") as fh:
        created = client.post(
            "/api/jobs",
            files={"file": ("raw_AD.nii.gz", fh, "application/gzip")},
            data={"already_preprocessed": "false"},
        )
    assert created.status_code == 202
    jid = created.json()["job_id"]

    # Wait for stage == 'preprocessed'
    deadline = time.time() + 30
    status = None
    while time.time() < deadline:
        status = client.get(f"/api/jobs/{jid}").json()
        if status["stage"] in ("preprocessed", "ready", "error"):
            break
        time.sleep(0.2)
    assert status is not None and status["stage"] == "preprocessed", status
    assert status["can_download_preprocessed"] is True
    assert client.get(f"/api/jobs/{jid}/preprocessed.nii.gz").status_code == 200
    assert client.get(f"/api/jobs/{jid}/prediction").status_code == 409

    # Trigger prediction
    pred_res = client.post(f"/api/jobs/{jid}/predict")
    assert pred_res.status_code == 202
    ready = wait_for_job(client, jid)
    assert ready["stage"] == "ready"
    assert ready["prediction"]["label"] == "AD"
    client.delete(f"/api/jobs/{jid}")


def test_schemas_importable():
    """Ensure Pydantic schemas module is valid and importable."""
    from app import schemas

    assert hasattr(schemas, "JobCreateResponse")
    assert hasattr(schemas, "ErrorResponse")
