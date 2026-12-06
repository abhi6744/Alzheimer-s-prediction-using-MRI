"""Repeatable end-to-end verification against the running FastAPI app.

Run from the backend directory:

    ..\venv\Scripts\python.exe scripts\verify_e2e.py
    ..\venv\Scripts\python.exe scripts\verify_e2e.py --xai --raw

The script uses FastAPI's TestClient, so no network port is opened and no data
leaves the machine.  It prints a JSON report and writes it to
``docs/verification_e2e.json``.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))

FIXTURES = BACKEND_ROOT / "tests" / "fixtures"
DOCS = BACKEND_ROOT.parent / "docs"


def poll(client, job_id: str, stage_xai: str | None = None, timeout: float = 3600):
    deadline = time.time() + timeout
    while time.time() < deadline:
        status = client.get(f"/api/jobs/{job_id}").json()
        if stage_xai is None:
            if status["stage"] in ("ready", "error"):
                return status
        else:
            record = status.get("xai", {}).get(stage_xai)
            if record and record["status"] in ("complete", "error", "timeout"):
                return status
        time.sleep(0.5)
    raise TimeoutError(f"{job_id} did not finish")


def inspect(client, path: Path):
    """Use the same inspect -> draft -> job path the browser uses."""
    with path.open("rb") as handle:
        return client.post(
            "/api/inspect",
            files={"file": (path.name, handle, "application/octet-stream")},
        )


def run_flow(client, label: str, path: Path, preprocessed: str | None, report: dict):
    print(f"[{label}] inspecting {path.name}", flush=True)
    started = time.time()
    inspected = inspect(client, path)
    assert inspected.status_code == 200, inspected.text
    draft = inspected.json()
    print(
        f"[{label}] detected={draft['detected_type']} "
        f"probably_preprocessed={draft['is_probably_preprocessed']}",
        flush=True,
    )

    data = {"draft_id": draft["draft_id"], "filename": draft["filename"]}
    if preprocessed is not None:
        data["already_preprocessed"] = preprocessed
    response = client.post("/api/jobs", data=data)
    assert response.status_code == 202, response.text
    job_id = response.json()["job_id"]
    status = poll(client, job_id)
    elapsed = round(time.time() - started, 1)
    report[label] = {
        "job_id": job_id,
        "detected_type": draft["detected_type"],
        "is_probably_preprocessed": draft["is_probably_preprocessed"],
        "already_preprocessed": status["already_preprocessed"],
        "stage": status["stage"],
        "error": status["error"],
        "wall_seconds": elapsed,
        "timings": status["timings"],
        "preprocess_metadata": status.get("preprocess_metadata"),
        "prediction": status["prediction"],
        "can_download_preprocessed": status["can_download_preprocessed"],
        "has_orthogonal_preview": status["has_orthogonal_preview"],
    }
    print(
        f"[{label}] {status['stage']} in {elapsed}s label="
        f"{status['prediction']['label'] if status['prediction'] else None} "
        f"timings={status['timings']}",
        flush=True,
    )
    return job_id, status


def run_xai(client, job_id: str, methods: list[str], report: dict):
    for method in methods:
        started = time.time()
        response = client.post(f"/api/jobs/{job_id}/xai/{method}", json={"quality": "quick"})
        if response.status_code != 200:
            report[method] = {"status": "http_error", "detail": response.text}
            continue
        status = poll(client, job_id, stage_xai=method)
        record = status["xai"][method]
        result = {
            "status": record["status"],
            "wall_seconds": round(time.time() - started, 1),
            "reported_seconds": record["duration_seconds"],
            "error": record["error"],
            "images": list(record["images"]),
            "metadata": record["metadata"],
        }
        if record["image_url"]:
            image = client.get(record["image_url"])
            result["image_status"] = image.status_code
            result["image_bytes"] = len(image.content)
        report[method] = result
        print(f"[xai:{method}] {record['status']} in {result['wall_seconds']}s", flush=True)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--raw", action="store_true", help="also run the raw 3D NIfTI flow")
    parser.add_argument("--xai", action="store_true", help="run quick XAI methods on the PNG job")
    parser.add_argument("--shap", action="store_true", help="also run experimental SHAP")
    args = parser.parse_args()

    from fastapi.testclient import TestClient

    from app.main import app

    report: dict = {"purpose": "Bidirectional end-to-end verification", "flows": {}, "xai": {}}
    t0 = time.time()
    with TestClient(app) as client:
        report["startup_seconds"] = round(time.time() - t0, 1)

        png_job, _ = run_flow(
            client, "png", FIXTURES / "slice_AD.png", None, report["flows"]
        )
        pre_job, _ = run_flow(
            client,
            "preprocessed_nifti",
            FIXTURES / "preprocessed_AD.nii.gz",
            "true",
            report["flows"],
        )
        if args.raw:
            run_flow(
                client,
                "raw_nifti",
                FIXTURES / "raw_AD.nii.gz",
                "false",
                report["flows"],
            )
        if args.xai:
            methods = ["gradcampp", "occlusion", "lime"]
            if args.shap:
                methods.append("shap")
            run_xai(client, png_job, methods, report["xai"])

    report["total_seconds"] = round(time.time() - t0, 1)
    DOCS.mkdir(parents=True, exist_ok=True)
    out = DOCS / "verification_e2e.json"
    out.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    print(f"\nWrote {out}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
