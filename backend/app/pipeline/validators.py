"""Content-based upload validation.

Extensions are checked only as a first gate.  The actual decision is based on
file bytes, nibabel, and Pillow.  No uploaded data leaves this machine.
"""

from __future__ import annotations

import gzip
import math
from pathlib import Path
from typing import cast

import nibabel as nib
import numpy as np
from PIL import Image

from ..config import (
    MAX_DECOMPRESSED_BYTES,
    MAX_UPLOAD_BYTES,
    PNG_CHANNEL_DIFFERENCE_THRESHOLD,
    PNG_MAX_ASPECT_RATIO,
    PNG_MIN_SIDE,
    PNG_SIZE,
    TEMPLATE_EXPECTED_SHAPE,
    TEMPLATE_EXPECTED_SPACING,
)


class ValidationError(Exception):
    """A 4xx error with a stable code for the API."""

    def __init__(self, message: str, code: str = "invalid_input", status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code


def _read_head(path: Path, n: int = 512) -> bytes:
    with path.open("rb") as fh:
        return fh.read(n)


def is_gzip(path: Path) -> bool:
    return _read_head(path, 2) == b"\x1f\x8b"


def has_nifti_header(path: Path) -> bool:
    head = _read_head(path, 348)
    if len(head) < 348:
        return False
    return head[344:348] in (b"n+1\x00", b"ni1\x00")


def is_png(path: Path) -> bool:
    return _read_head(path, 8) == b"\x89PNG\r\n\x1a\n"


def _check_gzip_size(path: Path) -> None:
    """Reject gzip streams whose decompressed payload exceeds MAX_DECOMPRESSED_BYTES."""
    total = 0
    try:
        with gzip.open(path, "rb") as gz:
            while True:
                chunk = gz.read(1024 * 1024)
                if not chunk:
                    break
                total += len(chunk)
                if total > MAX_DECOMPRESSED_BYTES:
                    raise ValidationError(
                        "Decompressed NIfTI stream exceeds the 1 GB safety limit.",
                        code="gzip_bomb",
                        status_code=413,
                    )
    except ValidationError:
        raise
    except Exception as exc:
        raise ValidationError(
            f"Gzipped NIfTI stream is corrupted or truncated: {exc}",
            code="invalid_nifti",
        ) from exc


def validate_nifti(path: Path) -> dict:
    """Validate a NIfTI file by content and return structural metadata."""
    if not (is_gzip(path) or has_nifti_header(path)):
        raise ValidationError(
            "This is not a readable NIfTI file. Expected gzip magic 1f 8b or a NIfTI-1 header.",
            code="invalid_nifti",
        )
    if is_gzip(path):
        _check_gzip_size(path)

    try:
        img = cast(nib.Nifti1Image, nib.load(str(path)))
        shape = tuple(int(v) for v in img.shape)
        if img.ndim != 3:
            raise ValidationError(
                f"Expected a 3D brain volume, but this file has {img.ndim} dimensions "
                f"with shape {shape}.",
                code="not_3d",
            )
        if any(v < 8 for v in shape):
            raise ValidationError(
                f"Volume shape {shape} is too small to be a brain MRI.",
                code="volume_too_small",
            )
        itemsize = max(1, int(img.get_data_dtype().itemsize))
        if math.prod(shape) * itemsize > MAX_DECOMPRESSED_BYTES:
            raise ValidationError(
                "Decompressed NIfTI volume exceeds the 1 GB safety limit.",
                code="volume_too_large",
                status_code=413,
            )
        data = np.asanyarray(img.dataobj)
        if data.size == 0:
            raise ValidationError("The NIfTI volume is empty.", code="empty_volume")
        finite = np.isfinite(data)
        if not bool(finite.any()):
            raise ValidationError("The NIfTI volume contains no finite values.", code="nonfinite_volume")
    except ValidationError:
        raise
    except Exception as exc:  # nibabel raises several unrelated exception types
        raise ValidationError(
            f"NIfTI could not be read by nibabel: {exc}",
            code="invalid_nifti",
        ) from exc

    zooms = tuple(float(z) for z in img.header.get_zooms()[:3])
    return {
        "shape": shape,
        "spacing": zooms,
        "dtype": str(data.dtype),
        "min": float(np.nanmin(data)),
        "max": float(np.nanmax(data)),
        "size_bytes": path.stat().st_size,
    }


def _channel_difference(image: Image.Image) -> float:
    rgb = np.asarray(image.convert("RGB"), dtype=np.float32)
    differences = [
        float(np.mean(np.abs(rgb[..., 0] - rgb[..., 1]))),
        float(np.mean(np.abs(rgb[..., 1] - rgb[..., 2]))),
        float(np.mean(np.abs(rgb[..., 0] - rgb[..., 2]))),
    ]
    return max(differences)


def validate_png(path: Path) -> dict:
    """Validate a slice PNG by signature, size, shape, and channel content."""
    if not is_png(path):
        raise ValidationError(
            "This is not a valid PNG file. The PNG signature is missing.",
            code="invalid_png",
        )
    try:
        with Image.open(path) as probe:
            probe.verify()
        with Image.open(path) as image:
            width, height = image.size
            mode = image.mode
            if width < PNG_MIN_SIDE or height < PNG_MIN_SIDE:
                raise ValidationError(
                    f"PNG is {width}x{height}; a useful slice must be at least "
                    f"{PNG_MIN_SIDE}x{PNG_MIN_SIDE}.",
                    code="png_too_small",
                )
            aspect = max(width, height) / max(1, min(width, height))
            if aspect > PNG_MAX_ASPECT_RATIO:
                raise ValidationError(
                    f"PNG is {width}x{height} (aspect {aspect:.2f}). Upload a single "
                    "square-ish brain slice, not a screenshot or a montage.",
                    code="png_not_square",
                )
            difference = _channel_difference(image)
            if difference > PNG_CHANNEL_DIFFERENCE_THRESHOLD:
                raise ValidationError(
                    "This PNG appears to be a colour image or screenshot. Upload the "
                    "single-channel grayscale slice produced by the slicing pipeline.",
                    code="png_colour",
                )
            grayscale = image.convert("L")
    except ValidationError:
        raise
    except Exception as exc:
        raise ValidationError(f"PNG could not be read: {exc}", code="invalid_png") from exc

    return {
        "width": width,
        "height": height,
        "mode": mode,
        "size_bytes": path.stat().st_size,
        "channel_difference": difference,
        "grayscale": grayscale,
    }


def prepare_png_slice(path: Path, out_path: Path) -> np.ndarray:
    """Validate a PNG and write the canonical 224x224 single-channel slice.

    This deliberately uses Pillow's default resize behaviour, matching the
    notebook's ``Image.fromarray(u8).convert('L').resize((224, 224))`` call.
    The returned array is the RGB tensor the model sees (values remain 0..255).
    """
    info = validate_png(path)
    grayscale = info.pop("grayscale")
    resized = grayscale.resize(PNG_SIZE)
    resized.save(out_path, format="PNG")
    return np.asarray(resized.convert("RGB"))


def nifti_is_probably_preprocessed(info: dict) -> bool:
    """Heuristic only: pre-fill the checkbox, never silently skip step A."""
    shape = tuple(info.get("shape", ()))
    spacing = tuple(info.get("spacing", ()))
    lo = info.get("min")
    hi = info.get("max")
    shape_ok = shape == tuple(TEMPLATE_EXPECTED_SHAPE)
    spacing_ok = len(spacing) == 3 and all(
        abs(s - t) <= 0.05 for s, t in zip(spacing, TEMPLATE_EXPECTED_SPACING)
    )
    range_ok = False
    if lo is not None and hi is not None:
        range_ok = -1e-6 <= float(lo) and float(hi) <= 1.0 + 1e-6
    return bool(shape_ok and spacing_ok and range_ok)


def inspect_nifti(path: Path) -> dict:
    info = validate_nifti(path)
    info["is_probably_preprocessed"] = nifti_is_probably_preprocessed(info)
    return info


def validate_upload(path: Path, suffix: str) -> tuple[str, dict]:
    """Return (detected_type, metadata) or raise ValidationError."""
    if path.stat().st_size == 0:
        raise ValidationError("The uploaded file is empty.", code="empty_file")
    if path.stat().st_size > MAX_UPLOAD_BYTES:
        raise ValidationError(
            f"Upload exceeds the {MAX_UPLOAD_BYTES // (1024 * 1024)} MB limit.",
            code="file_too_large",
            status_code=413,
        )

    lower = suffix.lower()
    png_content = is_png(path)
    nifti_content = is_gzip(path) or has_nifti_header(path)

    if lower == ".png":
        if not png_content:
            raise ValidationError(
                "The file is named .png but its bytes are not a PNG.",
                code="extension_content_mismatch",
            )
        return "png", validate_png(path)
    if lower in (".nii", ".nii.gz"):
        if not nifti_content:
            raise ValidationError(
                "The file is named as NIfTI but its bytes are not NIfTI.",
                code="extension_content_mismatch",
            )
        return "nifti", validate_nifti(path)

    raise ValidationError(
        "Only .nii, .nii.gz, and .png uploads are accepted.",
        code="unsupported_extension",
    )


def gzip_is_valid(path: Path) -> bool:
    """Cheap integrity check used before nibabel in error messages."""
    if not is_gzip(path):
        return True
    try:
        with gzip.open(path, "rb") as fh:
            fh.read(1024)
        return True
    except Exception:
        return False
