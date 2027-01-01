"""Makes what the site needs of every photograph that came through the gate, and drops what no longer does.

`store/s/<id>` is each one marked, encoded and encrypted; `site/data/photos.json` lists them. An id is
an HMAC of the original's hash, so it says nothing about the photograph and nobody can guess one.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

import colour
import gate
import library
import trace

STORE, LIST = library.HERE / "store", library.HERE / "site/data/photos.json"
PROOF, MADE = library.PRIVATE / "commitments.txt", library.PRIVATE / "made.json"
PUBLISHED = library.HERE / "commitments.txt"  # the same as last committed, which `sync.prove` sees to
GIF = bytes.fromhex("47494638396101000100800000000000ffffff21f90401000000002c00000000010001000002024401003b")
WORKERS = 3  # threads: the models are then in memory once, where each process of its own took 5 GB


def name(sha: str, key: bytes) -> str:
    return hmac.new(trace.derive(key, "name"), sha.encode(), hashlib.sha256).hexdigest()[:32]


def commitment(sha: str, key: bytes) -> str:
    """The hash of a secret salt and the original's own hash: published now, opened only to prove a date."""
    return hashlib.sha256(trace.derive(key, "salt", sha) + bytes.fromhex(sha)).hexdigest()


def proven() -> set[str]:
    """Every commitment made so far."""
    return {line for path in (PUBLISHED, PROOF) if path.exists() for line in path.read_text().split()}


def smaller(photo_id: str) -> str:
    return f"{photo_id}-small"


def _seal(file: str, photo_id: str, picture: bytes, key: bytes) -> None:
    to, nonce = STORE / "s" / file, os.urandom(12)
    part = to.with_suffix(".part")
    part.write_bytes(nonce + AESGCM(trace.derive(key, "photo", photo_id)).encrypt(nonce, picture, None))
    part.replace(to)


def again(photo_id: str) -> None:
    """The smaller copy of one that was stored before there were any. It is made from the stored one."""
    import pictures

    key, sealed = trace.master(), (STORE / "s" / photo_id).read_bytes()
    _seal(smaller(photo_id), photo_id, pictures.smaller(AESGCM(trace.derive(key, "photo", photo_id)).decrypt(sealed[:12], sealed[12:], None)), key)


def one(photo: library.Photo) -> dict | None:
    import pictures

    key = trace.master()
    try:
        whole = pictures.original(photo)
    except Exception as error:  # a damaged file or a profile that does not fit: that one stays out and the rest go on
        print(photo.sha[:12], repr(error), flush=True)
        return None
    photo_id, avif = name(photo.sha, key), pictures.stored(whole)
    _seal(smaller(photo_id), photo_id, pictures.smaller(avif), key)
    _seal(photo_id, photo_id, avif, key)
    h, w = whole.shape[:2]
    return {"id": photo_id, "w": w, "h": h}


def held() -> set[str]:
    return set(json.loads(MADE.read_text())) if MADE.exists() else set()


def build(photos: list[library.Photo], *, make: bool = True) -> tuple[int, int]:
    """Returns how many were made and how many were dropped. `make` is whether the originals are there."""
    key = trace.master()
    (STORE / "s").mkdir(parents=True, exist_ok=True)
    (STORE / "t.gif").write_bytes(GIF)
    (STORE / "vercel.json").write_bytes((library.HERE / "pipeline/store.vercel.json").read_bytes())
    made: dict[str, dict] = json.loads(MADE.read_text()) if MADE.exists() else {}
    there = {p.name for p in (STORE / "s").iterdir()}
    todo = [p for p in photos if p.sha not in made or made[p.sha]["id"] not in there] if make else []
    began, done = time.time(), 0
    if todo:
        with ThreadPoolExecutor(min(WORKERS, len(todo))) as pool:
            for photo, info in zip(todo, pool.map(one, todo)):
                if info:
                    made[photo.sha] = info
                    done += 1
                if done % 50 == 1:
                    _write(MADE, json.dumps(made))
                    print(f"made {done} of {len(todo)}, {done / (time.time() - began):.1f}/s", flush=True)
    for photo in photos:  # the colours by themselves, so that a new idea of them needs no new pictures
        if photo.sha in made and made[photo.sha].get("scheme") != colour.VERSION and photo.preview.exists():
            rgb = gate.read(photo.preview)[:, :, ::-1]
            made[photo.sha] |= colour.scheme(rgb) | {"colour": colour.average(rgb), "scheme": colour.VERSION}
    wanted = {p.sha for p in photos}
    made = {sha: info for sha, info in made.items() if sha in wanted}
    there = {p.name for p in (STORE / "s").iterdir()}
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(again, [i["id"] for i in made.values() if i["id"] in there and smaller(i["id"]) not in there]))
    keep, dropped = {file for info in made.values() for file in (info["id"], smaller(info["id"]))}, 0
    for path in (STORE / "s").iterdir():
        if path.name not in keep:
            path.unlink()
            dropped += 1
    _write(MADE, json.dumps(made))
    moments = {moment: n for n, moment in enumerate(dict.fromkeys(p.moment for p in photos))}
    _write(LIST, json.dumps([{k: v for k, v in made[p.sha].items() if k != "scheme"} | {"moment": moments[p.moment], "score": round(p.score, 3)} for p in photos if "field" in made.get(p.sha, {})], separators=(",", ":")))
    # Never taken out of the list: that one was here is still true after it is gone.
    _write(PROOF, "\n".join(sorted(proven() | {commitment(sha, key) for sha in made})) + "\n")
    return done, dropped


def _write(to: Path, text: str) -> None:
    to.parent.mkdir(parents=True, exist_ok=True)
    part = to.with_suffix(".part")
    part.write_text(text, encoding="utf8", newline="\n")
    part.replace(to)
