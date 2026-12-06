"""LIME for image slices, matching the notebook's settings.

Notebook defaults:
    explainer.explain_instance(
        image.astype('double'),
        predict_fn,
        top_labels=2,
        hide_color=0,
        num_samples=500,
    )
    explanation.get_image_and_mask(
        predicted_class,
        positive_only=True,
        num_features=5,
        hide_rest=False,
    )

``predict_fn`` returns ``[P(AD), P(CN)]`` = ``[1 - sigmoid, sigmoid]`` so
LIME's class 0/1 indices line up with ``config.CLASSES = ['AD', 'CN']``.
"""

from __future__ import annotations

import numpy as np

from ..config import (
    AD_CLASS_INDEX,
    AD_PREDICTION_THRESHOLD,
    CLASSES,
    CN_CLASS_INDEX,
    SIGMOID_IS_PROBABILITY_OF,
)


class LimeError(RuntimeError):
    pass


def top_absolute_features(
    weights: list[tuple[int, float]], num_features: int = 5
) -> list[int]:
    """Feature ids with the largest absolute weight, largest first.

    Used only when the notebook's ``positive_only=True`` selection yields an
    empty mask on a saturated score. Ties keep LIME's own ordering because
    ``sorted`` is stable.
    """
    ordered = sorted(weights, key=lambda item: abs(float(item[1])), reverse=True)
    return [int(feature) for feature, _ in ordered[:num_features]]


def features_to_mask(segments: np.ndarray, features: list[int]) -> np.ndarray:
    segments = np.asarray(segments)
    mask = np.zeros(segments.shape, dtype=bool)
    for feature in features:
        mask |= segments == feature
    return mask


def select_explanation_mask(
    positive_mask: np.ndarray,
    segments: np.ndarray,
    weights: list[tuple[int, float]],
    num_features: int = 5,
) -> tuple[np.ndarray, str, str | None]:
    """Keep the notebook mask, or fall back when it is empty.

    Returns ``(mask, selection, note)``. The note is None on the normal path.
    """
    mask = np.asarray(positive_mask).astype(bool)
    if mask.any():
        return mask, "positive_only", None

    features = top_absolute_features(weights, num_features)
    mask = features_to_mask(segments, features)
    if not mask.any():
        raise LimeError("LIME produced no usable superpixel attribution for this slice.")
    return (
        mask,
        "absolute_weight_fallback",
        "No superpixel had a positive local weight for this class, so the five largest "
        "absolute-weight superpixels are shown. On a saturated score these weights are "
        "near zero and their sign can change between runs.",
    )


def run_lime(
    model_input: np.ndarray,
    model_service,
    num_samples: int,
    target_class: str | None = None,
    progress=None,
) -> dict:
    try:
        from lime import lime_image
    except Exception as exc:  # pragma: no cover - depends on optional install
        raise LimeError(f"LIME is not available: {exc}") from exc

    image = np.asarray(model_input, dtype=np.float64)
    if image.shape != (224, 224, 3):
        raise LimeError(f"LIME expects 224x224x3, got {image.shape}")

    def predict_fn(images: np.ndarray) -> np.ndarray:
        batch = np.asarray(images, dtype=np.float32)
        p_cn = model_service.predict_batch(batch, batch_size=32)
        p_cn = np.clip(p_cn, 1e-7, 1.0 - 1e-7)
        # Column order must match CLASSES so LIME's class indices stay aligned.
        probabilities = np.zeros((p_cn.shape[0], len(CLASSES)), dtype=np.float32)
        probabilities[:, AD_CLASS_INDEX] = 1.0 - p_cn
        probabilities[:, CN_CLASS_INDEX] = p_cn
        return probabilities

    if progress is not None:
        progress(10, "Segmenting the slice into superpixels")

    explainer = lime_image.LimeImageExplainer(random_state=42)
    explanation = explainer.explain_instance(
        image,
        predict_fn,
        top_labels=2,
        hide_color=0,
        num_samples=int(num_samples),
        batch_size=32,
        random_seed=42,
    )

    p_cn = model_service.predict_array(model_input)
    predicted_class = (
        CLASSES[AD_CLASS_INDEX] if p_cn < AD_PREDICTION_THRESHOLD else CLASSES[CN_CLASS_INDEX]
    )
    if target_class is None:
        target_class = predicted_class
    if target_class not in CLASSES:
        raise LimeError(f"target_class must be one of {CLASSES}, got {target_class}")
    label_index = CLASSES.index(target_class)

    if progress is not None:
        progress(85, "Selecting the most influential superpixels")

    _, mask = explanation.get_image_and_mask(
        label_index,
        positive_only=True,
        num_features=5,
        hide_rest=False,
    )
    mask_bool, selection, selection_note = select_explanation_mask(
        mask,
        explanation.segments,
        explanation.local_exp[label_index],
        5,
    )
    heatmap = mask_bool.astype(np.float32)

    metadata = {
        "target_class": target_class,
        "predicted_class": predicted_class,
        "p_cn": float(p_cn),
        "p_ad": float(1.0 - p_cn),
        "num_samples": int(num_samples),
        "num_features": 5,
        "positive_only": True,
        "hide_color": 0,
        "top_labels": 2,
        "random_seed": 42,
        "selection": selection,
        "mask_pixels": int(mask_bool.sum()),
        "explained_output": (
            f"P({SIGMOID_IS_PROBABILITY_OF})"
            if p_cn >= AD_PREDICTION_THRESHOLD
            else f"1 - P({SIGMOID_IS_PROBABILITY_OF})"
        ),
    }
    if selection_note:
        metadata["selection_note"] = selection_note

    return {
        "mask": mask_bool,
        "heatmap": heatmap,
        "metadata": metadata,
    }
