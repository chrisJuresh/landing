"""Does what a thief would to delivered copies, and says which of the three proofs outlive it.

    python pipeline/attack.py [how many photographs] [width delivered] [phone]

With `phone`, each is made from the smaller copy stored, as it is for a phone.
"""

from __future__ import annotations

import contextlib
import io
import json
import os
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

import build
import library
import pictures
import pixelseal
import trace

SECOND = 2_600_000
LOADS = [SECOND - 7919 * n for n in range(12)]


def jpeg(im: Image.Image, q: int) -> Image.Image:
    out = io.BytesIO()
    im.save(out, "JPEG", quality=q)
    return Image.open(out).convert("RGB")


def size(im, edge):
    im = im.copy()
    im.thumbnail((edge, edge), Image.Resampling.BICUBIC)
    return im


def crop(im, share, x=0.4, y=0.35):
    w, h = im.size
    cw, ch = int(w * share ** .5), int(h * share ** .5)
    return im.crop((int((w - cw) * x), int((h - ch) * y), int((w - cw) * x) + cw, int((h - ch) * y) + ch))


def screenshot(im):
    """Scaled by the screen, on a page, cropped by hand a little inside the edge, saved, and sent through an app."""
    im = im.resize((int(im.width * .83), int(im.height * .83)), Image.Resampling.BILINEAR)
    return jpeg(im.crop((7, 5, im.width - 11, im.height - 9)), 75)


def noise(im, sigma):
    a = np.asarray(im).astype(np.float32)
    return Image.fromarray((a + np.random.default_rng(1).normal(0, sigma, a.shape)).clip(0, 255).astype(np.uint8))


def instagram(im):
    return jpeg(ImageEnhance.Contrast(ImageEnhance.Color(size(im, 1080)).enhance(1.35)).enhance(1.15), 72)


def denoise(im):
    return Image.fromarray(cv2.fastNlMeansDenoisingColored(np.asarray(size(im, 1600)), None, 4, 4, 5, 15))


ATTACKS = {
    "as delivered": lambda im: im,
    "screenshot": screenshot,
    "1080px, filter, q72": instagram,
    "half cropped away": lambda im: jpeg(crop(im, .5), 85),
    "a fifth left, q80": lambda im: jpeg(crop(im, .2), 80),
    "turned 3 degrees": lambda im: jpeg(crop(im.rotate(3, Image.Resampling.BICUBIC), .8, .5, .5), 80),
    "mirrored": lambda im: jpeg(im.transpose(Image.Transpose.FLIP_LEFT_RIGHT), 85),
    "q30": lambda im: jpeg(im, 30),
    "640px, q60": lambda im: jpeg(size(im, 640), 60),
    "blurred": lambda im: jpeg(im.filter(ImageFilter.GaussianBlur(1.6)), 80),
    "noise": lambda im: jpeg(noise(im, 9), 85),
    "denoised": denoise,
    "black and white": lambda im: jpeg(im.convert("L").convert("RGB"), 80),
}


def forger():
    """WMForger, which Meta publishes beside Pixel Seal: it learned what such marks look like and takes them out."""
    folder = library.PRIVATE / "videoseal/wmforger"
    sys.path.insert(0, str(folder))
    with contextlib.chdir(folder):
        import optimize_image as it

        net = it.get_artifact_discriminator(str(library.PRIVATE / "models/convnext_pref_model.pth"))
    return lambda im, steps: it.get_watermark(im, it.optimize(im, net, num_steps=steps))[0]


def stamp(stored: Path, to: Path, photo: str, second: int, width: int, *full: int) -> dict:
    out = subprocess.run(["node", "tools/stamp.mjs", stored, to, photo, str(second), str(width), *map(str, full)], cwd=Path(__file__).parents[1] / "site",
                         env=os.environ | {"LANDING_KEY": trace.KEY_FILE.read_text()}, capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def main() -> None:
    phone = sys.argv[-1] == "phone" and bool(sys.argv.pop())
    count, width = (int(v) for v in (*sys.argv[1:], *("3", "1600")[len(sys.argv) - 1:]))
    ok = build.held()
    photos = [p for p in library.photos() if p.sha in ok]
    photos = photos[::max(1, len(photos) // count)][:count]
    key, rows, remove = trace.master(), {}, forger()
    with tempfile.TemporaryDirectory() as folder:
        for photo in photos:
            whole, name = pictures.original(photo), photo.sha[:12]
            path, copy = Path(folder) / name, Path(folder) / f"{name}.jpg"
            avif, full = pictures.stored(whole), (whole.shape[1], whole.shape[0]) if phone else ()
            path.write_bytes(pictures.smaller(avif) if phone else avif)
            said = stamp(path, copy, name, SECOND, width, *full)
            print(name, whole.shape, f"stored {path.stat().st_size // 1000} kB, delivered", said, flush=True)
            im = Image.open(copy).convert("RGB")
            # Twelve loads averaged, which wears each one's own pattern down and leaves the other two.
            many = [im]
            for second in LOADS[1:]:
                stamp(path, copy, name, second, width, *full)
                many.append(Image.open(copy).convert("RGB"))
            mean = Image.fromarray(np.mean([np.asarray(m, np.float32) for m in many], 0).round().astype(np.uint8))

            def one(item):
                label, attack = item
                got = np.asarray(attack(im))
                turned = got[:, ::-1].copy() if label == "mirrored" else got
                return label, pixelseal.detect(got), trace.read(turned, whole, name, key)

            pixelseal.model()
            with ThreadPoolExecutor(3) as pool:
                for label, seal, r in pool.map(one, {**ATTACKS, "12 loads averaged": lambda _, mean=mean: jpeg(mean, 90),
                                          "WMForger": lambda _, got=remove(im, 64): jpeg(got, 90), "WMForger, 4 times": lambda _, got=remove(im, 256): jpeg(got, 90),
                                          "averaged and WMForger": lambda _, got=remove(mean, 128): jpeg(got, 85)}.items()):
                    rows.setdefault(label, []).append((seal, r))
    print(f"\n{'':22}{'Pixel Seal /256':>20}{'site pattern, sd':>22}{'load pattern, sd':>22}   right second")
    for label, got in rows.items():
        each = lambda f: " ".join(f(r) for r in got)
        print(f"{label:22}{each(lambda r: str(r[0][0])):>20}{each(lambda r: f'{r[1].site:.0f}' if r[1] else '-'):>22}"
              f"{each(lambda r: f'{r[1].load:.0f}' if r[1] else '-'):>22}   "
              + each(lambda r: 'yes' if r[1] and r[1].second - trace.EPOCH in LOADS and r[1].odds < -3 else 'no'))


if __name__ == "__main__":
    began = time.time()
    main()
    print(f"{time.time() - began:.0f} s")
