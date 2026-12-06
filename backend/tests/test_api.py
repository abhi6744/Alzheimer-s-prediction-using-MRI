"""End-to-end API tests: validation, PNG flow, preprocessed NIfTI flow, XAI."""

from __future__ import annotations

import time

import pytest

from conftest import FIXTURES, wait_for_job


def test_health_and_model_card(client):
    health = client.get("/api/health").json()
    assert health["status"] == "ok"
    assert health["model_loaded"] is True
    assert health["template_found"] is True
    assert health["model_input_shape"] == [None, 224, 224, 3]
    assert health["model_output_shape"] == [None, 1]

    card = client.get("/api/model-card").json()
    assert card["input_shape"] == [None, 224, 224, 3]
    assert card["validation"]["final_epoch"]["val_auc"] == 0.9309
    assert card["data"]["label_mapping"]["sigmoid_output"] == "P(CN)"
    assert "not a diagnostic device" in card["disclaimer"]


def test_rejects_wrong_content(client, tmp_path):
    bad = tmp_path / "fake.png"
    bad.write_bytes(b"not a png")
    with bad.open("rb") as fh:
        response = client.post("/api/jobs", files={"file": ("fake.png", fh, "image/png")})
    assert response.status_code == 400

    png = (FIXTURES / "slice_AD.png").read_bytes()
    mislabeled = tmp_path / "fake.nii.gz"
    mislabeled.write_bytes(png)
    with mislabeled.open("rb") as fh:
        response = client.post(
            "/api/jobs", files={"file": ("fake.nii.gz", fh, "application/gzip")}
        )
    assert response.status_code == 400

    empty = tmp_path / "empty.png"
    empty.write_bytes(b"")
    with empty.open("rb") as fh:
        response = client.post("/api/jobs", files={"file": ("empty.png", fh, "image/png")})
    assert response.status_code == 400


def test_inspect_then_create_from_draft(client):
    with (FIXTURES / "slice_CN.png").open("rb") as fh:
        inspected = client.post("/api/inspect", files={"file": ("slice_CN.png", fh, "image/png")})
    assert inspected.status_code == 200, inspected.text
    draft = inspected.json()
    assert draft["detected_type"] == "png"
    assert draft["is_probably_preprocessed"] is False
    assert draft["input_info"]["width"] == 224

    created = client.post(
        "/api/jobs",
        data={"draft_id": draft["draft_id"], "filename": draft["filename"]},
    )
    assert created.status_code == 202, created.text
    status = wait_for_job(client, created.json()["job_id"])
    assert status["stage"] == "ready", status["error"]
    assert status["prediction"]["label"] == "CN"
    assert status["prediction"]["p_cn"] > 0.9


def test_inspect_then_create_from_nifti_draft(client):
    """A two-segment suffix (.nii.gz) must survive the draft round trip."""
    with (FIXTURES / "preprocessed_AD.nii.gz").open("rb") as fh:
        inspected = client.post(
            "/api/inspect",
            files={"file": ("preprocessed_AD.nii.gz", fh, "application/octet-stream")},
        )
    assert inspected.status_code == 200, inspected.text
    draft = inspected.json()
    assert draft["detected_type"] == "nifti"
    assert draft["is_probably_preprocessed"] is True
    assert draft["draft_id"].endswith(".nii.gz")

    created = client.post(
        "/api/jobs",
        data={
            "draft_id": draft["draft_id"],
            "filename": draft["filename"],
            "already_preprocessed": "true",
        },
    )
    assert created.status_code == 202, created.text
    status = wait_for_job(client, created.json()["job_id"])
    assert status["stage"] == "ready", status["error"]
    assert status["prediction"]["label"] == "AD"


def test_png_job_flow(client):
    with (FIXTURES / "slice_AD.png").open("rb") as fh:
        created = client.post("/api/jobs", files={"file": ("slice_AD.png", fh, "image/png")})
    assert created.status_code == 202
    job_id = created.json()["job_id"]
    assert created.json()["detected_type"] == "png"

    status = wait_for_job(client, job_id)
    assert status["stage"] == "ready", status["error"]
    prediction = status["prediction"]
    assert prediction["label"] == "AD"
    assert prediction["p_cn"] < 0.5
    assert prediction["p_ad"] > 0.9
    assert prediction["sigmoid_is_probability_of"] == "CN"
    assert "not a diagnostic device" in status["disclaimer"]

    assert client.get(f"/api/jobs/{job_id}/slice").status_code == 200
    assert client.get(f"/api/jobs/{job_id}/preprocessed").status_code == 409
    assert client.get("/api/jobs/does-not-exist").status_code == 404


def test_preprocessed_nifti_job_flow(client):
    with (FIXTURES / "preprocessed_AD.nii.gz").open("rb") as fh:
        created = client.post(
            "/api/jobs",
            files={"file": ("preprocessed_AD.nii.gz", fh, "application/gzip")},
            data={"already_preprocessed": "true"},
        )
    assert created.status_code == 202
    job_id = created.json()["job_id"]
    assert created.json()["already_preprocessed"] is True

    status = wait_for_job(client, job_id)
    assert status["stage"] == "ready", status["error"]
    assert status["prediction"]["label"] == "AD"
    assert status["can_download_preprocessed"] is True
    assert status["has_orthogonal_preview"] is True
    assert status["preprocess_metadata"]["skipped"] is True

    pre = client.get(f"/api/jobs/{job_id}/preprocessed")
    assert pre.status_code == 200
    assert pre.headers["content-type"].startswith("application/gzip")
    assert pre.content[:2] == b"\x1f\x8b"
    assert client.get(f"/api/jobs/{job_id}/preview/orthogonal").status_code == 200

    client.delete(f"/api/jobs/{job_id}")
    assert client.get(f"/api/jobs/{job_id}").status_code == 404


def test_gradcampp_endpoint(client):
    with (FIXTURES / "slice_AD.png").open("rb") as fh:
        created = client.post("/api/jobs", files={"file": ("slice_AD.png", fh, "image/png")})
    job_id = created.json()["job_id"]
    assert wait_for_job(client, job_id)["stage"] == "ready"

    started = client.post(
        f"/api/jobs/{job_id}/xai/gradcampp", json={"quality": "standard"}
    )
    assert started.status_code == 200, started.text
    assert started.json()["method"] == "gradcampp"

    deadline = time.time() + 120
    record = {}
    while time.time() < deadline:
        record = client.get(f"/api/jobs/{job_id}").json()["xai"]["gradcampp"]
        if record["status"] in ("complete", "error", "timeout"):
            break
        time.sleep(0.5)
    assert record["status"] == "complete", record
    assert set(record["metadata"]["backbones"]) == {
        "resnet50",
        "efficientnetb0",
        "densenet121",
        "vgg16",
    }
    assert record["metadata"]["target_class"] == "AD"
    assert record["metadata"]["explained_output"] == "1 - P(CN)"
    assert len(record["images"]) == 5

    image = client.get(record["image_url"])
    assert image.status_code == 200
    assert image.headers["content-type"].startswith("image/png")
    assert image.content[:8] == b"\x89PNG\r\n\x1a\n"
