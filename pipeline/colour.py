"""The page's colours for a photograph: a field of a colour that is in it, and what is written on it.

Which colour, and how light, was settled by looking at every kind beside many photographs. Worked out in
OKLCH, where equal steps look equal.
"""

from __future__ import annotations

import cv2
import numpy as np

TO_LMS = np.array([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]])
TO_LAB = np.array([[0.2104542553, 0.7936177850, -0.0040720468], [1.9779984951, -2.4285922050, 0.4505937099], [0.0259040371, 0.7827717662, -0.8086757660]])
VERSION = 7
# By the photograph's mean lightness, the field is nearly black up to DARK, never pale up to DIM, and always pale from BRIGHT.
DARK, DIM, BRIGHT = 0.4, 0.47, 0.62
MUDDY = 35, 132  # hues, from orange to olive, which are brown or khaki when they are dark
STONE = 50, 98  # and those of stone and sand, whose pale field suits the sky above it
MIDS = np.arange(72) * 5 + 2.5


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
    plain = (chroma > 0.04) & (light > 0.25)  # where a colour can be told by eye
    own = MIDS[counts.argmax()]
    apart = np.abs((MIDS - own + 180) % 360 - 180)

    def second(share: float, among: np.ndarray) -> float | None:
        """The strongest other colour that covers this much of the photograph."""
        for at in np.argsort(-counts * (among & (apart >= 50))):
            if not among[at] or apart[at] < 50 or counts[at] <= 0:
                return None
            if (plain & (np.abs((hue - MIDS[at] + 180) % 360 - 180) <= 25)).mean() >= share:
                return MIDS[at]
        return None

    muddy = (MIDS > MUDDY[0]) & (MIDS < MUDDY[1])
    much = float(np.clip(np.quantile(chroma, 0.85) / 0.075, 0.4, 1))  # a grey photograph gets a field that is nearly grey
    mean, field, pale = light.mean(), own, False
    if mean > BRIGHT:
        pale = True
    elif MUDDY[0] < own < MUDDY[1]:
        other = second(0.03, ~muddy)
        field, pale = (own, mean > DIM) if other is None else (other, False)
    if mean > 0.5 and not MUDDY[0] < own < MUDDY[1]:
        stone = second(0.08, (MIDS > STONE[0]) & (MIDS < STONE[1]))
        field, pale = (field, pale) if stone is None else (stone, True)
    link = own if field != own else (own + 180) % 360
    if pale:
        return {"field": css(0.87, 0.05 * much, field), "ink": css(0.24, 0.05 * much, field), "accent": css(0.43, 0.13 * much + 0.03, link)}
    if MUDDY[0] < field < MUDDY[1]:
        deep, strong = 0.22, 0.032
    else:
        deep, strong = (0.34, 0.075) if mean > DARK else (0.25, 0.052)
    return {"field": css(deep, strong * much, field), "ink": css(0.94, 0.03 * much, field), "accent": css(0.83, 0.11 * much + 0.03, link)}
