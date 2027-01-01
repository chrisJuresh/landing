"""Pictures in and out: an original at its canonical size, and the stored copy made from it."""

from __future__ import annotations

import io

import numpy as np
from PIL import Image, ImageCms, ImageOps

import library

SMALL = 1600  # as in site/lib/deliver.mjs
QUALITY = 86  # AVIF, 4:4:4: about 42 dB from what went in, before the delivery's own JPEG


def original(photo: library.Photo) -> np.ndarray:
    """RGB in sRGB, 2560 on its long edge."""
    with Image.open(photo.original) as opened:
        profile = opened.info.get("icc_profile")
        picture = ImageOps.exif_transpose(opened).convert("RGB")
    if profile:
        source = ImageCms.ImageCmsProfile(io.BytesIO(profile))
        picture = ImageCms.profileToProfile(picture, source, ImageCms.createProfile("sRGB"), ImageCms.Intent.RELATIVE_COLORIMETRIC)
    w, h = picture.size
    by = 2560 / max(w, h)
    return np.asarray(picture.resize((round(w * by), round(h * by)), Image.Resampling.LANCZOS))


def smaller(avif: bytes) -> bytes:
    """The stored copy again, smaller and as what decodes fastest, which is what a phone is served from."""
    picture = Image.open(io.BytesIO(avif)).convert("RGB")
    picture.thumbnail((SMALL, SMALL), Image.Resampling.LANCZOS)
    out = io.BytesIO()
    picture.save(out, "JPEG", quality=93, subsampling=0, optimize=True)
    return out.getvalue()


def stored(rgb: np.ndarray) -> bytes:
    """`rgb` with the Pixel Seal mark, as the AVIF the server starts from. No EXIF, place or profile."""
    import pixelseal

    marked = pixelseal.embed(rgb)
    noise = np.random.default_rng(0).random(marked.shape[:2], np.float32)[..., None]
    out = io.BytesIO()
    Image.fromarray(np.floor(marked + noise).clip(0, 255).astype(np.uint8)).save(
        out, "AVIF", quality=QUALITY, speed=6, subsampling="4:4:4", advanced={"tune": "iq"}, exif=b"", xmp=b"", icc_profile=None)
    return out.getvalue()
