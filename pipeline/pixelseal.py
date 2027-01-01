"""The public half of the proof: Meta's Pixel Seal, an invisible mark anybody can look for.

Its 256 bits are the SHA-256 of OWNER, so whoever runs the open-source detector on a copy and
hashes that sentence sees the two agree. By chance about 128 of the 256 bits would.
"""

from __future__ import annotations

import contextlib
import functools
import hashlib
import math
import os
import sys
import threading

import numpy as np
import torch

import library

OWNER = "Photograph © Chris Juresh, chrisj.uk. All rights reserved."
BITS = np.unpackbits(np.frombuffer(hashlib.sha256(OWNER.encode()).digest(), np.uint8)).astype(np.float32)
ROOM = 1.6e9  # bytes of the graphics card to be free before it is used, which needs 0.6
ONE = threading.Lock()  # one picture at a time goes through the model
VISIBILITY = 0.16  # the model's own default is 0.2


@functools.cache
def model():
    repo = library.PRIVATE / "videoseal"
    sys.path.insert(0, str(repo))
    from videoseal.utils.cfg import setup_model_from_checkpoint

    with contextlib.chdir(repo), open(os.devnull, "w") as nowhere, contextlib.redirect_stdout(nowhere):
        net = setup_model_from_checkpoint(str(library.PRIVATE / "models/pixelseal.pth")).eval()
    net.blender.scaling_w = VISIBILITY
    return net.cuda() if torch.cuda.is_available() and torch.cuda.mem_get_info()[0] > ROOM else net


def _on(tensor: torch.Tensor) -> torch.Tensor:
    return tensor.to(next(model().parameters()).device)


def _tensor(rgb: np.ndarray) -> torch.Tensor:
    return torch.from_numpy(rgb.astype(np.float32) / 255).permute(2, 0, 1)[None]


@torch.inference_mode()
def embed(rgb: np.ndarray) -> np.ndarray:
    """RGB in 0 to 255, back as floats so that rounding is left to whoever saves it."""
    with ONE:
        out = model().embed(_on(_tensor(rgb)), _on(torch.from_numpy(BITS)[None]), is_video=False)["imgs_w"].cpu()
    return (out[0].permute(1, 2, 0).numpy() * 255).clip(0, 255)


@torch.inference_mode()
def detect(rgb: np.ndarray) -> tuple[int, float]:
    """How many of the 256 bits agree, and log10 of the odds of that many by chance."""
    bits = model().detect(_on(_tensor(rgb)), is_video=False)["preds"][0, 1:].cpu().numpy() > 0
    same = int((bits == (BITS > 0.5)).sum())
    tail = sum(math.comb(256, k) for k in range(same, 257))
    return same, math.log10(tail) - 256 * math.log10(2)
