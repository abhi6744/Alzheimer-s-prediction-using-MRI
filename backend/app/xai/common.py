"""Shared heatmap helpers for every XAI method."""

from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image


def normalize_map(heatmap: np.ndarray) -> np.ndarray:
    heatmap = np.nan_to_num(np.asarray(heatmap, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    lo = float(heatmap.min())
    hi = float(heatmap.max())
    if hi - lo <= 1e-8:
        return np.zeros_like(heatmap, dtype=np.float32)
    return ((heatmap - lo) / (hi - lo)).astype(np.float32)


def resize_map(heatmap: np.ndarray, size: tuple[int, int] = (224, 224)) -> np.ndarray:
    heatmap = normalize_map(heatmap)
    image = Image.fromarray((heatmap * 255.0).clip(0, 255).astype(np.uint8))
    image = image.resize(size, Image.Resampling.BILINEAR)
    return np.asarray(image, dtype=np.float32) / 255.0


def _jet(heatmap: np.ndarray) -> np.ndarray:
    import matplotlib

    colormap = matplotlib.colormaps.get_cmap("jet")
    rgba = colormap(heatmap)
    return (rgba[..., :3] * 255.0).astype(np.uint8)


def save_raw_heatmap(heatmap: np.ndarray, out_path: str | Path) -> None:
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(_jet(normalize_map(heatmap))).save(out_path, format="PNG")


def save_overlay(
    original_rgb: np.ndarray,
    heatmap: np.ndarray,
    out_path: str | Path,
    alpha: float = 0.45,
) -> None:
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    original = np.asarray(original_rgb, dtype=np.float32)
    heatmap = normalize_map(resize_map(heatmap))
    colour = _jet(heatmap).astype(np.float32)
    blended = np.clip(original * (1.0 - alpha) + colour * alpha, 0, 255).astype(np.uint8)
    Image.fromarray(blended).save(out_path, format="PNG")


def save_lime_overlay(
    original_rgb: np.ndarray,
    mask: np.ndarray,
    out_path: str | Path,
) -> None:
    """Draw LIME's selected superpixels as green boundaries."""
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    from skimage.segmentation import mark_boundaries

    original = np.asarray(original_rgb, dtype=np.float32)
    mask_bool = np.asarray(mask).astype(bool)
    marked = mark_boundaries(original / 255.0, mask_bool, color=(0.1, 1.0, 0.2))
    Image.fromarray((marked * 255.0).clip(0, 255).astype(np.uint8)).save(
        out_path, format="PNG"
    )
