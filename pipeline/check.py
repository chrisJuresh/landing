"""Says whether a picture found somewhere is one of ours, and which copy it was taken from.

    private/venv/Scripts/python.exe pipeline/check.py found.jpg [another.png ...]
    private/venv/Scripts/python.exe pipeline/check.py --never screenshot.png   # and take it off this site for good

It works on a screenshot, a crop or an edit. The answer has three parts: the public Pixel Seal mark,
which anybody can check for themselves, and the two secret patterns, which need the key and the original.
"""

from __future__ import annotations

import datetime
import sqlite3
import sys

import cv2
import numpy as np
from PIL import Image, ImageOps

import build
import gate
import library
import pictures
import pixelseal
import trace

LIKELY = 60


def candidates(rgb: np.ndarray, photos: list[library.Photo]) -> list[library.Photo]:
    """The likeliest photographs, by the vectors the photos app already has of every one."""
    from photolib import looks

    conn = sqlite3.connect(library.CATALOG, uri=True)
    known = {p.sha: p for p in photos}
    rows = [(sha, v) for sha, v in conn.execute(
        "SELECT sha256, vector FROM fingerprint WHERE model = ? AND version = ?", (looks.MODEL, looks.MODEL_VERSION)) if sha in known]
    vectors = np.stack([np.frombuffer(v, "<f4") for _, v in rows])
    both = np.stack([looks.preprocess(rgb), looks.preprocess(rgb[:, ::-1].copy())])
    like = (vectors @ looks.load_encoder()(both).T).max(1)
    return [known[rows[i][0]] for i in np.argsort(-like)[:LIKELY]]


def same(rgb: np.ndarray, photos: list[library.Photo]) -> tuple[library.Photo, bool] | None:
    """Which of them it is, and whether it was mirrored, by points that lie the same way in both."""
    sift, match = cv2.SIFT_create(2500), cv2.BFMatcher()

    def points(frame):
        grey = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        by = min(1, 900 / max(grey.shape))
        return sift.detectAndCompute(cv2.resize(grey, None, fx=by, fy=by, interpolation=cv2.INTER_AREA), None)

    bgr = rgb[:, :, ::-1]
    suspects = [points(bgr), points(bgr[:, ::-1].copy())]
    best, answer = 14, None
    for photo in photos:
        kb, db = points(gate.read(photo.preview))
        for mirrored, (ka, da) in enumerate(suspects):
            if da is None or db is None or len(ka) < 4 or len(kb) < 4:
                continue
            good = [m[0] for m in match.knnMatch(da, db, 2) if len(m) == 2 and m[0].distance < 0.72 * m[1].distance]
            if len(good) <= best:
                continue
            _, kept = cv2.findHomography(np.float32([ka[m.queryIdx].pt for m in good]), np.float32([kb[m.trainIdx].pt for m in good]), cv2.USAC_MAGSAC, 3)
            if kept is not None and kept.sum() > best:
                best, answer = int(kept.sum()), (photo, bool(mirrored))
    return answer


def main() -> None:
    files = [a for a in sys.argv[1:] if a != "--never"]
    if not files:
        raise SystemExit(__doc__)
    key = trace.master()
    shown = set(build.PROOF.read_text().split())  # ever, not only now: a copy outlives the photograph's time here
    photos = [p for p in library.files() if build.commitment(p.sha, key) in shown]
    for file in files:
        rgb = np.asarray(ImageOps.exif_transpose(Image.open(file)).convert("RGB"))
        bits, odds = pixelseal.detect(rgb)
        print(f"\n{file}, {rgb.shape[1]}×{rgb.shape[0]}")
        print(f"  Pixel Seal: {bits} of 256 bits agree" + (f", which chance does once in 10^{-odds:.0f}: it carries our mark" if odds < -6 else ": no sign of it"))
        found = same(rgb, candidates(rgb, photos))
        if not found:
            print("  It is not a photograph this site shows, or there is too little of it to tell.")
            continue
        photo, mirrored = found
        print(f"  Photograph {photo.sha[:16]}, site id {build.name(photo.sha, key)}{', mirrored' if mirrored else ''}\n  Original: {photo.original}")
        if "--never" in sys.argv:
            with library.NEVER.open("a") as out:
                out.write(photo.sha + "\n")
            print("  It will be gone from the site after the next sync.")
        if not photo.original.exists():
            print("  The secret patterns need the original: wake the disk and run this again.")
            continue
        r = trace.read(rgb[:, ::-1].copy() if mirrored else rgb, pictures.original(photo), build.name(photo.sha, key), key)
        if r is None:
            print("  Too little lines up with the original to read the secret patterns.")
            continue
        print(f"  Site pattern: {r.site:.1f} standard deviations from chance" + (": it was copied from this site" if r.site > 6 else ": not there"))
        if r.odds < -3:
            when = datetime.datetime.fromtimestamp(r.second, datetime.timezone.utc).astimezone()
            print(f"  This copy was made for the page loaded at {when:%d %B %Y, %H:%M:%S %Z}, by odds of at least 10^{-r.odds:.0f} to 1")
        else:
            print("  Which load it came from cannot be told.")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf8")
    main()
