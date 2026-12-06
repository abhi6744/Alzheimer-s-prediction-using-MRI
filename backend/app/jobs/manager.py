"""In-process job manager.

The API is job-based: every upload gets a ``job_id``, all long work happens on
background threads, and the client polls ``GET /api/jobs/{id}``.  Job folders
live under ``config.STORAGE_ROOT`` (outside the OneDrive-synced project folder)
and are deleted after ``JOB_TTL_SECONDS``.

Two single-worker pools are used on purpose:

* ``pipeline`` runs at most one 3D ANTs preprocessing job at a time.  Running
  two SyN registrations concurrently just makes both slower and risks memory
  pressure.
* ``xai`` serialises explanations for the same reason (one TF graph, one CPU).

All model calls are additionally serialised inside ``ModelService``.
"""

from __future__ import annotations

import json
import shutil
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from ..config import (
    AD_CLASS_INDEX,
    AD_PREDICTION_THRESHOLD,
    CLASSES,
    CLEANUP_INTERVAL_SECONDS,
    CN_CLASS_INDEX,
    DISCLAIMER,
    JOB_TTL_SECONDS,
    JOBS_DIR,
    LIME_DEFAULT_SAMPLES,
    LIME_QUICK_SAMPLES,
    LOW_CONFIDENCE_HIGH,
    LOW_CONFIDENCE_LOW,
    OCCLUSION_PATCH,
    OCCLUSION_STEP_QUICK,
    OCCLUSION_STEP_STANDARD,
    SHAP_DEFAULT_MAX_EVALS,
    SHAP_QUICK_MAX_EVALS,
    SHAP_TIMEOUT_SECONDS,
    SIGMOID_IS_PROBABILITY_OF,
    XAI_DISPLAY_NAMES,
)
from ..models.service import model_service
from ..pipeline.preprocessing import preprocess_nifti
from ..pipeline.slicing import (
    canonical_png,
    extract_middle_slice_png,
    extract_orthogonal_preview,
    png_to_model_tensor,
    png_to_uint8_rgb,
)
from ..pipeline.validators import (
    ValidationError,
    nifti_is_probably_preprocessed,
    validate_upload,
)
from ..xai.common import save_lime_overlay, save_overlay, save_raw_heatmap

QUALITY_QUICK = "quick"
QUALITY_STANDARD = "standard"


class JobNotFound(KeyError):
    pass


class JobNotReady(RuntimeError):
    pass


def _iso(timestamp: float) -> str:
    return datetime.fromtimestamp(timestamp, tz=UTC).isoformat()


def _url(job_id: str, method: str, key: str) -> str:
    return f"/api/jobs/{job_id}/xai/{method}/image?key={key}"


@dataclass
class XaiRecord:
    method: str
    status: str = "queued"
    progress: int = 0
    message: str = "Queued"
    error: str | None = None
    duration_seconds: float | None = None
    supported_class: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)
    image_files: dict[str, str] = field(default_factory=dict)
    images: dict[str, str] = field(default_factory=dict)
    image_url: str | None = None

    def to_status(self) -> dict:
        return {
            "method": self.method,
            "display_name": XAI_DISPLAY_NAMES.get(self.method, self.method),
            "status": self.status,
            "progress": int(self.progress),
            "message": self.message,
            "error": self.error,
            "image_url": self.image_url,
            "images": dict(self.images),
            "duration_seconds": self.duration_seconds,
            "supported_class": self.supported_class,
            "metadata": dict(self.metadata),
        }

    def to_json(self) -> dict:
        return {
            "method": self.method,
            "status": self.status,
            "progress": self.progress,
            "message": self.message,
            "error": self.error,
            "duration_seconds": self.duration_seconds,
            "supported_class": self.supported_class,
            "metadata": self.metadata,
            "image_files": self.image_files,
            "images": self.images,
            "image_url": self.image_url,
        }


@dataclass
class Job:
    job_id: str
    filename: str
    detected_type: str
    is_probably_preprocessed: bool
    already_preprocessed: bool
    folder: Path
    input_path: Path
    input_info: dict = field(default_factory=dict)
    stage: str = "queued"
    progress: int = 0
    message: str = "Queued"
    error: str | None = None
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)
    expires_at: float = field(default_factory=lambda: time.time() + JOB_TTL_SECONDS)
    preprocessed_path: Path | None = None
    slice_path: Path | None = None
    orthogonal_path: Path | None = None
    preprocessed_ready: bool = False
    slice_ready: bool = False
    prediction_ready: bool = False
    can_download_preprocessed: bool = False
    has_orthogonal_preview: bool = False
    timings: dict[str, float] = field(default_factory=dict)
    prediction: dict | None = None
    preprocess_metadata: dict = field(default_factory=dict)
    xai: dict[str, XaiRecord] = field(default_factory=dict)

    def to_status(self) -> dict:
        return {
            "job_id": self.job_id,
            "filename": self.filename,
            "detected_type": self.detected_type,
            "stage": self.stage,
            "progress": int(self.progress),
            "message": self.message,
            "error": self.error,
            "created_at": _iso(self.created_at),
            "updated_at": _iso(self.updated_at),
            "expires_at": _iso(self.expires_at),
            "is_probably_preprocessed": self.is_probably_preprocessed,
            "already_preprocessed": self.already_preprocessed,
            "preprocessed_ready": self.preprocessed_ready,
            "slice_ready": self.slice_ready,
            "prediction_ready": self.prediction_ready,
            "can_download_preprocessed": self.can_download_preprocessed,
            "has_orthogonal_preview": self.has_orthogonal_preview,
            "timings": dict(self.timings),
            "prediction": self.prediction,
            "input_info": dict(self.input_info),
            "preprocess_metadata": dict(self.preprocess_metadata),
            "xai": {name: rec.to_status() for name, rec in self.xai.items()},
            "disclaimer": DISCLAIMER,
        }

    def _relative(self, path: Path | None) -> str | None:
        if path is None:
            return None
        try:
            return str(path.relative_to(self.folder))
        except ValueError:
            return None

    def to_json(self) -> dict:
        return {
            "job_id": self.job_id,
            "filename": self.filename,
            "detected_type": self.detected_type,
            "is_probably_preprocessed": self.is_probably_preprocessed,
            "already_preprocessed": self.already_preprocessed,
            "stage": self.stage,
            "progress": self.progress,
            "message": self.message,
            "error": self.error,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
            "expires_at": self.expires_at,
            "input_file": self._relative(self.input_path),
            "preprocessed_file": self._relative(self.preprocessed_path),
            "slice_file": self._relative(self.slice_path),
            "orthogonal_file": self._relative(self.orthogonal_path),
            "preprocessed_ready": self.preprocessed_ready,
            "slice_ready": self.slice_ready,
            "prediction_ready": self.prediction_ready,
            "can_download_preprocessed": self.can_download_preprocessed,
            "has_orthogonal_preview": self.has_orthogonal_preview,
            "timings": self.timings,
            "prediction": self.prediction,
            "input_info": self.input_info,
            "preprocess_metadata": self.preprocess_metadata,
            "xai": {name: rec.to_json() for name, rec in self.xai.items()},
        }

    @classmethod
    def from_json(cls, folder: Path, data: dict) -> Job:
        def path(key: str) -> Path | None:
            value = data.get(key)
            return folder / value if value else None

        job = cls(
            job_id=data["job_id"],
            filename=data["filename"],
            detected_type=data["detected_type"],
            is_probably_preprocessed=bool(data.get("is_probably_preprocessed")),
            already_preprocessed=bool(data.get("already_preprocessed")),
            folder=folder,
            input_path=path("input_file") or folder / "input",
            input_info=data.get("input_info", {}),
            stage=data.get("stage", "error"),
            progress=int(data.get("progress", 0)),
            message=data.get("message", ""),
            error=data.get("error"),
            created_at=float(data.get("created_at", time.time())),
            updated_at=float(data.get("updated_at", time.time())),
            expires_at=float(data.get("expires_at", time.time() + JOB_TTL_SECONDS)),
            preprocessed_path=path("preprocessed_file"),
            slice_path=path("slice_file"),
            orthogonal_path=path("orthogonal_file"),
            preprocessed_ready=bool(data.get("preprocessed_ready")),
            slice_ready=bool(data.get("slice_ready")),
            prediction_ready=bool(data.get("prediction_ready")),
            can_download_preprocessed=bool(data.get("can_download_preprocessed")),
            has_orthogonal_preview=bool(data.get("has_orthogonal_preview")),
            timings=data.get("timings", {}),
            prediction=data.get("prediction"),
            preprocess_metadata=data.get("preprocess_metadata", {}),
        )
        for name, rec in data.get("xai", {}).items():
            job.xai[name] = XaiRecord(
                method=rec.get("method", name),
                status=rec.get("status", "error"),
                progress=int(rec.get("progress", 0)),
                message=rec.get("message", ""),
                error=rec.get("error"),
                duration_seconds=rec.get("duration_seconds"),
                supported_class=rec.get("supported_class"),
                metadata=rec.get("metadata", {}),
                image_files=rec.get("image_files", {}),
                images=rec.get("images", {}),
                image_url=rec.get("image_url"),
            )
        return job


class JobManager:
    def __init__(self) -> None:
        self.jobs: dict[str, Job] = {}
        self._lock = threading.RLock()
        self._pipeline_pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="alz-pipeline")
        self._xai_pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="alz-xai")
        self._pipeline_pending = 0
        self._stop = threading.Event()
        self._cleanup_thread: threading.Thread | None = None

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------
    def start_cleanup(self) -> None:
        if self._cleanup_thread is not None and self._cleanup_thread.is_alive():
            return
        self._stop.clear()
        self._cleanup_thread = threading.Thread(
            target=self._cleanup_loop, name="alz-cleanup", daemon=True
        )
        self._cleanup_thread.start()

    def stop_cleanup(self) -> None:
        self._stop.set()

    def _cleanup_loop(self) -> None:
        while not self._stop.wait(CLEANUP_INTERVAL_SECONDS):
            cutoff = time.time()
            with self._lock:
                expired = [
                    job_id
                    for job_id, job in self.jobs.items()
                    if cutoff >= job.expires_at
                    and job.stage in ("preprocessed", "ready", "error")
                ]
            for job_id in expired:
                try:
                    self.delete(job_id)
                except Exception:
                    pass

            # Inspected-but-never-submitted drafts are safe to remove after the
            # same TTL as a completed job.
            incoming = JOBS_DIR.parent / "incoming"
            if incoming.is_dir():
                draft_cutoff = time.time() - JOB_TTL_SECONDS
                for draft in incoming.iterdir():
                    try:
                        if draft.is_file() and draft.stat().st_mtime < draft_cutoff:
                            draft.unlink(missing_ok=True)
                    except OSError:
                        pass

    def load_existing(self) -> int:
        """Reload job metadata so a dev-server restart does not orphan jobs."""
        loaded = 0
        if not JOBS_DIR.exists():
            return 0
        for folder in JOBS_DIR.iterdir():
            if not folder.is_dir():
                continue
            meta = folder / "job.json"
            if not meta.is_file():
                continue
            try:
                data = json.loads(meta.read_text(encoding="utf-8"))
                job = Job.from_json(folder, data)
            except Exception:
                continue
            if job.expires_at <= time.time():
                shutil.rmtree(folder, ignore_errors=True)
                continue
            if job.stage not in ("preprocessed", "ready", "error"):
                job.stage = "error"
                job.error = "Interrupted by a server restart. Please upload again."
                job.message = job.error
                job.progress = 100
            with self._lock:
                self.jobs[job.job_id] = job
            loaded += 1
        return loaded

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------
    def _get(self, job_id: str) -> Job:
        with self._lock:
            job = self.jobs.get(job_id)
        if job is None:
            raise JobNotFound(job_id)
        return job

    def _persist(self, job: Job) -> None:
        try:
            (job.folder / "job.json").write_text(
                json.dumps(job.to_json(), indent=2), encoding="utf-8"
            )
        except Exception:
            # Persistence is for restart resilience, not correctness of the live job.
            pass

    def _update(
        self,
        job: Job,
        *,
        stage: str | None = None,
        progress: int | None = None,
        message: str | None = None,
        error: str | None = None,
    ) -> None:
        with self._lock:
            if stage is not None:
                job.stage = stage
            if progress is not None:
                job.progress = max(0, min(100, int(progress)))
            if message is not None:
                job.message = message
            if error is not None:
                job.error = error
            job.updated_at = time.time()
            self._persist(job)

    def _update_xai(
        self,
        job: Job,
        record: XaiRecord,
        *,
        status: str | None = None,
        progress: int | None = None,
        message: str | None = None,
        error: str | None = None,
    ) -> None:
        with self._lock:
            if status is not None:
                record.status = status
            if progress is not None:
                record.progress = max(0, min(100, int(progress)))
            if message is not None:
                record.message = message
            if error is not None:
                record.error = error
            job.updated_at = time.time()
            self._persist(job)

    # ------------------------------------------------------------------
    # Create
    # ------------------------------------------------------------------
    def create(
        self,
        upload_path: Path,
        filename: str,
        suffix: str,
        already_preprocessed: bool | None = None,
    ) -> dict:
        started = time.perf_counter()
        job_id = uuid.uuid4().hex
        folder = JOBS_DIR / job_id
        folder.mkdir(parents=True, exist_ok=True)
        input_path = folder / f"input{suffix}"
        try:
            shutil.move(str(upload_path), str(input_path))
        except Exception:
            shutil.copy2(str(upload_path), str(input_path))
            upload_path.unlink(missing_ok=True)

        try:
            detected_type, info = validate_upload(input_path, suffix)
        except ValidationError:
            shutil.rmtree(folder, ignore_errors=True)
            raise

        # Drop the PIL object validate_png attaches for internal reuse.
        info.pop("grayscale", None)
        info.pop("_data", None)
        info.pop("_image", None)

        if detected_type == "nifti":
            probable = nifti_is_probably_preprocessed(info)
            chosen = probable if already_preprocessed is None else bool(already_preprocessed)
        else:
            probable = False
            chosen = False

        job = Job(
            job_id=job_id,
            filename=filename,
            detected_type=detected_type,
            is_probably_preprocessed=probable,
            already_preprocessed=chosen,
            folder=folder,
            input_path=input_path,
            input_info=info,
        )
        job.timings["validate"] = round(time.perf_counter() - started, 3)

        with self._lock:
            self.jobs[job_id] = job
        self._update(job, stage="queued", progress=1, message="Upload validated and queued")

        with self._lock:
            self._pipeline_pending += 1
        self._pipeline_pool.submit(self._run_pipeline, job)

        return {
            "job_id": job_id,
            "filename": filename,
            "detected_type": detected_type,
            "is_probably_preprocessed": probable,
            "already_preprocessed": chosen,
            "stage": job.stage,
            "message": job.message,
            "disclaimer": DISCLAIMER,
        }

    # ------------------------------------------------------------------
    # Pipeline
    # ------------------------------------------------------------------
    def _run_pipeline(self, job: Job) -> None:
        started = time.perf_counter()
        try:
            if job.detected_type == "nifti" and not job.already_preprocessed:
                self._update(
                    job,
                    stage="preprocessing",
                    progress=3,
                    message="Starting brain extraction and MNI registration",
                )
                job.preprocessed_path = job.folder / "preprocessed.nii.gz"

                def progress(stage: str, pct: int, message: str) -> None:
                    self._update(
                        job,
                        stage="preprocessing",
                        progress=3 + int(pct * 0.67),
                        message=message,
                    )

                t0 = time.perf_counter()
                job.preprocess_metadata = preprocess_nifti(
                    job.input_path, job.preprocessed_path, progress
                )
                job.timings["preprocessing"] = round(time.perf_counter() - t0, 3)
                try:
                    job.orthogonal_path = job.folder / "orthogonal.png"
                    extract_orthogonal_preview(job.preprocessed_path, job.orthogonal_path)
                    job.has_orthogonal_preview = True
                except Exception:
                    job.has_orthogonal_preview = False
                job.preprocessed_ready = True
                job.can_download_preprocessed = True
                job.timings["total"] = round(time.perf_counter() - started, 3)
                self._update(
                    job,
                    stage="preprocessed",
                    progress=100,
                    message="3D preprocessing complete. Download the volume or continue to AD prediction.",
                )
                return
            elif job.detected_type == "nifti":
                job.preprocessed_path = job.input_path
                job.preprocessed_ready = True
                job.can_download_preprocessed = True
                job.preprocess_metadata = {
                    "skipped": True,
                    "reason": "User marked the upload as already preprocessed.",
                }
                job.timings.setdefault("preprocessing", 0.0)

            self._slice_and_predict(job, started)
        except Exception as exc:
            job.timings["total"] = round(time.perf_counter() - started, 3)
            self._update(
                job,
                stage="error",
                progress=100,
                message=f"Processing failed: {exc}",
                error=str(exc),
            )
        finally:
            with self._lock:
                self._pipeline_pending = max(0, self._pipeline_pending - 1)

    def _slice_and_predict(self, job: Job, started: float) -> None:
        self._update(
            job,
            stage="slicing",
            progress=72,
            message="Extracting the axial mid-slice and resizing to 224x224",
        )
        t0 = time.perf_counter()
        job.slice_path = job.folder / "slice.png"
        if job.detected_type == "nifti":
            assert job.preprocessed_path is not None
            slice_info = extract_middle_slice_png(job.preprocessed_path, job.slice_path)
            job.input_info["slice"] = slice_info
            if not job.has_orthogonal_preview:
                try:
                    job.orthogonal_path = job.folder / "orthogonal.png"
                    extract_orthogonal_preview(job.preprocessed_path, job.orthogonal_path)
                    job.has_orthogonal_preview = True
                except Exception:
                    job.has_orthogonal_preview = False
        else:
            slice_info = canonical_png(job.input_path, job.slice_path)
            job.input_info["slice"] = slice_info
        job.slice_ready = True
        job.timings["slicing"] = round(time.perf_counter() - t0, 3)

        self._update(
            job,
            stage="predicting",
            progress=86,
            message="Running the four-backbone ensemble",
        )
        t0 = time.perf_counter()
        tensor = png_to_model_tensor(job.slice_path)
        p_cn = model_service.predict_array(tensor)
        p_ad = 1.0 - p_cn
        predicted_index = AD_CLASS_INDEX if p_cn < AD_PREDICTION_THRESHOLD else CN_CLASS_INDEX
        label = CLASSES[predicted_index]
        confidence = max(p_ad, p_cn)
        job.prediction = {
            "label": label,
            "p_ad": float(p_ad),
            "p_cn": float(p_cn),
            "confidence": float(confidence),
            "low_confidence": bool(LOW_CONFIDENCE_LOW <= p_cn <= LOW_CONFIDENCE_HIGH),
            "predicted_index": predicted_index,
            "sigmoid_is_probability_of": SIGMOID_IS_PROBABILITY_OF,
            "threshold": AD_PREDICTION_THRESHOLD,
            "model_input": (
                "224x224x3 float32 RGB, raw 0..255, no /255; "
                "each backbone applies its own preprocess_input"
            ),
            "disclaimer": DISCLAIMER,
        }
        job.prediction_ready = True
        job.timings["prediction"] = round(time.perf_counter() - t0, 3)
        job.timings["total"] = round(time.perf_counter() - started, 3)

        self._update(
            job,
            stage="ready",
            progress=100,
            message=f"Ready: {label} (P(AD)={p_ad:.3f}, P(CN)={p_cn:.3f})",
        )

    def predict(self, job_id: str) -> dict:
        job = self._get(job_id)
        if job.stage in ("ready", "slicing", "predicting") or job.prediction_ready:
            return job.to_status()
        if job.stage == "error":
            raise JobNotReady(job.error or "Job failed.")
        if job.detected_type == "nifti" and not job.preprocessed_ready:
            raise JobNotReady("3D preprocessing is not complete yet.")

        with self._lock:
            self._pipeline_pending += 1
            self._update(
                job,
                stage="slicing",
                progress=72,
                message="Queued for slice extraction and prediction",
            )
        self._pipeline_pool.submit(self._run_predict_only, job)
        return job.to_status()

    def _run_predict_only(self, job: Job) -> None:
        started = time.perf_counter()
        try:
            self._slice_and_predict(job, started)
        except Exception as exc:
            job.timings["total"] = round(time.perf_counter() - started, 3)
            self._update(
                job,
                stage="error",
                progress=100,
                message=f"Processing failed: {exc}",
                error=str(exc),
            )
        finally:
            with self._lock:
                self._pipeline_pending = max(0, self._pipeline_pending - 1)

    def get_prediction(self, job_id: str) -> dict:
        job = self._get(job_id)
        if not job.prediction_ready or job.prediction is None:
            raise JobNotReady("Prediction is not ready yet.")
        return dict(job.prediction)

    def get_xai_status(self, job_id: str, method: str) -> dict:
        job = self._get(job_id)
        with self._lock:
            record = job.xai.get(method)
        if record is None:
            raise JobNotFound(f"{job_id}/{method}")
        return record.to_status()

    # ------------------------------------------------------------------
    # XAI
    # ------------------------------------------------------------------
    def start_xai(self, job_id: str, method: str, quality: str = QUALITY_STANDARD) -> dict:
        job = self._get(job_id)
        if not job.prediction_ready or job.prediction is None or job.slice_path is None:
            raise JobNotReady("Prediction is not ready yet.")

        with self._lock:
            existing = job.xai.get(method)
            if existing is not None and existing.status in ("queued", "running"):
                return existing.to_status()
            record = XaiRecord(
                method=method,
                status="queued",
                progress=0,
                message="Queued",
                supported_class=job.prediction.get("label"),
            )
            job.xai[method] = record
            self._persist(job)

        self._xai_pool.submit(self._run_xai, job, record, quality)
        return record.to_status()

    def _run_xai(self, job: Job, record: XaiRecord, quality: str) -> None:
        started = time.perf_counter()
        method = record.method
        target_class = (
            job.prediction["label"] if job.prediction else SIGMOID_IS_PROBABILITY_OF
        )
        self._update_xai(
            job, record, status="running", progress=3, message="Preparing the model input"
        )

        def progress(pct: int, message: str) -> None:
            self._update_xai(job, record, progress=max(3, min(95, pct)), message=message)

        try:
            assert job.slice_path is not None
            tensor = png_to_model_tensor(job.slice_path)
            original_rgb = png_to_uint8_rgb(job.slice_path)
            xai_dir = job.folder / "xai"
            xai_dir.mkdir(parents=True, exist_ok=True)

            if method == "gradcampp":
                from ..xai.gradcam import GradCamPlusPlus

                progress(10, "Computing Grad-CAM++ for four backbones")
                result = GradCamPlusPlus(model_service).explain(tensor, target_class)
                files: dict[str, str] = {}
                urls: dict[str, str] = {}
                for name, heatmap in result["heatmaps"].items():
                    overlay_path = xai_dir / f"gradcampp_{name}_overlay.png"
                    raw_path = xai_dir / f"gradcampp_{name}_raw.png"
                    save_overlay(original_rgb, heatmap, overlay_path)
                    save_raw_heatmap(heatmap, raw_path)
                    files[f"overlay:{name}"] = str(overlay_path.relative_to(job.folder))
                    files[f"raw:{name}"] = str(raw_path.relative_to(job.folder))
                    urls[name] = _url(job.job_id, method, f"overlay:{name}")
                record.image_files = files
                record.images = urls
                record.image_url = urls["fused"]
                record.metadata = result["metadata"]
                record.supported_class = target_class

            elif method == "lime":
                from ..xai.lime_explainer import run_lime

                samples = LIME_QUICK_SAMPLES if quality == QUALITY_QUICK else LIME_DEFAULT_SAMPLES
                progress(8, f"Running LIME with {samples} samples")
                result = run_lime(
                    tensor,
                    model_service,
                    num_samples=samples,
                    target_class=target_class,
                    progress=progress,
                )
                overlay_path = xai_dir / "lime_overlay.png"
                raw_path = xai_dir / "lime_raw.png"
                save_lime_overlay(original_rgb, result["mask"], overlay_path)
                save_raw_heatmap(result["heatmap"], raw_path)
                record.image_files = {
                    "overlay:main": str(overlay_path.relative_to(job.folder)),
                    "raw:main": str(raw_path.relative_to(job.folder)),
                }
                record.images = {
                    "overlay": _url(job.job_id, method, "overlay:main"),
                    "raw": _url(job.job_id, method, "raw:main"),
                }
                record.image_url = record.images["overlay"]
                record.metadata = result["metadata"]
                record.supported_class = target_class

            elif method == "occlusion":
                from ..xai.occlusion import run_occlusion

                step = OCCLUSION_STEP_QUICK if quality == QUALITY_QUICK else OCCLUSION_STEP_STANDARD
                progress(8, f"Running batched occlusion (patch {OCCLUSION_PATCH}, step {step})")
                result = run_occlusion(
                    tensor,
                    model_service,
                    patch_size=OCCLUSION_PATCH,
                    step=step,
                    progress=progress,
                )
                overlay_path = xai_dir / "occlusion_overlay.png"
                raw_path = xai_dir / "occlusion_raw.png"
                save_overlay(original_rgb, result["heatmap"], overlay_path)
                save_raw_heatmap(result["heatmap"], raw_path)
                record.image_files = {
                    "overlay:main": str(overlay_path.relative_to(job.folder)),
                    "raw:main": str(raw_path.relative_to(job.folder)),
                }
                record.images = {
                    "overlay": _url(job.job_id, method, "overlay:main"),
                    "raw": _url(job.job_id, method, "raw:main"),
                }
                record.image_url = record.images["overlay"]
                record.metadata = result["metadata"]
                record.supported_class = (
                    f"{SIGMOID_IS_PROBABILITY_OF}/both "
                    f"(|ΔP({SIGMOID_IS_PROBABILITY_OF})|)"
                )

            elif method == "shap":
                from ..xai.shap_explainer import run_shap

                max_evals = SHAP_QUICK_MAX_EVALS if quality == QUALITY_QUICK else SHAP_DEFAULT_MAX_EVALS

                def progress_msg(pct: int, message: str) -> None:
                    progress(pct, message)

                result = run_shap(
                    tensor,
                    model_service,
                    max_evals=max_evals,
                    timeout_seconds=SHAP_TIMEOUT_SECONDS,
                    target_class=target_class,
                    progress=progress_msg,
                )
                overlay_path = xai_dir / "shap_overlay.png"
                raw_path = xai_dir / "shap_raw.png"
                save_overlay(original_rgb, result["heatmap"], overlay_path)
                save_raw_heatmap(result["heatmap"], raw_path)
                record.image_files = {
                    "overlay:main": str(overlay_path.relative_to(job.folder)),
                    "raw:main": str(raw_path.relative_to(job.folder)),
                }
                record.images = {
                    "overlay": _url(job.job_id, method, "overlay:main"),
                    "raw": _url(job.job_id, method, "raw:main"),
                }
                record.image_url = record.images["overlay"]
                record.metadata = result["metadata"]
                record.supported_class = target_class
            else:
                raise ValueError(f"Unknown XAI method: {method}")

            record.duration_seconds = round(time.perf_counter() - started, 3)
            self._update_xai(
                job,
                record,
                status="complete",
                progress=100,
                message=f"Complete in {record.duration_seconds:.1f}s",
            )
        except Exception as exc:
            record.duration_seconds = round(time.perf_counter() - started, 3)
            from ..xai.shap_explainer import ShapTimeout

            status = "timeout" if isinstance(exc, ShapTimeout) else "error"
            self._update_xai(
                job,
                record,
                status=status,
                progress=100,
                message=f"{method} failed: {exc}",
                error=str(exc),
            )

    # ------------------------------------------------------------------
    # Access / deletion
    # ------------------------------------------------------------------
    def status(self, job_id: str) -> dict:
        return self._get(job_id).to_status()

    def queue_depth(self) -> int:
        with self._lock:
            return self._pipeline_pending

    def delete(self, job_id: str) -> None:
        with self._lock:
            job = self.jobs.pop(job_id, None)
        if job is None:
            raise JobNotFound(job_id)
        shutil.rmtree(job.folder, ignore_errors=True)

    def get_job(self, job_id: str) -> Job:
        return self._get(job_id)

    def xai_image_path(self, job_id: str, method: str, key: str) -> Path:
        job = self._get(job_id)
        record = job.xai.get(method)
        if record is None:
            raise JobNotFound(f"{job_id}:{method}")
        relative = record.image_files.get(key)
        if relative is None and key in ("overlay", "raw"):
            relative = record.image_files.get(f"{key}:main")
        if relative is None:
            raise JobNotFound(f"{job_id}:{method}:{key}")
        path = (job.folder / relative).resolve()
        folder = job.folder.resolve()
        if folder not in path.parents and path != folder:
            raise JobNotFound(f"{job_id}:{method}:{key}")
        if not path.is_file():
            raise JobNotFound(f"{job_id}:{method}:{key}")
        return path


manager = JobManager()
