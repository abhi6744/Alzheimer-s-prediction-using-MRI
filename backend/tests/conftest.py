"""Shared pytest fixtures.

Set the job storage directory *before* ``app.config`` is imported so tests
never touch real user jobs.
"""

from __future__ import annotations

import os
import tempfile
import time
from pathlib import Path

os.environ.setdefault("ALZ_STORAGE_DIR", str(Path(tempfile.gettempdir()) / "alzheimers-mri-app-tests"))
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")

import pytest  # noqa: E402

BACKEND_ROOT = Path(__file__).resolve().parents[1]
FIXTURES = Path(__file__).resolve().parent / "fixtures"


def wait_for_job(client, job_id: str, timeout: float = 300.0) -> dict:
    deadline = time.time() + timeout
    status = {}
    while time.time() < deadline:
        response = client.get(f"/api/jobs/{job_id}")
        assert response.status_code == 200, response.text
        status = response.json()
        if status["stage"] in ("ready", "error"):
            return status
        time.sleep(0.25)
    raise AssertionError(f"Job {job_id} did not finish in {timeout}s: {status}")


@pytest.fixture(scope="session")
def client():
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="session")
def model():
    from app.models.service import model_service

    model_service.warmup()
    return model_service
