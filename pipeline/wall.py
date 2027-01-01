"""Films the photo wall that the portfolio shows again when a push to the photos app's `main` has changed how it looks.

The portfolio films it (design/censor/recapture.mjs there): the interface that is on the photos app's `main`, and only the
photographs its wall.json names, so that what nobody looks at first can show no new one. A film that looks as the last one
did is thrown away. One that does not goes onto the portfolio's `main`, past the checks that run on every commit there, and
is waited for, so that this site's preview of it is taken from the same pictures.
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path

import library

PORTFOLIO = Path(os.environ.get("PORTFOLIO_REPO", Path.home() / "Desktop/portfolio"))
PHOTOS = Path(os.environ.get("PHOTOS_REPO", Path.home() / "Documents/photos"))
LOOKED = library.PRIVATE / "wall.txt"  # the interface that was last looked at
CLIP, VIDEO, FILM = "src/sections/projects-panel/clip.ts", "portfolio/video", "design/censor/recapture.mjs"
LIVE, UP = "https://chrisj.uk/portfolio", 600  # seconds to wait for it there
QUIET = 0x08000000


def run(*words, cwd, timeout=120) -> str:
    words = [shutil.which(words[0]) or words[0], *map(str, words[1:])]
    done = subprocess.run(words, cwd=cwd, capture_output=True, text=True, encoding="utf8", errors="replace",
                          creationflags=QUIET, timeout=timeout)
    if done.returncode:
        raise RuntimeError(f"{Path(words[0]).stem} {' '.join(words[1:4])}: {(done.stdout + done.stderr).strip()[-600:]}")
    return done.stdout.strip()


def looks_new(stills: Path, tree: Path) -> bool:
    ask = "import { readFileSync as r } from 'node:fs'; import { differ } from './lib/previews.mjs'; " \
          "console.log(await differ(r(process.argv[1]), r(process.argv[2])))"
    return any(float(run("node", "--input-type=module", "-e", ask, one, tree / VIDEO / one.name, cwd=library.HERE / "site")) > 0
               for one in stills.glob("*-4k.webp"))


def wait_for(stamp: str) -> bool:
    until = time.time() + UP
    while time.time() < until:
        try:
            if stamp in urllib.request.urlopen(LIVE, timeout=20).read().decode("utf8", "replace"):
                return True
        except OSError:
            pass
        time.sleep(15)
    return False


def refresh(say) -> None:
    run("git", "fetch", "-q", "origin", "main", cwd=PHOTOS)
    interface = run("git", "rev-parse", "origin/main:photolib/static", cwd=PHOTOS)
    if LOOKED.exists() and LOOKED.read_text() == interface:
        return
    run("git", "fetch", "-q", "origin", "main", cwd=PORTFOLIO)
    if not run("git", "ls-tree", "origin/main", "design/censor/wall.json", cwd=PORTFOLIO):
        return say("the portfolio no longer films the photo wall from design/censor/wall.json, so it was not filmed again")
    tree = PORTFOLIO / ".claude/worktrees/wall-again"  # in there for the packages it has installed
    if tree.exists():
        run("git", "worktree", "remove", "--force", tree, cwd=PORTFOLIO)  # this script's own, from a run that was cut short
    run("git", "worktree", "add", "-q", "--detach", tree, "origin/main", cwd=PORTFOLIO)
    try:
        with tempfile.TemporaryDirectory(prefix="wall-") as shots:
            run("node", FILM, shots, "--stills", cwd=tree)
            if looks_new(Path(shots), tree):
                run("node", FILM, shots, cwd=tree, timeout=900)
                stamp = re.search(r"VERSION = '\?v=(\w+)'", (tree / CLIP).read_text("utf8"))[1]
                run("pnpm", "install", "--frozen-lockfile", "--prefer-offline", cwd=tree, timeout=600)
                run("git", "add", VIDEO, CLIP, cwd=tree)
                run("git", "commit", "-qm", "Film the photo wall again, as the photos app looks now", cwd=tree, timeout=1200)
                run("git", "push", "-q", "origin", "HEAD:main", cwd=tree)
                say("the portfolio has a new film of the photo wall:", stamp, "" if wait_for(stamp) else "(not live yet)")
    finally:
        run("git", "worktree", "remove", "--force", tree, cwd=PORTFOLIO)
    LOOKED.write_text(interface)
