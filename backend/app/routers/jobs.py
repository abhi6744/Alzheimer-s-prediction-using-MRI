"""Job-based HTTP API."""

from __future__ import annotations

import uuid
from pathlib import Path

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

from ..config import (
    ALLOWED_SUFFIXES,
    MAX_UPLOAD_BYTES,
    STORAGE_ROOT,
    XAI_METHODS,
)
from ..jobs.manager import (
    QUALITY_QUICK,
    QUALITY_STANDARD,
    JobNotFound,
    JobNotReady,
    manager,
)
from ..pipeline.validators import (
    ValidationError,
    nifti_is_probably_preprocessed,
    validate_upload,
)

router = APIRouter(tags=["jobs"])


class XaiRequest(BaseModel):
    quality: str = QUALITY_STANDARD


def _parse_bool(value: str | None) -> bool | None:
    if value is None:
        return None
    lowered = value.strip().lower()
    if lowered in ("", "auto", "none"):
        return None
    return lowered in ("1", "true", "yes", "on")


def _suffix(filename: str) -> str:
    lower = filename.lower()
    if lower.endswith(".nii.gz"):
        return ".nii.gz"
    return Path(lower).suffix


async def _store_upload(file: UploadFile) -> Path:
    filename = Path(file.filename or "upload").name
    suffix = _suffix(filename)
    if suffix not in ALLOWED_SUFFIXES:
        raise HTTPException(
            status_code=400,
            detail="Only .nii, .nii.gz, and .png uploads are accepted.",
        )

    incoming = STORAGE_ROOT / "incoming"
    incoming.mkdir(parents=True, exist_ok=True)
    temp_path = incoming / f"{uuid.uuid4().hex}{suffix}"

    total = 0
    try:
        with temp_path.open("wb") as handle:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                total += len(chunk)
                if total > MAX_UPLOAD_BYTES:
                    handle.close()
                    temp_path.unlink(missing_ok=True)
                    raise HTTPException(
                        status_code=413,
                        detail=f"Upload exceeds the {MAX_UPLOAD_BYTES // (1024 * 1024)} MB limit.",
                    )
                handle.write(chunk)
        if total == 0:
            raise HTTPException(status_code=400, detail="The uploaded file is empty.")
    except Exception:
        temp_path.unlink(missing_ok=True)
        raise
    finally:
        await file.close()
    return temp_path


@router.post("/inspect")
async def inspect_upload(file: UploadFile = File(...)):
    """Validate an upload without starting a job.

    The validated file is kept as a short-lived draft so the browser can show
    the preprocessed heuristic, let the user confirm the checkbox, and submit
    the same bytes without uploading them twice.
    """
    temp_path = await _store_upload(file)
    filename = Path(file.filename or "upload").name
    suffix = _suffix(filename)
    try:
        detected_type, info = validate_upload(temp_path, suffix)
    except ValidationError as exc:
        temp_path.unlink(missing_ok=True)
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    info.pop("grayscale", None)
    probable = (
        nifti_is_probably_preprocessed(info) if detected_type == "nifti" else False
    )
    return {
        # Draft ids carry the real suffix (.nii.gz is two segments), so the
        # job endpoint can find the stored bytes again with a single stem.
        "draft_id": temp_path.name,
        "draft_suffix": suffix,
        "filename": filename,
        "detected_type": detected_type,
        "is_probably_preprocessed": probable,
        "input_info": info,
    }


@router.post("/jobs", status_code=202)
async def create_job(
    file: UploadFile | None = File(default=None),
    draft_id: str | None = Form(default=None),
    filename: str | None = Form(default=None),
    already_preprocessed: str | None = Form(default=None),
):
    if draft_id:
        upload_path = STORAGE_ROOT / "incoming" / Path(draft_id).name
        if not upload_path.is_file():
            raise HTTPException(
                status_code=400,
                detail="The inspected upload has expired. Please choose the file again.",
            )
        claimed_suffix = _suffix(filename or "")
        if (
            claimed_suffix not in ALLOWED_SUFFIXES
            or claimed_suffix != _suffix(upload_path.name)
        ):
            raise HTTPException(
                status_code=400,
                detail="A valid filename is required with draft_id.",
            )
        suffix = claimed_suffix
        display_name = Path(filename or f"upload{suffix}").name
    elif file is not None:
        upload_path = await _store_upload(file)
        display_name = Path(file.filename or "upload").name
        suffix = _suffix(display_name)
    else:
        raise HTTPException(status_code=400, detail="Upload a file or provide draft_id.")

    try:
        payload = manager.create(
            upload_path,
            filename=display_name,
            suffix=suffix,
            already_preprocessed=_parse_bool(already_preprocessed),
        )
    except ValidationError as exc:
        upload_path.unlink(missing_ok=True)
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    except HTTPException:
        upload_path.unlink(missing_ok=True)
        raise
    except Exception:
        upload_path.unlink(missing_ok=True)
        raise
    return payload


@router.get("/jobs/{job_id}")
async def get_job(job_id: str):
    try:
        return manager.status(job_id)
    except JobNotFound as exc:
        raise HTTPException(status_code=404, detail="Job not found or expired.") from exc


@router.get("/jobs/{job_id}/slice")
@router.get("/jobs/{job_id}/slice.png")
async def get_slice(job_id: str):
    try:
        job = manager.get_job(job_id)
    except JobNotFound as exc:
        raise HTTPException(status_code=404, detail="Job not found.") from exc
    if not job.slice_ready or job.slice_path is None or not job.slice_path.is_file():
        raise HTTPException(status_code=409, detail="The slice is not ready yet.")
    return FileResponse(job.slice_path, media_type="image/png", filename="slice_224.png")


@router.get("/jobs/{job_id}/preview/orthogonal")
async def get_orthogonal(job_id: str):
    try:
        job = manager.get_job(job_id)
    except JobNotFound as exc:
        raise HTTPException(status_code=404, detail="Job not found.") from exc
    if not job.has_orthogonal_preview or job.orthogonal_path is None:
        raise HTTPException(status_code=404, detail="No orthogonal preview for this job.")
    if not job.orthogonal_path.is_file():
        raise HTTPException(status_code=404, detail="Preview file is missing.")
    return FileResponse(job.orthogonal_path, media_type="image/png", filename="orthogonal.png")


@router.get("/jobs/{job_id}/preprocessed")
@router.get("/jobs/{job_id}/preprocessed.nii.gz")
async def download_preprocessed(job_id: str):
    try:
        job = manager.get_job(job_id)
    except JobNotFound as exc:
        raise HTTPException(status_code=404, detail="Job not found.") from exc
    if not job.can_download_preprocessed or job.preprocessed_path is None:
        raise HTTPException(status_code=409, detail="No preprocessed volume is available.")
    if not job.preprocessed_path.is_file():
        raise HTTPException(status_code=404, detail="Preprocessed volume is missing.")
    stem = job.filename[:-7] if job.filename.lower().endswith(".nii.gz") else Path(job.filename).stem
    return FileResponse(
        job.preprocessed_path,
        media_type="application/gzip",
        filename=f"preprocessed_{stem}.nii.gz",
    )


@router.post("/jobs/{job_id}/predict", status_code=202)
async def predict_job(job_id: str):
    try:
        return manager.predict(job_id)
    except JobNotFound as exc:
        raise HTTPException(status_code=404, detail="Job not found.") from exc
    except JobNotReady as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.get("/jobs/{job_id}/prediction")
async def get_prediction(job_id: str):
    try:
        return manager.get_prediction(job_id)
    except JobNotFound as exc:
        raise HTTPException(status_code=404, detail="Job not found.") from exc
    except JobNotReady as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/jobs/{job_id}/xai/{method}")
async def start_xai(job_id: str, method: str, request: XaiRequest | None = None):
    if method not in XAI_METHODS:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown XAI method '{method}'. Choose one of {list(XAI_METHODS)}.",
        )
    quality = (request.quality if request else QUALITY_STANDARD).lower()
    if quality not in (QUALITY_QUICK, QUALITY_STANDARD):
        raise HTTPException(status_code=400, detail="quality must be 'quick' or 'standard'.")
    try:
        return manager.start_xai(job_id, method, quality=quality)
    except JobNotFound as exc:
        raise HTTPException(status_code=404, detail="Job not found.") from exc
    except JobNotReady as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.get("/jobs/{job_id}/xai/{method}")
async def get_xai_status(job_id: str, method: str):
    if method not in XAI_METHODS:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown XAI method '{method}'. Choose one of {list(XAI_METHODS)}.",
        )
    try:
        return manager.get_xai_status(job_id, method)
    except JobNotFound as exc:
        raise HTTPException(status_code=404, detail="XAI result not found.") from exc


@router.get("/jobs/{job_id}/xai/{method}/image")
async def get_xai_image(job_id: str, method: str, key: str):
    try:
        path = manager.xai_image_path(job_id, method, key)
    except JobNotFound as exc:
        raise HTTPException(status_code=404, detail="XAI image not found.") from exc
    return FileResponse(path, media_type="image/png")


@router.delete("/jobs/{job_id}")
async def delete_job(job_id: str):
    try:
        manager.delete(job_id)
    except JobNotFound as exc:
        raise HTTPException(status_code=404, detail="Job not found.") from exc
    return {"deleted": True, "job_id": job_id}
