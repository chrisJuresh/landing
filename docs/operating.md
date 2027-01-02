# Operating it

What each part is for, how it is published, and how to set it up. The [README](../README.md) says what the project is,
and [marks.md](marks.md) has the detail of the marks.

## The parts

| | |
|---|---|
| `pipeline/` | Runs on the owner's computer, where the photographs are. Reads the photos app's catalogue, never writes to it. |
| `site/` | The page and its one function, on Vercel. |
| `store/` | Two encrypted files for each photograph, one of them smaller, on a second Vercel project. Not in git. |
| `private/` | What can't be public, the models, and what the checks found. Not in git. |
| `site/sites.json` | The websites listed. A demo is shown under its site. |
| `site/previews/` | The pictures of the websites. Not in git. See below. |
| `site/vercel.json` | What is served where. This project has chrisj.uk, and passes every address that is not its own on to the [portfolio](https://github.com/chrisJuresh/portfolio), which is how chrisj.uk/portfolio is still there. |
| `commitments.txt` | A salted hash of every original, published to prove a date. |

`pipeline/sync.py` does all of it, each time the photos app publishes its gallery: a photograph added to the hosted
gallery turns up here by itself, and one taken out goes. It publishes this folder as it is, so it waits while anything
in `site/` or `pipeline/` is not committed.

## The previews

Each website is taken in the four shapes photographs come in, large enough for a 4K screen and in a smaller copy for the
others. GitHub does it every hour and, when one looks different, publishes them at chrisjuresh.github.io/landing, where
the page finds them (`.github/workflows/previews.yml`).

In `site/`, `npm run previews` takes them here, and `npm run previews cs2` takes one. `SHOWN` in
`site/tools/previews.mjs` says what stands for a website whose first page is not it: the photos app's is the picture the
portfolio is showing, which the portfolio's own workflow films.

## Which photographs

`pipeline/library.py` starts from the photos app's gallery, less what the app already knows has a person or an animal in
it, was taken near home, is hidden, or is not the owner's own, and less whatever does not score above 70% of the whole
library (`BETTER`). Then `pipeline/gate.py` looks five times, with three different networks, at thresholds far below the
usual:

1. YOLO11x for people and animals over the whole picture.
2. Faster R-CNN for the same.
3. YOLO11x for cars near enough to read a plate, screens, and what is found in homes.
4. SigLIP2, asked in words about people, pets, papers, screens, rooms at home, plates and worse.
5. YOLO11x over six parts of the full-size original, for somebody small in the distance.

One hit anywhere and it is out. No language model is asked and nobody approves anything. `pipeline/measure.py` says how
many photographs known to have people or pets would get by.

`site/lib/choose.mjs` then picks a moment, in proportion to *e* to the power of its best score, and one photograph from
it. The score is the app's "Your Instagram" with "Professional eye" at 60.

## How one is delivered

The server starts from one of two copies stored encrypted, whole or 1600 pixels long, whichever is enough: the smaller is
read in a sixth of the time, and phones get theirs from it. Sending the page starts on its photograph (`expect` in
`site/lib/stored.mjs`), and everything is answered by one function (`site/api/index.js`), so that what was started on is
there when the browser asks.

Small copies can also be seen in the previews of the portfolio and the photos app, which are ordinary image files.

## The photos app's sign-in page

photo.chrisj.uk and gallery.chrisj.uk, and no other site, may have a photograph for their sign-in page. It says how large
its window is (`fill`), and `/api/photo` answers with one that fills it and, in `x-load`, with what is needed to put it
together and to ask for a larger copy. It is one request, sent as text, as a browser asks for leave before it sends
anything else to another site. `/api/views` gives up to six of one shape, each then asked for by its view.
`ui/src/login/photos.js` in the photos project puts them together as the page here does, so a change to either answer, to
`x-load`, to `x-size`, to `site/lib/shuffle.mjs` or to how a picture is sealed has to be made there too, or that page
shows none.

## Setting it up

```
python -m venv --system-site-packages private/venv      # torch, torchvision, ultralytics, opencv and pillow outside it
private/venv/Scripts/python.exe -m pip install -r pipeline/requirements.txt
cd site && npm install && npm test && npm run dev       # http://localhost:8940, with the real photographs
private/venv/Scripts/python.exe pipeline/sync.py        # everything, published at the end
```

`private/` needs a key (32 random bytes in base64: `site/lib/keys.mjs` and `pipeline/trace.py` read it), a clone of
[videoseal](https://github.com/facebookresearch/videoseal), and in `models/` its `pixelseal.pth` and `yolo11x.pt`.
**Losing the key loses the means to prove a copy**: keep another somewhere safe.
