# landing

A personal project. `README.md` says what it is, `docs/operating.md` how it fits together and `docs/marks.md` what the
marks survive; read them first.

## Rules

1. No photograph, key, or picture made from a photograph in git, a PR, an artifact or a log. `private/`, `store/` and
   `site/data/` are ignored, and stay so. The exceptions are the owner's choice: the previews of the websites, which
   GitHub publishes, and the README's picture of the front page (`docs/images/front.webp`). A photograph seen in either
   has to carry the marks already, from the website it is on.
2. The photos app (`C:\Users\Chris\Documents\photos`) and its databases are read, never written. Its `CLAUDE.md` holds
   for whatever is done with its photographs, except its hard rule 8: the owner decided that what comes through the
   checks here may be seen without a password.
3. Every photograph in the gallery that scores above 70% of the library is eligible (the owner's choice: `BETTER` in
   `pipeline/library.py`), and only automatic checks turn one down. No agent or person picks or
   approves them. Looking at a sample, to measure the checks, is fine.
4. A check may be made stricter freely. Before making one looser, run `pipeline/measure.py` and look at a sample.
5. `site/lib/mark.mjs` and `pipeline/trace.py` have to agree bit for bit, and copies already taken were made with
   the patterns as they are. A change to the lattice, the code, or how a key is derived makes those unreadable:
   keep the old reading beside the new one.
6. Never replace `private/key`. It opens every stored photograph and proves every copy.
7. Nothing may cost money. Vercel's 10 GB of deployments is shared with the owner's other projects, so `sync.py`
   removes the deployments it supersedes.

## Checking a change

- `cd site && npm test` for the site.
- `pipeline/attack.py` for the marks: every proof should outlive every attack `docs/marks.md` says it does.
- `pipeline/measure.py` for the checks: what share of photographs known to have people or pets would get by.
- Look at the page itself, on real photographs, wide and at a phone's size.

## Working in a worktree

Every change gets its own worktree: see the `worktree-per-change` skill. A new one has no `private/`, `store/` or
`site/data/`, so, with `<main>` for the main checkout:

- In `site/`: `npm ci`, and copy `<main>/site/data/*.json` into `site/data/` (`<main>/site/previews/` too, if there).
- To see the page, on a port of its own, without copying the key or the photographs:
  `LANDING_KEY="$(cat <main>/private/key)" STORE=https://landing-store.vercel.app PORT=89xx node dev.mjs`
- Never link (junction or symlink) `private/` or `store/` into a worktree: removing the worktree could take the key with it.
- `pipeline/` runs in the main checkout only. `sync.py` publishes whatever is there, so publish after landing.
