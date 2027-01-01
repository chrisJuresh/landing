"""Keeps the site showing what the photos app shows, with nobody's help. `photolib.publish` there ends by running it.

    private/venv/Scripts/python.exe pipeline/sync.py            # do what there is to do
    private/venv/Scripts/python.exe pipeline/sync.py --local    # the same, without publishing it

A photograph appears here once it is in the gallery, has been published to the hosted site, and has
come through every look in `gate`. One taken out of the gallery is taken off here. A time with
nothing new costs a few seconds. The disk with the originals is never woken for this: what needs it
waits for a time when it is awake, as it is whenever photographs are added.
"""

from __future__ import annotations

import datetime
import hashlib
import json
import msvcrt
import re
import shutil
import subprocess
import sys
from pathlib import Path

import library

SAID = library.PRIVATE / "sync.json"
QUIET = 0x08000000  # no console window
ROOM = 2.2e9  # bytes of the graphics card that have to be free
HALF, TIMES = 0.5, 3


def say(*words) -> None:
    print(datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"), *words, flush=True)


def vercel(*words: str, cwd=library.HERE) -> str:
    node = shutil.which("node")
    npx = Path(node).parent / "node_modules/npm/bin/npx-cli.js"  # npx itself is a .cmd, and Windows cuts what those are given at &
    done = subprocess.run([node, npx, "--yes", "vercel@latest", *words], cwd=cwd, capture_output=True, text=True,
                          encoding="utf8", errors="replace", creationflags=QUIET, timeout=3000)
    if done.returncode:
        raise SystemExit(f"vercel {' '.join(words)}: {(done.stdout + done.stderr)[-1500:]}")
    return done.stdout + done.stderr


def deploy(folder: str) -> None:
    """Puts `folder` live and removes the deployments it replaces: every project shares 10 GB of them."""
    cwd = library.HERE / folder
    said = vercel("deploy", "--prod", "--yes", cwd=cwd)
    ours = set(re.findall(r"https://([\w-]+\.vercel\.app)", said))
    project = json.loads((cwd / ".vercel/project.json").read_text())["projectId"]
    said = vercel("api", f"/v6/deployments?limit=100&projectId={project}", "--raw", cwd=cwd)
    every = json.loads(said[said.index("{"):said.rindex("}") + 1])["deployments"]
    every = [d for d in every if d["projectId"] == project]  # whatever was listed, another project's are never touched
    live = [d for d in every if d["url"] in ours and d["state"] == "READY" and d.get("readySubstate") == "PROMOTED"]
    if len(live) != 1:
        raise SystemExit(f"{folder} was deployed but is not what visitors get, so nothing was removed: {sorted(ours)}")
    old = [d["uid"] for d in every if d["created"] < live[0]["created"] and d["state"] in ("READY", "ERROR", "CANCELED")]
    for uid in old:
        assert re.fullmatch(r"dpl_\w+", uid)
        vercel("remove", uid, "--confirm-name", uid, cwd=cwd)
    say(folder, "is live;", len(old), "superseded removed")


def digest(*paths) -> str:
    return hashlib.sha256(b"".join(p.read_bytes() for p in paths)).hexdigest()


def code() -> list:
    """What the site and the pipeline are made of, less the photographs."""
    here = library.HERE
    skip = {"node_modules", ".vercel", "data", "test", "tools", "previews"}
    return sorted(p for folder in ("site", "pipeline") for p in (here / folder).rglob("*")
                  if p.is_file() and p.suffix != ".pyc" and not p.name.startswith(".env") and not skip & set(p.relative_to(here).parts))


def unfinished() -> str:
    """What is in this folder and not in a commit. It is published as it stands, and somebody may be half way through."""
    return subprocess.run(["git", "status", "--porcelain", "--", "site", "pipeline"], cwd=library.HERE, capture_output=True,
                          text=True, check=True, creationflags=QUIET).stdout.strip()


def look(photos: list[library.Photo], awake: bool) -> None:
    """Every look there is still to take, as far as the disk allows."""
    import torch

    import gate

    conn = gate.database()
    if not gate.unseen(conn, photos):
        return

    def every() -> None:
        for n, stage in enumerate(gate.STAGES):
            if stage == "tiles" and not awake:
                return
            so_far = gate.passed(conn, gate.STAGES[:n]) if n else None
            gate.run(stage, [p for p in photos if so_far is None or p.sha in so_far], conn)

    if torch.cuda.is_available() and torch.cuda.mem_get_info()[0] > ROOM:
        try:
            return every()
        except torch.OutOfMemoryError:
            conn.commit()
    say("the graphics card is busy, so the processor looks at what is new, which takes longer")
    gate.on("cpu")
    every()


def prove() -> None:
    """Commits to the originals that are new here, in the repository, which is what dates them."""
    import build

    def run(*words, cwd=None) -> str:
        done = subprocess.run(words, cwd=cwd or library.HERE, capture_output=True, text=True, encoding="utf8", errors="replace", creationflags=QUIET, timeout=300)
        if done.returncode:
            raise RuntimeError(f"{' '.join(map(str, words[:4]))}: {(done.stdout + done.stderr).strip()[-600:]}")
        return done.stdout

    run("git", "fetch", "-q", "origin", "main")
    new = build.proven() - set(run("git", "show", "origin/main:commitments.txt").split())
    if not new:
        return
    branch = f"commitments-{datetime.datetime.now():%Y%m%d-%H%M%S}"
    tree = library.HERE / ".claude/worktrees" / branch
    run("git", "worktree", "add", "-q", tree, "-b", branch, "origin/main")
    try:
        build._write(tree / "commitments.txt", "\n".join(sorted(build.proven())) + "\n")
        run("git", "add", "commitments.txt", cwd=tree)
        run("git", "commit", "-qm", f"Commit to {len(new)} more originals", cwd=tree)
        run(sys.executable, tree / ".claude/scripts/land.py", cwd=tree)
        say("committed to", len(new), "more originals")
    finally:
        run("git", "worktree", "remove", "--force", tree)  # made above, and holds nothing that is not in `private`
        run("git", "branch", "-D", branch)


def main() -> bool | None:
    """False if another is at it."""
    held = open(library.PRIVATE / "sync.lock", "w")
    try:
        msvcrt.locking(held.fileno(), msvcrt.LK_NBLCK, 1)
    except OSError:
        say("another sync is running")
        return False
    if "--local" not in sys.argv and (left := unfinished()):
        return say("not committed, so nothing is published until it is:", ", ".join(line[3:] for line in left.splitlines()))
    before = json.loads(SAID.read_text()) if SAID.exists() else {}
    photos = library.photos()
    asked = hashlib.sha256("".join(sorted(p.sha for p in photos)).encode()).hexdigest() + digest(*code())
    if before.get("asked") == asked and not before.get("owed"):
        return say("nothing new")

    import build
    import gate

    awake = library.VAULT.is_dir()
    look(photos, awake)  # whatever comes of it, what has left the gallery still leaves the site below
    conn = gate.database()
    through, unseen = gate.passed(conn), gate.unseen(conn, photos)
    shown, low = [p for p in photos if p.sha in through], 0
    if len(shown) < HALF * before.get("shown", 0):
        # A check that was changed and has yet to look again, or a catalogue half rebuilt: what was shown stays, less
        # what the app has taken out. If nothing is left to look at and it is still so after a few times, it is true.
        low = 0 if unseen else before.get("low", 0) + 1
        if low < TIMES:
            say("only", len(shown), "came through where there were", before["shown"], "so those stay for now")
            shown = [p for p in photos if p.sha in build.held()]
    made, dropped = build.build(shown, make=awake)
    there = build.held()
    owed = unseen + sum(p.sha not in there for p in shown) + low * (low < TIMES)
    say(len(photos), "in the gallery,", len(shown), "shown;", made, "made,", dropped, "dropped,", owed, "still to do")

    names = hashlib.sha256("".join(sorted(p.name for p in (build.STORE / "s").iterdir())).encode()).hexdigest()
    now = {"store": names + digest(library.HERE / "pipeline/store.vercel.json"), "site": digest(build.LIST, *code())}
    if "--local" in sys.argv:
        return
    if made or now["store"] != before.get("store"):
        deploy("store")
    if now["site"] != before.get("site"):
        deploy("site")
    count = before.get("shown", 0) if low and low < TIMES else len(shown)
    SAID.write_text(json.dumps({"asked": asked, "shown": count, "low": low, "owed": owed, **now}))


if __name__ == "__main__":
    if main() is not False and "--local" not in sys.argv:
        try:
            prove()  # after every time, so that what one could not do the next one does
        except (OSError, RuntimeError, subprocess.TimeoutExpired) as e:
            say("the new commitments are not in the repository yet:", e)
