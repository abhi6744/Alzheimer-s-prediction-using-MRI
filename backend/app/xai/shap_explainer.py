"""Optional, experimental SHAP image explanations.

SHAP is deliberately last and optional.  ``shap.maskers.Image`` with a blur
masker is the documented model-agnostic image path; ``max_evals`` is kept small
(60 quick / 120 standard) because every evaluation is a model forward pass.

Like Grad-CAM++ and LIME, this explains the predicted class: the sigmoid is
P(CN), so a CN explanation attributes P(CN) and an AD explanation attributes
1 - P(CN).  Taking the absolute value for the rendered heatmap means the
direction flip does not change the visual, but it keeps the reported output
and target class consistent across methods.

A wall-clock timeout is enforced by the job layer.  If SHAP is not installed or
the explainer fails, the API returns a normal ``error`` state rather than
breaking the rest of the job.
"""

from __future__ import annotations

import numpy as np

from ..config import (
    AD_CLASS_INDEX,
    AD_PREDICTION_THRESHOLD,
    CLASSES,
    CN_CLASS_INDEX,
    SHAP_MASKER,
    SIGMOID_IS_PROBABILITY_OF,
)


class ShapError(RuntimeError):
    pass


class ShapTimeout(ShapError):
    pass


def run_shap(
    model_input: np.ndarray,
    model_service,
    max_evals: int,
    timeout_seconds: int,
    target_class: str | None = None,
    progress=None,
) -> dict:
    try:
        import shap
    except Exception as exc:  # pragma: no cover - optional dependency
        raise ShapError(f"SHAP is not installed: {exc}") from exc

    image = np.asarray(model_input, dtype=np.float32)
    if image.shape != (224, 224, 3):
        raise ShapError(f"SHAP expects 224x224x3, got {image.shape}")

    p_cn = float(model_service.predict_array(image))
    if target_class is None:
        target_class = (
            CLASSES[AD_CLASS_INDEX]
            if p_cn < AD_PREDICTION_THRESHOLD
            else CLASSES[CN_CLASS_INDEX]
        )
    if target_class not in CLASSES:
        raise ShapError(f"target_class must be one of {CLASSES}, got {target_class}")
    explained_output = (
        f"P({SIGMOID_IS_PROBABILITY_OF})"
        if target_class == SIGMOID_IS_PROBABILITY_OF
        else f"1 - P({SIGMOID_IS_PROBABILITY_OF})"
    )

    def predict_fn(images: np.ndarray) -> np.ndarray:
        batch = np.asarray(images, dtype=np.float32)
        p_cn_batch = model_service.predict_batch(batch, batch_size=16)
        score = (
            p_cn_batch
            if target_class == SIGMOID_IS_PROBABILITY_OF
            else 1.0 - p_cn_batch
        )
        return score[:, None]

    if progress is not None:
        progress(5, "Building the blur masker")

    def _work():
        masker = shap.maskers.Image(SHAP_MASKER, image.shape)
        explainer = shap.Explainer(
            predict_fn, masker, output_names=[explained_output]
        )
        return explainer(
            image[None, ...].astype(np.float32),
            max_evals=int(max_evals),
            batch_size=16,
        )

    import threading

    box: dict = {}

    def _target():
        try:
            box["value"] = _work()
        except BaseException as exc:  # pragma: no cover - surfaced below
            box["error"] = exc

    thread = threading.Thread(target=_target, daemon=True, name="shap-explainer")
    thread.start()
    thread.join(timeout=timeout_seconds)
    if thread.is_alive():
        raise ShapTimeout(
            f"SHAP exceeded the {timeout_seconds}s timeout. "
            "Use the quick setting or another method."
        )
    if "error" in box:
        raise ShapError(f"SHAP failed: {box['error']}")
    explanation = box["value"]

    values = np.asarray(explanation.values, dtype=np.float32)
    values = np.squeeze(values)
    while values.ndim > 3:
        values = values[..., 0] if values.shape[-1] == 1 else values.mean(axis=-1)
    if values.ndim == 2:
        heatmap = np.abs(values)
    else:
        heatmap = np.mean(np.abs(values), axis=-1)

    if progress is not None:
        progress(95, "Rendering the SHAP attribution map")

    return {
        "heatmap": heatmap.astype(np.float32),
        "metadata": {
            "target_class": target_class,
            "explained_output": explained_output,
            "p_cn": p_cn,
            "p_ad": 1.0 - p_cn,
            "max_evals": int(max_evals),
            "masker": SHAP_MASKER,
            "timeout_seconds": int(timeout_seconds),
            "experimental": True,
        },
    }
