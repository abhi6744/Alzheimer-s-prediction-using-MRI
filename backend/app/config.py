"""Central configuration for the Alzheimer's MRI research application.

Every fact in this file comes from either the project notebooks or verified
inspection of the trained artifact.  If a value changes, change it here and
nowhere else.
"""

from __future__ import annotations

import os
import tempfile
from pathlib import Path

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------

PROJECT_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ROOT = PROJECT_ROOT / "backend"
ASSETS_DIR = BACKEND_ROOT / "assets"

MODEL_PATH = Path(
    os.environ.get(
        "ALZ_MODEL_PATH",
        os.environ.get(
            "MODEL_PATH",
            str(PROJECT_ROOT / "models" / "best_ensemble_model (1).keras"),
        ),
    )
)
TEMPLATE_PATH = ASSETS_DIR / "mni152_template.nii.gz"
MODEL_METRICS_PATH = ASSETS_DIR / "model_metrics.json"

# Job data is deliberately outside the OneDrive-synced project folder.  A
# 300 MB upload plus preprocessing artifacts inside OneDrive causes constant
# sync churn, uploads, and lock conflicts.
STORAGE_ROOT = Path(
    os.environ.get(
        "ALZ_STORAGE_DIR",
        str(Path(tempfile.gettempdir()) / "alzheimers-mri-app"),
    )
)
JOBS_DIR = STORAGE_ROOT / "jobs"
JOBS_DIR.mkdir(parents=True, exist_ok=True)

JOB_TTL_SECONDS = int(os.environ.get("ALZ_JOB_TTL_SECONDS", "3600"))
CLEANUP_INTERVAL_SECONDS = 60

# ---------------------------------------------------------------------------
# Upload / validation
# ---------------------------------------------------------------------------

MAX_UPLOAD_BYTES = 300 * 1024 * 1024
MAX_DECOMPRESSED_BYTES = 1024 * 1024 * 1024  # 1 GB gzip-bomb cap
ALLOWED_SUFFIXES = (".nii", ".nii.gz", ".png")
PNG_MIN_SIDE = 128
PNG_MAX_ASPECT_RATIO = 1.25
PNG_CHANNEL_DIFFERENCE_THRESHOLD = 6.0

# ---------------------------------------------------------------------------
# 3D preprocessing (Ground Truth A / actual_1 notebook)
# ---------------------------------------------------------------------------

BRAIN_EXTRACTION_MODALITY = "t1"
REGISTRATION_TRANSFORM = "SyN"
MINMAX_EPS = 1e-8
TEMPLATE_EXPECTED_SHAPE = (182, 218, 182)
TEMPLATE_EXPECTED_SPACING = (1.0, 1.0, 1.0)
PREPROCESSED_VALUE_RANGE = (0.0, 1.0)

# Measured on the raw_AD fixture (208x240x256) on this machine.  Registration
# dominates; the total also includes cleanup/teardown after the last write, so
# it is larger than the sum of the stages.  These feed the UI estimate endpoint.
PREPROCESS_ESTIMATE_SECONDS = {
    "read": 2.3,
    "brain_extraction": 35.0,
    "registration": 344.6,
    "normalize": 0.6,
    "save": 4.7,
    "total": 414,
}

# ---------------------------------------------------------------------------
# 2D slicing (Ground Truth B / ml_project_AD notebook)
# ---------------------------------------------------------------------------

MIDDLE_AXIS = 2
PNG_SIZE = (224, 224)
MODEL_INPUT_SHAPE = (224, 224, 3)
# The training pipeline used image_dataset_from_directory(color_mode="rgb")
# and did NOT divide by 255.  Backbones apply their own preprocess_input.
MODEL_INPUT_DTYPE = "float32"
MODEL_INPUT_RANGE = (0.0, 255.0)

# ---------------------------------------------------------------------------
# Label mapping
# ---------------------------------------------------------------------------
# training class_names = ['AD', 'CN'] from image_dataset_from_directory, so
# the single sigmoid output is P(CN).  P(AD) = 1 - sigmoid.  AD is predicted
# when P(CN) < 0.5.  This mapping was confirmed empirically in Phase 1; keep
# every consumer reading it from here.
CLASSES = ["AD", "CN"]
LABEL_ORDER = tuple(CLASSES)
SIGMOID_IS_PROBABILITY_OF = "CN"
AD_CLASS_INDEX = 0
CN_CLASS_INDEX = 1
POSITIVE_CLASS = SIGMOID_IS_PROBABILITY_OF
AD_PREDICTION_THRESHOLD = 0.5
LOW_CONFIDENCE_LOW = 0.40
LOW_CONFIDENCE_HIGH = 0.60

# ---------------------------------------------------------------------------
# XAI
# ---------------------------------------------------------------------------

XAI_METHODS = ("gradcampp", "lime", "occlusion", "shap")
XAI_DISPLAY_NAMES = {
    "gradcampp": "Grad-CAM++",
    "lime": "LIME",
    "occlusion": "Occlusion Sensitivity",
    "shap": "SHAP (experimental)",
}

# Verified from docs/model_inspection.txt against the actual .keras file.
# These are the last meaningful convolutional feature maps per branch:
#   ResNet50        conv5_block3_out  (None, None, None, 2048)
#   EfficientNetB0  top_activation    (None, None, None, 1280)
#   DenseNet121     relu              (None, None, None, 1024)
#   VGG16           block5_conv3      (None, None, None, 512)
# VGG16 has a later 4D max-pool (block5_pool); Grad-CAM++ uses the last Conv2D
# map, as specified in the task and consistent with the other branches.
GRADCAM_TARGETS = {
    "resnet50": {
        "display": "ResNet50",
        "layer": "conv5_block3_out",
    },
    "efficientnetb0": {
        "display": "EfficientNetB0",
        "layer": "top_activation",
    },
    "densenet121": {
        "display": "DenseNet121",
        "layer": "relu",
    },
    "vgg16": {
        "display": "VGG16",
        "layer": "block5_conv3",
    },
}
GRADCAM_BACKBONES = tuple(GRADCAM_TARGETS.keys())
GRADCAM_FUSED = "fused"

LIME_DEFAULT_SAMPLES = 500
LIME_QUICK_SAMPLES = 120
OCCLUSION_PATCH = 32
OCCLUSION_STEP_STANDARD = 8
OCCLUSION_STEP_QUICK = 16
OCCLUSION_BATCH_SIZE = 64
SHAP_DEFAULT_MAX_EVALS = 120
SHAP_QUICK_MAX_EVALS = 60
SHAP_MASKER = "blur(32,32)"
# Measured on this machine: 60 evaluations take ~220s, so the old 240s limit
# would always abort the 120-evaluation standard setting.  600s still caps a
# runaway explainer without guaranteeing failure.
SHAP_TIMEOUT_SECONDS = int(os.environ.get("ALZ_SHAP_TIMEOUT_SECONDS", "600"))

# ---------------------------------------------------------------------------
# Network / UI
# ---------------------------------------------------------------------------

def _parse_origins(raw: str) -> list[str]:
    return [origin.strip().rstrip("/") for origin in raw.split(",") if origin.strip()]


_DEFAULT_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"
ALLOWED_ORIGINS = _parse_origins(os.environ.get("FRONTEND_ORIGINS", _DEFAULT_ORIGINS))

DISCLAIMER = (
    "Research and decision-support prototype only. This is not a diagnostic "
    "device, not a medical opinion, and must not be used to make clinical "
    "decisions. Results are model scores on a single 2D slice, not a "
    "radiologist's reading."
)
