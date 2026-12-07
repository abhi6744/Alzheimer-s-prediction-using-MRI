"""Health and model-card endpoints."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import cast

import nibabel as nib
from fastapi import APIRouter

from ..config import (
    DISCLAIMER,
    MODEL_METRICS_PATH,
    PREPROCESS_ESTIMATE_SECONDS,
    SHAP_TIMEOUT_SECONDS,
    STORAGE_ROOT,
    TEMPLATE_PATH,
)
from ..jobs.manager import manager
from ..models.service import model_service

router = APIRouter(tags=["meta"])

ANTSPYNET_CACHE = Path.home() / ".keras" / "ANTsXNet"


@lru_cache(maxsize=1)
def _template_shape() -> list[int] | None:
    try:
        return [int(v) for v in cast(nib.Nifti1Image, nib.load(str(TEMPLATE_PATH))).shape]
    except Exception:
        return None


def _weight_files() -> list[str]:
    if not ANTSPYNET_CACHE.is_dir():
        return []
    return sorted(p.name for p in ANTSPYNET_CACHE.iterdir() if p.is_file())


@router.get("/health")
async def health():
    loaded = model_service.loaded
    info = {}
    if loaded:
        try:
            info = model_service.info()
        except Exception:
            info = {}
    weight_files = _weight_files()
    template_shape = _template_shape()
    return {
        "status": "ok" if loaded and template_shape else "degraded",
        "service": "NeuroVision AI",
        "model_loaded": loaded,
        "model_path": str(model_service.model_path),
        "model_input_shape": info.get("model_input_shape", [[None, 224, 224, 3]])[0],
        "model_output_shape": info.get("model_output_shape", [[None, 1]])[0],
        "tf_version": info.get("tf_version"),
        "keras_version": info.get("keras_version"),
        "template_found": TEMPLATE_PATH.is_file(),
        "template_path": str(TEMPLATE_PATH),
        "template_shape": template_shape,
        "antspynet_weights_cached": "brainExtractionRobustT1.h5" in weight_files,
        "antspynet_cache_dir": str(ANTSPYNET_CACHE),
        "antspynet_weight_files": weight_files,
        "storage_dir": str(STORAGE_ROOT),
        "queue_depth": manager.queue_depth(),
        "preprocess_estimate_seconds": int(PREPROCESS_ESTIMATE_SECONDS["total"]),
        "disclaimer": DISCLAIMER,
    }


@router.get("/model-card")
async def model_card():
    try:
        payload = json.loads(MODEL_METRICS_PATH.read_text(encoding="utf-8"))
    except Exception:
        payload = {
            "data": {},
            "validation": {},
            "caveats": ["Model metrics file is missing from backend/assets."],
        }
    info = model_service.info() if model_service.loaded else {}
    input_shapes = info.get("model_input_shape") or [[None, 224, 224, 3]]
    output_shapes = info.get("model_output_shape") or [[None, 1]]
    return {
        "model_name": info.get("model_name", "Ensemble_MRI_Classifier"),
        "input_shape": input_shapes[0],
        "output_shape": output_shapes[0],
        "total_params": int(info.get("total_params", 50_635_172)),
        "trainable_params": int(info.get("trainable_params", 1_245_697)),
        "data": payload.get("data", {}),
        "validation": payload.get("validation", {}),
        "caveats": payload.get("caveats", []),
        "disclaimer": DISCLAIMER,
        "shap_timeout_seconds": SHAP_TIMEOUT_SECONDS,
    }
