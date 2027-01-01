"""Reads back the two hidden patterns `site/lib/mark.mjs` puts in every copy.

Having the original is what makes them readable: the suspect picture is laid over it, the original
is taken away, and what is left is compared with what only the key can predict.
"""

from __future__ import annotations

import base64
import math
import time
from typing import NamedTuple

import cv2
import numpy as np
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

import library

EDGE, STEP, CELL, BITS, EPOCH = 2560, 6, 13, 30, 1796083200
KEY_FILE = library.PRIVATE / "key"


def master() -> bytes:
    return base64.b64decode(KEY_FILE.read_text())


def derive(key: bytes, purpose: str, photo: str = "") -> bytes:
    return HKDF(SHA256(), 32, b"landing", f"{purpose}|{photo}".encode()).derive(key)


def coins(key: bytes, purpose: str, photo: str, count: int) -> np.ndarray:
    stream = Cipher(algorithms.AES(derive(key, purpose, photo)), modes.CTR(bytes(16))).encryptor()
    return np.frombuffer(stream.update(bytes(count)), np.uint8) & 1


def shape(w: int, h: int) -> tuple[int, int]:
    """The lattice's columns and rows."""
    by = EDGE / max(w, h)
    return math.ceil(round(w * by) / STEP), math.ceil(round(h * by) / STEP)


class Reading(NamedTuple):
    site: float  # standard deviations from chance that it came from the site
    second: int  # since the Unix epoch, when its page was loaded
    load: float  # standard deviations for that second
    odds: float  # log10 of the odds of so good a match by chance, over every second so far
    overlap: float  # share of the photograph that was there to read


def align(suspect: np.ndarray, original: np.ndarray) -> tuple[np.ndarray, np.ndarray] | None:
    """`suspect` laid over `original` (both 8-bit grey), and where there is any of it."""
    side = 1400 / max(original.shape)
    small = cv2.resize(original, None, fx=side, fy=side, interpolation=cv2.INTER_AREA)
    by = min(1.0, 1400 / max(suspect.shape))
    other = cv2.resize(suspect, None, fx=by, fy=by, interpolation=cv2.INTER_AREA) if by < 1 else suspect
    sift = cv2.SIFT_create(6000, contrastThreshold=0.01)
    ka, da = sift.detectAndCompute(other, None)
    kb, db = sift.detectAndCompute(small, None)
    if da is None or db is None or len(ka) < 12 or len(kb) < 12:
        return None
    good = [m for m, n in (p for p in cv2.BFMatcher().knnMatch(da, db, 2) if len(p) == 2) if m.distance < 0.75 * n.distance]
    if len(good) < 12:
        return None
    a = np.float32([ka[m.queryIdx].pt for m in good]) + 0.5
    b = np.float32([kb[m.trainIdx].pt for m in good]) + 0.5
    move, kept = cv2.findHomography(a / by, b / side, cv2.USAC_MAGSAC, 1.5)
    if move is None or kept.sum() < 12:
        return None
    centre = np.array([[1, 0, 0.5], [0, 1, 0.5], [0, 0, 1]])  # pixel centres to corners and back
    move = np.linalg.inv(centre) @ move @ centre
    h, w = original.shape
    laid = cv2.warpPerspective(suspect, move, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    there = cv2.warpPerspective(np.full(suspect.shape, 255, np.uint8), move, (w, h), flags=cv2.INTER_NEAREST) > 0
    there = cv2.erode(there.astype(np.uint8), np.ones((9, 9))) > 0
    # What a homography leaves (a lens profile, a slight stretch) is taken out by smooth flow.
    flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_FAST).calc(original, laid, None)
    flow = np.dstack([cv2.GaussianBlur(cv2.medianBlur(np.ascontiguousarray(flow[..., i]), 5), (0, 0), 40) for i in (0, 1)])
    x, y = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    laid = cv2.remap(laid, x + flow[..., 0], y + flow[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    return laid, there


def read(suspect: np.ndarray, original: np.ndarray, photo: str, key: bytes) -> Reading | None:
    """`suspect` and `original` in RGB, the second at its canonical size."""
    grey = lambda p: cv2.cvtColor(p, cv2.COLOR_RGB2GRAY)
    base = grey(original)
    laid = align(grey(suspect), base)
    if laid is None:
        return None
    seen, there = laid
    h, w = base.shape
    base, seen = base.astype(np.float32), seen.astype(np.float32)
    # Whatever was done to its brightness and contrast, near and far, is not part of the mark.
    near = lambda p, s=9: cv2.GaussianBlur(p, (0, 0), s)
    a, b = base - near(base), seen - near(seen)
    gain = near(a * b, 40) / (near(a * a, 40) + 4)
    left = b - gain * a
    quiet = 1 / (near(left * left, 12) + 0.6)  # busy parts say less
    nx, ny = shape(w, h)
    full = np.zeros((ny * STEP, nx * STEP), np.float32)
    weight = full.copy()
    full[:h, :w] = left * quiet * there
    weight[:h, :w] = quiet * there
    soft = cv2.GaussianBlur(full, (0, 0), STEP * 0.36).reshape(ny, STEP, nx, STEP).mean((1, 3))
    size = np.sqrt((soft * soft).sum()) or 1.0
    site = coins(key, "site", photo, nx * ny).reshape(ny, nx).astype(np.float32) * 2 - 1
    load = coins(key, "load", photo, nx * ny).reshape(ny, nx).astype(np.float32) * 2 - 1
    mx, my = math.ceil(nx / CELL), math.ceil(ny / CELL)
    heard = np.zeros((my, mx), np.float32)
    product = soft * load
    for y in range(my):
        for x in range(mx):
            heard[y, x] = product[y * CELL:(y + 1) * CELL, x * CELL:(x + 1) * CELL].sum()
    rows = coins(key, "code", photo, BITS * mx * my).reshape(BITS, -1)
    second, best = search(heard.ravel() / size, rows)
    odds = math.log10(max(0.5 * math.erfc(best / math.sqrt(2)), 1e-300)) + math.log10(_seconds())
    return Reading(float((soft * site).sum() / size), second + EPOCH, best, min(0.0, odds), float(there.mean()))


def _seconds() -> int:
    """How many there have been, and a day for clocks that are wrong."""
    return int(time.time()) - EPOCH + 86400


def search(heard: np.ndarray, rows: np.ndarray) -> tuple[int, float]:
    """The second whose code best explains `heard`: every one so far, as one product of matrices."""
    half = BITS // 2
    number = np.arange(1 << half)
    signs = lambda part: 1 - 2 * ((((number[:, None] >> np.arange(half)) & 1) @ part) & 1).astype(np.float32)
    low, high = signs(rows[:half].astype(np.int64)), signs(rows[half:].astype(np.int64))
    # A set bit flips the load pattern, so the sign is negative there, as `signs` has it.
    best, where = -1e9, 0
    left = low * heard
    high = high[:(_seconds() >> half) + 1]
    for start in range(0, len(high), 1024):
        scores = left @ high[start:start + 1024].T
        i = int(scores.argmax())
        if scores.flat[i] > best:
            best = float(scores.flat[i])
            where = ((start + i % scores.shape[1]) << half) | (i // scores.shape[1])
    return where, best
