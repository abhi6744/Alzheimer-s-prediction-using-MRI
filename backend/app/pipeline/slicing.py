"""2D slice extraction, copied exactly from the ``ml_project_AD`` notebook.

Ground truth (``verify_3d`` / ``ml_project_AD``):

    img = nib.load(path)
    data = img.get_fdata().astype(np.float32)
    data = np.nan_to_num(data)
    mid = data.shape[2] // 2
    slice_2d = data[:, :, mid]
    slice_2d = np.rot90(slice_2d)
    arr = minmax_norm(slice_2d)
    u8 = (arr * 255).clip(0, 255).astype(np.uint8)
    Image.fromarray(u8).convert("L").resize((224, 224)).save(out)

The model then sees ``Image.open(png).convert("RGB")`` as float32 with values
still in 0..255.  No ``/255`` happens anywhere.
"""

from __future__ import annotations

from pathlib import Path
from typing import cast

import nibabel as nib
import numpy as np
from PIL import Image

from ..config import MIDDLE_AXIS, MINMAX_EPS, PNG_SIZE


def minmax_norm(array: np.ndarray) -> np.ndarray:
    array = np.nan_to_num(np.asarray(array, dtype=np.float32))
    vmin = float(array.min())
    vmax = float(array.max())
    return ((array - vmin) / (vmax - vmin + MINMAX_EPS)).astype(np.float32)


def to_uint8(array: np.ndarray) -> np.ndarray:
    return (minmax_norm(array) * 255.0).clip(0, 255).astype(np.uint8)


def _middle_slice(data: np.ndarray, axis: int) -> np.ndarray:
    mid = data.shape[axis] // 2
    if axis == 0:
        return data[mid, :, :]
    if axis == 1:
        return data[:, mid, :]
    return data[:, :, mid]


def extract_middle_slice_png(
    nii_path: str | Path,
    out_png_path: str | Path,
    axis: int = MIDDLE_AXIS,
    png_size: tuple[int, int] = PNG_SIZE,
) -> dict:
    """Write the canonical 224x224 grayscale mid-slice PNG."""
    nii_path = Path(nii_path)
    out_png_path = Path(out_png_path)
    img = cast(nib.Nifti1Image, nib.load(str(nii_path)))
    data = np.nan_to_num(img.get_fdata().astype(np.float32))

    mid_idx = data.shape[axis] // 2
    slice_2d = np.rot90(_middle_slice(data, axis))
    slice_uint8 = to_uint8(slice_2d)

    pil_img = Image.fromarray(slice_uint8).convert("L").resize(png_size)
    out_png_path.parent.mkdir(parents=True, exist_ok=True)
    pil_img.save(out_png_path, format="PNG")

    return {
        "mid_index": int(mid_idx),
        "axis": int(axis),
        "source_shape": [int(v) for v in data.shape],
        "output_size": [int(png_size[0]), int(png_size[1])],
        "raw_min": float(np.nanmin(slice_2d)),
        "raw_max": float(np.nanmax(slice_2d)),
        "uint8_min": int(slice_uint8.min()),
        "uint8_max": int(slice_uint8.max()),
    }


def extract_orthogonal_preview(nii_path: str | Path, out_png_path: str | Path) -> dict:
    """Three-panel axial/coronal/sagittal preview for the UI."""
    nii_path = Path(nii_path)
    out_png_path = Path(out_png_path)
    img = cast(nib.Nifti1Image, nib.load(str(nii_path)))
    data = np.nan_to_num(img.get_fdata().astype(np.float32))

    panels: list[Image.Image] = []
    for axis in (0, 1, 2):
        slice_2d = np.rot90(_middle_slice(data, axis))
        panel = Image.fromarray(to_uint8(slice_2d)).convert("L").resize(PNG_SIZE)
        panels.append(panel)

    canvas = Image.new("L", (PNG_SIZE[0] * 3, PNG_SIZE[1]), color=0)
    for i, panel in enumerate(panels):
        canvas.paste(panel, (i * PNG_SIZE[0], 0))
    canvas.save(out_png_path, format="PNG")

    return {
        "source_shape": [int(v) for v in data.shape],
        "panels": ["axial", "coronal", "sagittal"],
        "output_size": [int(canvas.width), int(canvas.height)],
    }


def canonical_png(src: str | Path, out_png_path: str | Path) -> dict:
    """Normalise an uploaded PNG to the trained 224x224 grayscale slice.

    Pillow's default resize filter is used, matching the notebook call
    ``Image.fromarray(u8).convert("L").resize((224, 224))``.
    """
    src = Path(src)
    out_png_path = Path(out_png_path)
    with Image.open(src) as image:
        width, height = image.size
        grayscale = image.convert("L").resize(PNG_SIZE)
        grayscale.save(out_png_path, format="PNG")
    return {
        "source_size": [int(width), int(height)],
        "output_size": [int(PNG_SIZE[0]), int(PNG_SIZE[1])],
    }


def png_to_model_tensor(png_path: str | Path) -> np.ndarray:
    """Exact model input: RGB uint8 -> float32, range 0..255, no /255."""
    with Image.open(png_path) as image:
        array = np.asarray(image.convert("RGB"), dtype=np.uint8)
    return array.astype(np.float32)


def png_to_uint8_rgb(png_path: str | Path) -> np.ndarray:
    with Image.open(png_path) as image:
        return np.asarray(image.convert("RGB"), dtype=np.uint8)
