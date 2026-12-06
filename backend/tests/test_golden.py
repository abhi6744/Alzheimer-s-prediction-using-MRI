"""Phase 1 parity checks against the notebooks and the trained artifact."""

from __future__ import annotations

import numpy as np
import nibabel as nib
import pytest
from PIL import Image

from app.config import AD_PREDICTION_THRESHOLD, CLASSES, SIGMOID_IS_PROBABILITY_OF
from app.pipeline.slicing import (
    extract_middle_slice_png,
    minmax_norm,
    png_to_model_tensor,
)
from app.pipeline.validators import nifti_is_probably_preprocessed

from conftest import FIXTURES


def _notebook_reference_slice(nii_path, out_path):
    """Verbatim logic from ml_project_AD / verify_3d (independent of app code)."""
    img = nib.load(str(nii_path))
    data = img.get_fdata().astype(np.float32)
    data = np.nan_to_num(data)
    mid = data.shape[2] // 2
    slice_2d = data[:, :, mid]
    slice_2d = np.rot90(slice_2d)
    arr = (slice_2d - np.min(slice_2d)) / (np.max(slice_2d) - np.min(slice_2d) + 1e-8)
    u8 = (arr * 255).clip(0, 255).astype(np.uint8)
    Image.fromarray(u8).convert("L").resize((224, 224)).save(out_path)
    return mid


def test_slice_extraction_matches_notebook(tmp_path):
    rng = np.random.default_rng(42)
    data = rng.random((32, 40, 36), dtype=np.float32) * 1000.0
    data[10:20, 10:25, 18] = 3000.0
    source = tmp_path / "synthetic.nii.gz"
    nib.save(nib.Nifti1Image(data, np.eye(4)), str(source))

    expected_path = tmp_path / "expected.png"
    actual_path = tmp_path / "actual.png"
    mid = _notebook_reference_slice(source, expected_path)
    info = extract_middle_slice_png(source, actual_path)

    expected = np.asarray(Image.open(expected_path), dtype=np.uint8)
    actual = np.asarray(Image.open(actual_path), dtype=np.uint8)
    assert info["mid_index"] == mid == 18
    assert np.array_equal(actual, expected), "Slicing differs from the notebook reference."
    assert actual.shape == (224, 224)


def test_model_tensor_is_raw_0_255_float32():
    tensor = png_to_model_tensor(FIXTURES / "slice_AD.png")
    assert tensor.shape == (224, 224, 3)
    assert tensor.dtype == np.float32
    assert float(tensor.max()) == 255.0
    assert np.array_equal(tensor[..., 0], tensor[..., 1])
    assert np.array_equal(tensor[..., 1], tensor[..., 2])


def test_minmax_parity():
    array = np.array([2.0, 4.0, 6.0], dtype=np.float32)
    np.testing.assert_allclose(minmax_norm(array), [0.0, 0.5, 1.0], atol=1e-7)


def test_label_direction_and_confidence(model):
    assert CLASSES == ["AD", "CN"]
    assert SIGMOID_IS_PROBABILITY_OF == "CN"
    assert AD_PREDICTION_THRESHOLD == 0.5

    p_cn_ad = model.predict_array(png_to_model_tensor(FIXTURES / "slice_AD.png"))
    p_cn_cn = model.predict_array(png_to_model_tensor(FIXTURES / "slice_CN.png"))

    assert p_cn_ad < 0.5, f"Expected AD, got P(CN)={p_cn_ad:.4f}"
    assert p_cn_cn >= 0.5, f"Expected CN, got P(CN)={p_cn_cn:.4f}"
    assert 1.0 - p_cn_ad > 0.9
    assert p_cn_cn > 0.9


def test_preprocessed_heuristic(tmp_path):
    rng = np.random.default_rng(7)
    shaped = nib.Nifti1Image(
        rng.random((182, 218, 182), dtype=np.float32), np.eye(4)
    )
    raw = nib.Nifti1Image(rng.random((256, 256, 120), dtype=np.float32), np.eye(4) * 2)
    for name, image in (("pre.nii.gz", shaped), ("raw.nii.gz", raw)):
        nib.save(image, str(tmp_path / name))
    from app.pipeline.validators import validate_nifti

    assert nifti_is_probably_preprocessed(validate_nifti(tmp_path / "pre.nii.gz"))
    assert not nifti_is_probably_preprocessed(validate_nifti(tmp_path / "raw.nii.gz"))


def test_gradcam_targets_are_configured():
    from app.config import GRADCAM_TARGETS

    assert list(GRADCAM_TARGETS) == ["resnet50", "efficientnetb0", "densenet121", "vgg16"]
    assert GRADCAM_TARGETS["resnet50"]["layer"] == "conv5_block3_out"
    assert GRADCAM_TARGETS["vgg16"]["layer"] == "block5_conv3"


def test_lime_absolute_fallback_never_returns_an_empty_mask():
    from app.xai.lime_explainer import (
        features_to_mask,
        select_explanation_mask,
        top_absolute_features,
    )

    # Every weight non-positive, as observed on a saturated AD score.
    weights = [(7, -0.001), (3, -0.4), (5, 0.0), (9, -0.2), (1, -0.9), (2, -0.05)]
    selected = top_absolute_features(weights, 3)
    assert selected == [1, 3, 9]

    segments = np.zeros((4, 4), dtype=np.int32)
    segments[:2, :2] = 1
    segments[:2, 2:] = 3
    segments[2:, :2] = 9
    mask = features_to_mask(segments, selected)
    assert mask.dtype == bool
    assert int(mask.sum()) == 12
    assert mask[:2].all() and not mask[2:, 2:].any()

    # An empty positive-only mask must fall back, not ship a blank overlay.
    empty = np.zeros((4, 4), dtype=bool)
    fallback, selection, note = select_explanation_mask(empty, segments, weights, 3)
    assert selection == "absolute_weight_fallback"
    assert note and "absolute-weight" in note
    assert int(fallback.sum()) > 0

    # A non-empty positive mask is returned unchanged with no note.
    kept, selection, note = select_explanation_mask(mask, segments, weights, 3)
    assert selection == "positive_only"
    assert note is None
    assert np.array_equal(kept, mask)
