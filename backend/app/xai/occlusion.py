"""Batched occlusion sensitivity, matching the notebook's metric.

Notebook metric:
    original_pred = model.predict(img)[0][0]          # P(CN)
    occluded_patch = 0
    importance = abs(original_pred - new_pred)
    heatmap += importance; counts += 1
    heatmap /= counts; min-max normalise

The only change is batching: all patch positions are predicted in groups of
``OCCLUSION_BATCH_SIZE`` instead of one at a time.  The image, patch size,
step, and P(CN) difference metric are unchanged.
"""

from __future__ import annotations

import numpy as np

from ..config import (
    OCCLUSION_BATCH_SIZE,
    OCCLUSION_PATCH,
    OCCLUSION_STEP_STANDARD,
    SIGMOID_IS_PROBABILITY_OF,
)


class OcclusionError(RuntimeError):
    pass


def run_occlusion(
    model_input: np.ndarray,
    model_service,
    patch_size: int = OCCLUSION_PATCH,
    step: int = OCCLUSION_STEP_STANDARD,
    progress=None,
) -> dict:
    image = np.asarray(model_input, dtype=np.float32)
    if image.shape != (224, 224, 3):
        raise OcclusionError(f"Occlusion expects 224x224x3, got {image.shape}")
    if patch_size <= 0 or step <= 0:
        raise OcclusionError("patch_size and step must be positive")

    height, width = image.shape[:2]
    original_pred = float(model_service.predict_array(image))
    heatmap = np.zeros((height, width), dtype=np.float32)
    counts = np.zeros((height, width), dtype=np.float32)

    positions = [
        (y, x)
        for y in range(0, height - patch_size + 1, step)
        for x in range(0, width - patch_size + 1, step)
    ]
    total = len(positions)
    if total == 0:
        raise OcclusionError("The patch is larger than the image.")

    done = 0
    for start in range(0, total, OCCLUSION_BATCH_SIZE):
        chunk = positions[start : start + OCCLUSION_BATCH_SIZE]
        batch = np.repeat(image[None, ...], len(chunk), axis=0)
        for i, (y, x) in enumerate(chunk):
            batch[i, y : y + patch_size, x : x + patch_size, :] = 0.0

        preds = model_service.predict_batch(batch, batch_size=OCCLUSION_BATCH_SIZE)
        importances = np.abs(original_pred - preds)
        for (y, x), importance in zip(chunk, importances):
            heatmap[y : y + patch_size, x : x + patch_size] += float(importance)
            counts[y : y + patch_size, x : x + patch_size] += 1.0

        done += len(chunk)
        if progress is not None:
            progress(10 + int(85 * done / total), f"Occluding patch {done}/{total}")

    counts[counts == 0] = 1.0
    heatmap = heatmap / counts
    lo = float(heatmap.min())
    hi = float(heatmap.max())
    if hi - lo > 1e-8:
        heatmap = (heatmap - lo) / (hi - lo)
    else:
        heatmap = np.zeros_like(heatmap, dtype=np.float32)

    return {
        "heatmap": heatmap.astype(np.float32),
        "metadata": {
            "p_cn": original_pred,
            "p_ad": 1.0 - original_pred,
            "patch_size": int(patch_size),
            "step": int(step),
            "positions": int(total),
            "batch_size": int(OCCLUSION_BATCH_SIZE),
            "importance_metric": (
                f"abs(original P({SIGMOID_IS_PROBABILITY_OF}) - "
                f"occluded P({SIGMOID_IS_PROBABILITY_OF}))"
            ),
        },
    }
