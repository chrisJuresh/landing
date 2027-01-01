"""How often the looks in `gate` would miss, on photographs the photos app is sure about.

    private/venv/Scripts/python.exe pipeline/measure.py [how many of each, 60]

The app's own answers already keep these out, so what gets by here is what the looks would miss with
no help from it. Nothing is written.
"""

from __future__ import annotations

import random
import sqlite3
import sys

import gate
import library

KNOWN = {
    "somebody, under 1/16 of the height": "animal IS NULL AND h < 0.06 AND score > 0.7",
    "somebody larger": "animal IS NULL AND h >= 0.06 AND score > 0.7",
    "a cockatiel": "animal = 'bird' AND score > 0.6",
    "a dog": "animal = 'dog' AND score > 0.6",
}


def main() -> None:
    count = int(sys.argv[1]) if len(sys.argv) > 1 else 60
    catalogue = sqlite3.connect(library.CATALOG, uri=True)
    random.seed(8)
    for label, where in KNOWN.items():
        rows = catalogue.execute(f"SELECT DISTINCT f.sha256, f.vault_relpath FROM face x JOIN file f USING (sha256) JOIN photo p ON p.rep_sha256 = f.sha256 WHERE {where}").fetchall()
        rows = random.sample(rows, min(count, len(rows)))
        by, missed = dict.fromkeys(gate.STAGES, 0), []
        for sha, relpath in rows:
            photo = library.Photo(sha, 0, "", relpath, "")
            for stage in gate.STAGES:
                frame = gate.read(photo.original if stage == "tiles" else photo.preview)
                if frame is None or max((s for _, s in gate.LOOK[stage](frame)), default=0) >= gate.CUT[stage]:
                    by[stage] += 1
                    break
            else:
                missed.append(sha[:16])
        print(f"{label:36} {len(missed)} of {len(rows)} got by; caught by {by}", *missed, flush=True)


if __name__ == "__main__":
    main()
