"""The page's colours for a photograph: a field of the colour opposite its own, and what is written on it.

Worked out in OKLCH, where "opposite" is half a turn of the hue and equal steps look equal.
"""

from __future__ import annotations

import cv2
import numpy as np

TO_LMS = np.array([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]])
TO_LAB = np.array([[0.2104542553, 0.7936177850, -0.0040720468], [1.9779984951, -2.4285922050, 0.4505937099], [0.0259040371, 0.7827717662, -0.8086757660]])
VERSION = 6
NEAR = 45  # degrees either side of the exact opposite in which a colour the photograph has is taken instead


def oklab(rgb: np.ndarray) -> np.ndarray:
    v = rgb.astype(np.float64) / 255
    v = np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
    return np.cbrt(v @ TO_LMS.T) @ TO_LAB.T


def css(light: float, chroma: float, hue: float) -> str:
    """The nearest sRGB colour, with less chroma where the screen has no such colour."""
    while True:
        a, b = chroma * np.cos(np.radians(hue)), chroma * np.sin(np.radians(hue))
        v = np.linalg.solve(TO_LMS, np.linalg.solve(TO_LAB, [light, a, b]) ** 3)
        if chroma <= 0 or (v.min() > -1e-4 and v.max() < 1.0001):
            break
        chroma -= 0.004
    v = v.clip(0, 1)
    v = np.where(v <= 0.0031308, 12.92 * v, 1.055 * v ** (1 / 2.4) - 0.055)
    return "#" + "".join(f"{round(float(x) * 255):02x}" for x in v)


def average(rgb: np.ndarray) -> str:
    return "#" + "".join(f"{round(float(v)):02x}" for v in rgb.reshape(-1, 3).mean(0))


def scheme(rgb: np.ndarray) -> dict[str, str]:
    small = cv2.resize(rgb, (96, 96), interpolation=cv2.INTER_AREA)
    lab = oklab(small.reshape(-1, 3))
    light, chroma = lab[:, 0], np.hypot(lab[:, 1], lab[:, 2])
    hue = np.degrees(np.arctan2(lab[:, 2], lab[:, 1])) % 360
    counts = np.histogram(hue, 72, (0, 360), weights=np.minimum(chroma, 0.12) * (chroma > 0.012))[0]
    kernel = np.exp(-0.5 * (np.arange(-6, 7) / 2.2) ** 2)
    counts = np.convolve(np.tile(counts, 3), kernel, "same")[72:144]
    own = counts.argmax() * 5 + 2.5
    other = (own + 180) % 360
    away = np.abs((np.arange(72) * 5 + 2.5 - other + 180) % 360 - 180)
    there = np.where(away <= NEAR, counts, 0)
    if there.max() > 0.03 * counts.max() and counts.max() > 0:
        other = there.argmax() * 5 + 2.5
    vivid = float(np.quantile(chroma, 0.85))
    much = float(np.clip(vivid / 0.075, 0.4, 1))  # a grey photograph gets a field that is nearly grey
    # Orange and yellow are brown when they are dark, so a warm field is a light one whatever is on it.
    if light.mean() > 0.66 or 35 < other < 118:
        return {"field": css(0.83, 0.078 * much, other), "ink": css(0.24, 0.05 * much, other), "accent": css(0.43, 0.13 * much + 0.03, own)}
    return {"field": css(0.34, 0.078 * much, other), "ink": css(0.94, 0.03 * much, other), "accent": css(0.83, 0.11 * much + 0.03, own)}
