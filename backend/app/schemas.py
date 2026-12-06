"""Typed API schemas."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

DetectedType = Literal["nifti", "png"]
XaiMethod = Literal["gradcampp", "lime", "occlusion", "shap"]
XaiState = Literal["not_started", "queued", "running", "complete", "error", "timeout"]


class ErrorBody(BaseModel):
    code: str
    message: str
    detail: str | None = None


class ErrorResponse(BaseModel):
    error: ErrorBody


class JobCreateResponse(BaseModel):
    job_id: str
    filename: str
    detected_type: DetectedType
    is_probably_preprocessed: bool
    already_preprocessed: bool
    stage: str
    message: str
    disclaimer: str


class XaiStatus(BaseModel):
    method: XaiMethod
    display_name: str
    status: XaiState
    progress: int = 0
    message: str = ""
    error: str | None = None
    image_url: str | None = None
    images: dict[str, str] = Field(default_factory=dict)
    duration_seconds: float | None = None
    supported_class: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class JobStatus(BaseModel):
    job_id: str
    filename: str
    detected_type: DetectedType
    stage: str
    progress: int
    message: str
    error: str | None = None
    created_at: str
    updated_at: str
    expires_at: str
    is_probably_preprocessed: bool
    already_preprocessed: bool
    preprocessed_ready: bool
    slice_ready: bool
    prediction_ready: bool
    can_download_preprocessed: bool
    has_orthogonal_preview: bool
    timings: dict[str, float] = Field(default_factory=dict)
    prediction: PredictionResponse | None = None
    input_info: dict[str, Any] = Field(default_factory=dict)
    preprocess_metadata: dict[str, Any] = Field(default_factory=dict)
    xai: dict[str, XaiStatus] = Field(default_factory=dict)
    disclaimer: str


class PredictionResponse(BaseModel):
    label: Literal["AD", "CN"]
    p_ad: float
    p_cn: float
    confidence: float
    low_confidence: bool
    predicted_index: int
    sigmoid_is_probability_of: str
    threshold: float
    model_input: str
    disclaimer: str


class XaiStartResponse(BaseModel):
    job_id: str
    method: XaiMethod
    status: XaiStatus


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    model_loaded: bool
    model_path: str
    model_input_shape: list[int | None]
    model_output_shape: list[int | None]
    tf_version: str
    keras_version: str
    template_found: bool
    template_path: str
    template_shape: list[int] | None
    antspynet_weights_cached: bool
    antspynet_cache_dir: str
    antspynet_weight_files: list[str]
    storage_dir: str
    queue_depth: int
    preprocess_estimate_seconds: int
    disclaimer: str


class ModelCardResponse(BaseModel):
    model_name: str
    input_shape: list[int | None]
    output_shape: list[int | None]
    total_params: int
    trainable_params: int
    data: dict[str, Any]
    validation: dict[str, Any]
    caveats: list[str]
    disclaimer: str
