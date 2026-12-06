"""3D MRI preprocessing, copied in order from the ``actual_1`` notebook.

Ground truth order:
    brain_extraction(t1) -> registration(fixed=MNI, moving=brain, SyN)
    -> minmax normalisation -> ants.from_numpy -> ants.image_write

The MNI template is bundled at ``backend/assets/mni152_template.nii.gz``.  It is
never downloaded at runtime; that keeps the app offline and reproducible.
"""

from __future__ import annotations

import gc
import time
from collections.abc import Callable
from pathlib import Path

import numpy as np

from ..config import (
    BRAIN_EXTRACTION_MODALITY,
    MINMAX_EPS,
    REGISTRATION_TRANSFORM,
    TEMPLATE_EXPECTED_SHAPE,
    TEMPLATE_EXPECTED_SPACING,
    TEMPLATE_PATH,
)

ProgressFn = Callable[[str, int, str], None]


class PreprocessError(RuntimeError):
    """Raised when the 3D pipeline fails."""


_template_cache = None


def template_info() -> dict:
    if not TEMPLATE_PATH.is_file():
        raise PreprocessError(
            f"MNI template is missing at {TEMPLATE_PATH}. "
            "Restore backend/assets/mni152_template.nii.gz before preprocessing."
        )
    import ants

    template = ants.image_read(str(TEMPLATE_PATH))
    shape = tuple(int(v) for v in template.shape)
    spacing = tuple(float(v) for v in template.spacing)
    if shape != tuple(TEMPLATE_EXPECTED_SHAPE):
        raise PreprocessError(
            f"Template shape {shape} does not match the expected "
            f"{TEMPLATE_EXPECTED_SHAPE}."
        )
    return {
        "path": str(TEMPLATE_PATH),
        "shape": list(shape),
        "spacing": list(spacing),
        "expected_shape": list(TEMPLATE_EXPECTED_SHAPE),
        "expected_spacing": list(TEMPLATE_EXPECTED_SPACING),
        "origin": [float(v) for v in template.origin],
        "direction": [[float(v) for v in row] for row in template.direction.tolist()],
    }


def _load_template():
    global _template_cache
    if _template_cache is None:
        import ants

        if not TEMPLATE_PATH.is_file():
            raise PreprocessError(f"MNI template is missing at {TEMPLATE_PATH}.")
        _template_cache = ants.image_read(str(TEMPLATE_PATH))
    return _template_cache


def minmax_norm_3d(volume: np.ndarray) -> np.ndarray:
    volume = np.nan_to_num(
        np.asarray(volume, dtype=np.float32),
        nan=0.0,
        posinf=0.0,
        neginf=0.0,
    )
    vmin = float(volume.min())
    vmax = float(volume.max())
    if vmax - vmin <= MINMAX_EPS:
        return np.zeros_like(volume, dtype=np.float32)
    return ((volume - vmin) / (vmax - vmin)).astype(np.float32)


def preprocess_nifti(
    source_path: str | Path,
    out_path: str | Path,
    progress: ProgressFn | None = None,
) -> dict:
    """Run skull stripping + SyN registration + min-max normalisation."""
    import ants
    import antspynet

    source_path = Path(source_path)
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    def report(stage: str, pct: int, message: str) -> None:
        if progress is not None:
            progress(stage, pct, message)

    started = time.perf_counter()
    timings: dict[str, float] = {}
    template = _load_template()

    report("loading", 5, "Reading the uploaded NIfTI volume")
    t0 = time.perf_counter()
    source_img = ants.image_read(str(source_path))
    timings["read"] = time.perf_counter() - t0
    source_shape = tuple(int(v) for v in source_img.shape)
    if source_img.dimension != 3:
        raise PreprocessError(
            f"Expected a 3D volume, got dimension {source_img.dimension}."
        )

    report("brain_extraction", 15, "Running antspynet T1 brain extraction (skull stripping)")
    t0 = time.perf_counter()
    try:
        brain_probability = antspynet.brain_extraction(
            source_img,
            modality=BRAIN_EXTRACTION_MODALITY,
            verbose=False,
        )
    except TypeError:
        # Older antspynet releases do not accept ``verbose``.
        brain_probability = antspynet.brain_extraction(
            source_img,
            modality=BRAIN_EXTRACTION_MODALITY,
        )
    except Exception as exc:
        raise PreprocessError(f"Brain extraction failed: {exc}") from exc
    brain_img = source_img * brain_probability
    timings["brain_extraction"] = time.perf_counter() - t0

    report("registration", 40, "Registering to the MNI152 template with SyN")
    t0 = time.perf_counter()
    try:
        registration = ants.registration(
            fixed=template,
            moving=brain_img,
            type_of_transform=REGISTRATION_TRANSFORM,
        )
    except Exception as exc:
        raise PreprocessError(f"MNI registration failed: {exc}") from exc
    registered_img = registration["warpedmovout"]
    timings["registration"] = time.perf_counter() - t0

    report("normalize", 88, "Min-max scaling registered intensities to 0..1")
    t0 = time.perf_counter()
    registered_data = minmax_norm_3d(registered_img.numpy())
    normalized_img = ants.from_numpy(
        registered_data,
        origin=registered_img.origin,
        spacing=registered_img.spacing,
        direction=registered_img.direction,
    )
    timings["normalize"] = time.perf_counter() - t0

    report("saving", 95, "Writing the preprocessed NIfTI volume")
    t0 = time.perf_counter()
    ants.image_write(normalized_img, str(out_path))
    timings["save"] = time.perf_counter() - t0
    timings["total"] = time.perf_counter() - started

    result = {
        "source_shape": list(source_shape),
        "template_shape": [int(v) for v in template.shape],
        "template_spacing": [float(v) for v in template.spacing],
        "registered_shape": [int(v) for v in registered_data.shape],
        "registered_min": float(registered_data.min()),
        "registered_max": float(registered_data.max()),
        "registration_transform": REGISTRATION_TRANSFORM,
        "brain_extraction_modality": BRAIN_EXTRACTION_MODALITY,
        "timings": {k: round(float(v), 3) for k, v in timings.items()},
        "output_bytes": int(out_path.stat().st_size),
    }
    report("done", 100, "Preprocessing complete")
    del source_img, brain_probability, brain_img, registration, registered_img
    del registered_data, normalized_img
    gc.collect()
    return result
