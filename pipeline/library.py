"""Reads the photos app's catalogue (never writes to it) and says which photographs may be considered.

Everything the app's gallery holds is eligible unless a check turns it down. The checks here are
the ones the app has already answered; `gate` runs the rest.
"""

from __future__ import annotations

import collections
import sqlite3
import sys
from pathlib import Path
from typing import NamedTuple

HERE = Path(__file__).resolve().parent.parent
PRIVATE = HERE / "private"
APP = Path("C:/Users/Chris/Documents/photos")
CATALOG = "file:E:/photolib/catalog.sqlite3?mode=ro"
STATE = "file:E:/photolib/state.sqlite3?mode=ro"
VAULT = Path("G:/vault")
SUBSTRATE = Path("E:/photolib/substrate")

CAMERAS = ("Panasonic DMC-GX80", "samsung SM-A528B", "SONY NEX-5N", "samsung SM-G950F")  # the owner's own
MIX = "quality:60"  # the app's sliders: "Your Instagram" at its default 100, with "Professional eye" at 60
LEAST_EDGE = 2560
CELL = (0.002, 0.003)  # degrees, about 200 m
HOMES = 4  # the places with the most geotagged photographs: home and the like, never shown

HOSTED = Path("E:/photolib/hosted")
NEVER = PRIVATE / "never.txt"  # one hash a line: photographs the owner wants off this site alone

sys.dont_write_bytecode = True
sys.path.insert(0, str(APP))


class Photo(NamedTuple):
    sha: str
    score: float
    ext: str
    relpath: str
    moment: str

    @property
    def original(self) -> Path:
        return VAULT / self.relpath

    @property
    def preview(self) -> Path:
        return SUBSTRATE / self.sha[:2] / f"{self.sha}.webp"


def photos() -> list[Photo]:
    """Every photograph the app's own answers let through, best first."""
    from photolib import fullsize, hidden, mix, sealed

    conn = sqlite3.connect(CATALOG, uri=True)
    conn.execute("ATTACH DATABASE ? AS state", (STATE,))
    rows = conn.execute(
        f"""SELECT f.sha256, {mix.score(mix.parse([MIX]))} AS s, f.ext, f.vault_relpath,
                   coalesce(k.stack, f.sha256), f.gps_lat, f.gps_lon
            FROM photo p JOIN file f ON f.sha256 = p.rep_sha256
            JOIN people pe ON pe.sha256 = f.sha256 JOIN edit e ON e.sha256 = f.sha256
            JOIN face_seen USING (sha256) JOIN pet_seen USING (sha256)
            LEFT JOIN stack k ON k.sha256 = f.sha256 AND k.level = 'day'
            WHERE length(pe.found) = 0 AND coalesce(pe.who, '') = '' AND e.made < 2
              AND NOT EXISTS (SELECT 1 FROM face x WHERE x.sha256 = f.sha256)
              AND f.camera IN ({','.join('?' * len(CAMERAS))}) AND max(f.width, f.height) >= ?
            ORDER BY s DESC""", (*CAMERAS, LEAST_EDGE)).fetchall()
    cells = collections.Counter(
        _cell(*r) for r in conn.execute(
            "SELECT gps_lat, gps_lon FROM file JOIN photo ON rep_sha256 = sha256 WHERE coalesce(gps_lat, 0) != 0"))
    homes = [cell for cell, _ in cells.most_common(HOMES)]
    seen = set(hidden.allowed(conn, [r[0] for r in rows])) - never()
    key = (HOSTED / "key").read_bytes()
    published = lambda sha: (HOSTED / sealed.picture_name(key, sha[:fullsize.SHORT], 1536)).exists()
    return [Photo(*r[:5]) for r in rows if r[1] is not None and r[0] in seen and not _near(r[5], r[6], homes) and published(r[0])]


def never() -> set[str]:
    return set(NEVER.read_text().split()) if NEVER.exists() else set()


def _cell(lat: float, lon: float) -> tuple[int, int]:
    return round(lat / CELL[0]), round(lon / CELL[1])


def _near(lat, lon, homes) -> bool:
    if not lat:
        return False
    a, o = _cell(lat, lon)
    return any(abs(a - x) <= 1 and abs(o - y) <= 1 for x, y in homes)
