"""Decides, with nobody's help, which photographs a stranger may be shown.

    python pipeline/gate.py                 # every look; stops and resumes anywhere
    python pipeline/gate.py second tiles    # only those, beside `gate.py whole`, on what it lets through

Five looks, the cheap ones first. A photograph has to come through every one of them:

1. `whole`:  YOLO11x for people and animals, over the 1536px preview.
2. `second`: a different network (Faster R-CNN) for the same, on what the first let through.
3. `things`: YOLO11x for a car near enough to read its number plate, screens, and what is in a home.
4. `sense`:  SigLIP2, asked of the whole picture and its halves whether it is of anything in ASKED:
             people and pets again, papers, screens, rooms at home, number plates.
5. `tiles`:  YOLO11x over six overlapping parts of the original, so that somebody small in the
             distance is as big to the network as a visitor could ever see them.

The cuts are far below the usual ones: a statue or a coat on a chair is turned down too, which is
the right way round. What is found is kept, so a cut can be moved without looking again.
"""

from __future__ import annotations

import functools
import hashlib
import json
import sqlite3
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np
import torch
from PIL import Image

import library

torch.set_num_threads(2)  # the graphics card does the work
ON = "cuda"  # `on` changes it
SURER = 1.25  # what the processor finds counts for this much more: near a cut it came out up to 0.22 apart from the card

CUT = {"whole": 0.12, "second": 0.12, "things": 0.3, "sense": 1.0, "tiles": 0.12}
KEEP = 0.05
YOLO_CLASSES = {0: "person", 14: "bird", 15: "cat", 16: "dog", 17: "horse", 18: "sheep", 19: "cow",
                20: "elephant", 21: "bear", 22: "zebra", 23: "giraffe", 77: "teddy bear"}
RCNN_CLASSES = {1: "person", **{i: "animal" for i in range(16, 26)}, 88: "teddy bear"}
RCNN_FILE = Path.home() / ".cache/torch/hub/checkpoints/fasterrcnn_resnet50_fpn_v2_coco-dd69338a.pth"
STAGES = ("whole", "second", "things", "sense", "tiles")
VEHICLES = {2: "car", 3: "motorcycle", 5: "bus", 7: "truck"}
PLATE = 0.07  # of the frame's width: in a vehicle smaller than this, no plate can be read
HOME = {57: "couch", 59: "bed", 61: "toilet", 62: "television", 63: "laptop", 64: "mouse", 65: "remote", 66: "keyboard",
        67: "phone", 68: "microwave", 69: "oven", 71: "sink", 72: "refrigerator", 73: "book", 78: "hair dryer", 79: "toothbrush"}

SIGLIP = "ViT-SO400M-14-SigLIP2-378"
# What the picture must not be of, in words, and for each kind how likely is too likely. The model
# answers each question by itself. Set on this library: of 200 photographs the detectors let through, 98 in 100 are
# under every cut, where half of those with somebody tiny in them, and nearly all with a pet, are over one.
ASKED = {
    "person": (0.003, ("a person", "people walking in the distance", "a crowd of people", "a person's hand", "the silhouette of a person",
                      "a selfie", "a reflection of a person in glass", "a person's legs and shoes", "a portrait of somebody")),
    "pet": (0.002, ("a pet cockatiel", "a parrot", "a bird in a cage", "a pet dog", "a puppy", "a cat", "a pet at home")),
    "paper": (0.002, ("a document", "a letter with a name and address", "an identity card or passport", "a bank card", "a ticket with a barcode",
                     "handwritten notes", "a receipt", "a page of a book", "a parcel label", "a medicine packet")),
    "screen": (0.002, ("a computer screen", "a screenshot of a phone", "a television screen", "a laptop on a desk")),
    "home": (0.01, ("a bedroom", "a living room at home", "a kitchen at home", "a bathroom", "a cluttered desk at home", "the front door of a house",
                    "a photo taken inside somebody's home")),
    "plate": (0.003, ("a car number plate", "a parked car seen up close")),
    "private": (0.002, ("a naked body", "an injury or a wound", "a hospital ward", "children at a school")),
}


_people = ("yolo11x", sorted(YOLO_CLASSES))
HOW = {stage: hashlib.sha256(repr(what).encode()).hexdigest()[:12] for stage, what in {
    "whole": (_people, 1536), "second": ("fasterrcnn v2", sorted(RCNN_CLASSES), 1440),
    "things": ("yolo11x", sorted(VEHICLES), PLATE, sorted(HOME), 1280), "sense": (SIGLIP, ASKED), "tiles": (_people, 960, 1.18)}.items()}


def on(device: str) -> None:
    """Looks with the graphics card, "cuda", or without it, "cpu": the same networks, slower and a little stricter."""
    global ON
    ON = device
    torch.set_num_threads(2 if device == "cuda" else 6)
    for network in (yolo, rcnn, siglip):
        network.cache_clear()


def _as(tensor: torch.Tensor) -> torch.Tensor:
    """There, at half precision on the graphics card, which the processor is slow at."""
    return tensor.to(ON, torch.float16 if ON == "cuda" else torch.float32)


def database() -> sqlite3.Connection:
    conn = sqlite3.connect(library.PRIVATE / "gate.sqlite3", timeout=60)
    conn.execute("PRAGMA journal_mode=WAL")
    # `how` is what the look was set to look for: when that changes, everything is looked at again.
    conn.execute("CREATE TABLE IF NOT EXISTS look (sha TEXT, stage TEXT, top REAL, found TEXT, how TEXT, PRIMARY KEY (sha, stage))")
    return conn


def passed(conn: sqlite3.Connection, stages=STAGES) -> set[str]:
    """Those every one of `stages` has looked at and found nothing in."""
    return set.intersection(*({sha for sha, in conn.execute(
        "SELECT sha FROM look WHERE stage = ? AND how = ? AND top < ?", (stage, HOW[stage], CUT[stage]))} for stage in stages))


def unseen(conn: sqlite3.Connection, photos: list[library.Photo]) -> int:
    """How many still have a look to come."""
    top = {}
    for sha, stage, found, how in conn.execute("SELECT sha, stage, top, how FROM look"):
        if how == HOW[stage]:
            top.setdefault(sha, {})[stage] = found
    count = 0
    for photo in photos:
        got = top.get(photo.sha, {})
        for stage in STAGES:
            if stage not in got:
                count += 1
            if stage not in got or got[stage] >= CUT[stage]:
                break
    return count


def read(path: Path) -> np.ndarray | None:
    try:
        return cv2.imdecode(np.fromfile(path, np.uint8), cv2.IMREAD_COLOR)  # applies the EXIF orientation
    except (OSError, cv2.error):
        return None


def tiles(frame: np.ndarray) -> list[np.ndarray]:
    h, w = frame.shape[:2]
    nx, ny = (3, 2) if w >= h else (2, 3)
    tw, th = int(w / nx * 1.18), int(h / ny * 1.18)
    return [frame[y:y + th, x:x + tw] for y in np.linspace(0, h - th, ny).astype(int)
            for x in np.linspace(0, w - tw, nx).astype(int)]


@functools.cache
def yolo():
    from ultralytics import YOLO

    model = YOLO(str(library.PRIVATE / "models/yolo11x.pt"))

    def look(frames, size, names=YOLO_CLASSES):
        out = model.predict(frames, imgsz=size, conf=KEEP, classes=list(names), half=ON == "cuda", device=ON, verbose=False, batch=2)
        return [[(names[int(c)], round(float(s), 3)) for c, s, w in zip(r.boxes.cls, r.boxes.conf, r.boxes.xywhn[:, 2])
                 if int(c) not in VEHICLES or w > PLATE] for r in out]
    return look


@functools.cache
def rcnn():
    from torchvision.models.detection import fasterrcnn_resnet50_fpn_v2

    model = fasterrcnn_resnet50_fpn_v2(box_score_thresh=KEEP)
    model.load_state_dict(torch.load(RCNN_FILE, weights_only=True))
    model.eval().to(ON)
    model.transform.min_size, model.transform.max_size = (960,), 1440

    @torch.inference_mode()
    def look(frames):
        batch = [torch.from_numpy(f[:, :, ::-1].copy()).to(ON).permute(2, 0, 1).float() / 255 for f in frames]
        with torch.autocast("cuda", enabled=ON == "cuda"):
            out = model(batch)
        return [[(RCNN_CLASSES[int(c)], round(float(s), 3)) for c, s in zip(o["labels"], o["scores"]) if int(c) in RCNN_CLASSES]
                for o in out]
    return look


def _siglip() -> tuple:
    """The picture half of SigLIP2 at half precision, and what it is asked as vectors. The whole model
    takes 9 GB to start and this takes 1, so the rest is used once, whenever ASKED changes."""
    import open_clip
    from huggingface_hub import hf_hub_download
    from safetensors.torch import load_file, save_file

    asked = [f"This is a photo of {words}." for _, every in ASKED.values() for words in every]
    small = library.PRIVATE / "models" / f"siglip2-{hashlib.sha256(repr(asked).encode()).hexdigest()[:12]}.safetensors"
    with torch.device("meta"):
        model = open_clip.create_model(SIGLIP, pretrained=None, device="meta")
    if not small.exists():
        model.load_state_dict(load_file(hf_hub_download(f"timm/{SIGLIP}", "open_clip_model.safetensors")), assign=True)
        with torch.inference_mode():
            text = model.eval().encode_text(open_clip.get_tokenizer(SIGLIP)(asked), normalize=True)
        save_file({f"visual.{k}": v.half().contiguous() for k, v in model.visual.state_dict().items()}
                  | {"text": text.clone(), "scale": model.logit_scale.detach().exp(), "bias": model.logit_bias.detach()}, str(small))
    held = load_file(str(small))
    text, scale, bias = held.pop("text"), held.pop("scale").item(), held.pop("bias").item()
    model.visual.load_state_dict({k.removeprefix("visual."): v for k, v in held.items()}, assign=True)
    return _as(model.visual.eval()), _as(text), scale, bias


@functools.cache
def siglip():
    see, text, scale, bias = _siglip()
    asked = [(kind, cut, words) for kind, (cut, every) in ASKED.items() for words in every]

    def ready(part):  # as the model was taught: squashed to a square, -1 to 1
        square = np.asarray(Image.fromarray(part[:, :, ::-1]).resize((378, 378), Image.Resampling.BICUBIC))
        return torch.from_numpy(square.astype(np.float32) / 127.5 - 1).permute(2, 0, 1)

    @torch.inference_mode()
    def look(frames):
        out = []
        for frame in frames:
            h, w = frame.shape[:2]
            halves = (frame[:, :h], frame[:, w - h:]) if w > h else (frame[:w], frame[h - w:])
            batch = _as(torch.stack([ready(part) for part in (frame, *halves)]))
            seen = torch.nn.functional.normalize(see(batch), dim=-1)
            likely = torch.sigmoid((seen @ text.T).float() * scale + bias).amax(0).tolist()
            # As a share of the cut, so that 1 is where any of them turns it down.
            out.append([(f"{kind}: {words}", round(p / cut, 4)) for p, (kind, cut, words) in zip(likely, asked) if p / cut > 0.02])
        return out
    return look


def parts(frame: np.ndarray) -> list:
    six = tiles(frame)
    return [hit for i in range(0, 6, 2) for found in yolo()(six[i:i + 2], 960) for hit in found]


# Each takes one picture and gives what it found there, as (what, how sure).
LOOK = {
    "whole": lambda frame: yolo()([frame], 1536)[0],
    "second": lambda frame: rcnn()([frame])[0],
    "things": lambda frame: yolo()([frame], 1280, VEHICLES | HOME)[0],
    "sense": lambda frame: siglip()([frame])[0],
    "tiles": parts,
}


def run(stage: str, photos: list[library.Photo], conn: sqlite3.Connection) -> None:
    load = lambda p: read(p.original if stage == "tiles" else p.preview)
    done = {sha for sha, in conn.execute("SELECT sha FROM look WHERE stage = ? AND how = ?", (stage, HOW[stage]))}
    todo = [p for p in photos if p.sha not in done]
    if not todo:
        return
    began = time.time()
    with ThreadPoolExecutor(2) as pool:
        queue = [pool.submit(load, p) for p in todo[:4]]
        for n, photo in enumerate(todo, 1):
            frame = queue.pop(0).result()
            queue += [pool.submit(load, p) for p in todo[n + 3:n + 4]]
            if frame is not None:
                found = LOOK[stage](frame)
            elif stage == "tiles" and photo.original.exists():
                found = [("unreadable", 9.0)]  # turned down, and not asked for again every time
            else:
                continue
            conn.execute("INSERT OR REPLACE INTO look VALUES (?, ?, ?, ?, ?)",
                         (photo.sha, stage, max((s for _, s in found), default=0) * (1 if ON == "cuda" else SURER), json.dumps(found), HOW[stage]))
            if n % 20 == 0:
                conn.commit()
            if n % 200 == 0:
                print(stage, n, "of", len(todo), f"{n / (time.time() - began):.1f}/s", flush=True)
    conn.commit()


def main() -> None:
    stages = sys.argv[1:] or list(STAGES)
    conn, photos = database(), library.photos()
    print(len(photos), "to look at", flush=True)
    while True:
        first = conn.execute("SELECT count(*) FROM look WHERE stage = 'whole'").fetchone()[0]
        for stage in stages:
            n = STAGES.index(stage)
            before = passed(conn, STAGES[:n]) if n else None
            run(stage, [p for p in photos if before is None or p.sha in before], conn)
            print(stage, "leaves", len(passed(conn, STAGES[:n + 1])), flush=True)
        if "whole" in stages or first >= len(photos):
            return
        time.sleep(5)


if __name__ == "__main__":
    main()
