# landing

One page: every chrisj.uk website as text, beside a photograph that is different each time, on a
field of whichever colour in the photograph suits it best.

Any photograph in the [photos](https://github.com/chrisJuresh/photos) gallery can come up. Nobody
picks them: that app's own scores say how often each does, and automatic checks keep out people,
pets and anything private.

## How it fits together

| | |
|---|---|
| `pipeline/` | Runs on the owner's computer, where the photographs are. Reads the photos app's catalogue, never writes to it. |
| `site/` | The page and its two functions, on Vercel. |
| `store/` | One encrypted file for each photograph, on a second Vercel project. Not in git. |
| `private/` | The key, the models, what the checks found. Not in git, and not anywhere else. |
| `site/sites.json` | The websites listed. A demo is shown under its site. |
| `site/previews/` | A picture of each website in the four shapes photographs come in, large enough for a 4K screen and in a smaller copy for the others, to take the photograph's place while its name is pointed at. Not in git. GitHub takes them every hour and, when one looks different, publishes them at chrisjuresh.github.io/landing, where the page finds them (`.github/workflows/previews.yml`). `npm run previews` in `site/` takes them here, and `npm run previews cs2` takes one. `SHOWN` in `site/tools/previews.mjs` says what stands for a website whose first page is not it: the photos app's is the picture the portfolio is showing, which the portfolio's own workflow films. |
| `site/vercel.json` | What is served where. This project has chrisj.uk, and passes every address that is not its own on to the [portfolio](https://github.com/chrisJuresh/portfolio), which is how chrisj.uk/portfolio is still there. |
| `commitments.txt` | A salted hash of every original, published to prove a date. |

`pipeline/sync.py` does all of it, each time the photos app publishes its gallery: a photograph added to
the hosted gallery turns up here by itself, and one taken out goes. It publishes this folder as it
is, so it waits while anything in `site/` or `pipeline/` is not committed.

## Which photographs

`pipeline/library.py` starts from the photos app's gallery, less what the app already knows has a
person or an animal in it, was taken near home, is hidden, or is not the owner's own, and less
whatever does not score above 70% of the whole library (`BETTER`). Then `pipeline/gate.py` looks
five times, with three different networks, at thresholds far below the usual:

1. YOLO11x for people and animals over the whole picture.
2. Faster R-CNN for the same.
3. YOLO11x for cars near enough to read a plate, screens, and what is found in homes.
4. SigLIP2, asked in words about people, pets, papers, screens, rooms at home, plates and worse.
5. YOLO11x over six parts of the full-size original, for somebody small in the distance.

One hit anywhere and it is out. No language model is asked and nobody approves anything.

`site/lib/choose.mjs` then picks a moment, in proportion to *e* to the power of its best score, and
one photograph from it. The score is the app's "Your Instagram" with "Professional eye" at 60.

## If somebody takes one

A picture on a screen can always be photographed, so nothing here claims to stop a copy. It makes
one a nuisance to take, and makes it say where it came from.

**A nuisance to take.** There is no image file of one at any address, but for the small ones to be seen in the previews of the portfolio and the photos app. The server makes each copy for one
page load, at the size of that screen and no larger, cuts it into 64-pixel tiles, shuffles, mirrors
and inverts them, and encrypts the result. It starts from one of two copies stored encrypted, whole or 1600 pixels long,
whichever is enough: the smaller is read in a sixth of the time, and phones get theirs from it. Sending
the page starts on its photograph (`expect` in `site/lib/stored.mjs`), and everything is answered by one function
(`site/api/index.js`), so that what was started on is there when the browser asks. The page puts it together on a canvas in a closed shadow
root. A pixel from another origin is drawn on it first, so the browser itself refuses to let scripts
read it back. Right-click, drag, save and print do nothing, and the screenshot shortcuts a browser can
see hide the photograph.

**Easy to recognise.** Three marks, none of them visible:

- *Pixel Seal*, Meta's open watermark. Its 256 bits are the SHA-256 of
  `Photograph © Chris Juresh, chrisj.uk. All rights reserved.`, so anybody can check.
- *The site pattern*: lighter and darker specks which only the key can predict, the same in every copy.
- *The load pattern*: the same idea, with signs that encode the second the page was loaded. No visitor
  is recorded: it says when a copy was made, not who made it.

```
private/venv/Scripts/python.exe pipeline/check.py found.jpg
```

**Hard to clean.** `pipeline/attack.py` does its worst and prints what is left. On two photographs
delivered at 1500 pixels, the second of them half pure black or white, where there is nothing to hide a mark in:

| | Pixel Seal, of 256 bits | site pattern, sd | load pattern, sd | load time read |
|---|---|---|---|---|
| as delivered | 251, 256 | 127, 53 | 150, 64 | yes, yes |
| screenshot | 248, 252 | 67, 36 | 78, 44 | yes, yes |
| 1080px, filter, q72 | 245, 221 | 39, 20 | 45, 26 | yes, yes |
| half cropped away | 242, 251 | 55, 49 | 64, 60 | yes, yes |
| a fifth left, q80 | 164, 209 | 24, 31 | 30, 40 | yes, yes |
| turned 3 degrees | 245, 250 | 74, 43 | 86, 54 | yes, yes |
| mirrored | 252, 256 | 109, 43 | 129, 52 | yes, yes |
| q30 | 239, 235 | 37, 16 | 44, 21 | yes, yes |
| 640px, q60 | 244, 225 | 14, 7 | 15, 10 | yes, yes |
| blurred | 252, 255 | 59, 34 | 67, 40 | yes, yes |
| noise | 241, 248 | 94, 21 | 113, 25 | yes, yes |
| denoised | 244, 254 | 35, 31 | 40, 36 | yes, yes |
| black and white | 251, 255 | 103, 39 | 119, 48 | yes, yes |
| 12 loads averaged | 255, 256 | 140, 52 | 22, 9 | yes, yes |
| WMForger | 124, 129 | 35, 5 | 39, 8 | yes, yes |
| WMForger, 4 times | 130, 127 | 14, 1 | 16, 5 | yes, no |
| averaged and WMForger | 138, 141 | 19, 2 | 5, 5 | no, no |

An unmarked picture gives about 128 bits and a site pattern of about 0, where 6 or more does not happen by
chance. The load pattern is the best of every second since December 2026, so chance alone comes to about 5,
and a time counts as read only when it stands out from that.

Everything people ordinarily do to a picture leaves all three. Somebody who sets out to remove them
gets further: WMForger, which Pixel Seal's own makers publish, takes that one to chance. The two
secret patterns outlast it on an ordinary photograph, because there is nothing public to learn them
from, but four rounds of it, or averaging a dozen loads first, can lose them in a picture as plain as
the second. Averaging also wears out the load pattern by itself. Generating the picture anew with a
diffusion model has not been tried and may well remove all three, along with some of the photograph.
What is left then is the original, at full size and with its commitment dated by this repository.

## The photos app's sign-in page

photo.chrisj.uk and gallery.chrisj.uk, and no other site, may have a photograph for their sign-in page. It
says how large its window is (`fill`), and `/api/photo` answers with one that fills it and, in `x-load`, with
what is needed to put it together and to ask for a larger copy. It is one request, sent as text, as a
browser asks for leave before it sends anything else to another site. `/api/views` gives up to six of one
shape, each then asked for by its view. `ui/src/login/photos.js` in the photos project puts them together as
the page here does, so a change to either answer, to `x-load`, to `x-size`, to
`lib/shuffle.mjs` or to how a picture is sealed has to be made there too, or that page shows none.

## Working on it

```
python -m venv --system-site-packages private/venv      # torch, torchvision, ultralytics, opencv and pillow outside it
private/venv/Scripts/python.exe -m pip install -r pipeline/requirements.txt
cd site && npm install && npm test && npm run dev       # http://localhost:8940, with the real photographs
private/venv/Scripts/python.exe pipeline/sync.py        # everything, published at the end
```

`private/` needs `key` (32 random bytes in base64, also `LANDING_KEY` on Vercel), a clone of
[videoseal](https://github.com/facebookresearch/videoseal), and in `models/` its `pixelseal.pth` and
`yolo11x.pt`. **Losing `private/key` loses the means to prove a copy**: keep another somewhere safe.
