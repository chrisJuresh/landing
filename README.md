# chrisj.uk

The front page of my websites: their names, beside one of my photographs. Reload it and the photograph is another one,
and the page takes its colours from it. Point at a name and that website appears where the photograph was.

**[chrisj.uk](https://chrisj.uk)**

![The front page. Ten website addresses are listed on a deep purple background, beside a photograph of the Shard at sunset with a plane crossing the sky. The purple comes from the sky in the photograph](docs/images/front.webp)

*One of 877 it might have been. Marks hidden in this very picture, read back with my key, say the page was opened at
18:40:36 on 2 January 2027.*

I wanted one page that shows my photography and my projects at once, and looks after itself. Nobody picks the
photographs, and nobody takes the pictures of the websites.

## Photographs nobody picks

They come from [photos](https://github.com/chrisJuresh/photos), my private photo library, which scores every picture
it holds. Anything above 70% of the library can come up here, if it is safe to show to strangers: 877 photographs at
the last count.

Safe means no people, no pets, and nothing from home. Three different neural networks take five looks at each
photograph, and the last goes over the full-size original in six parts, to find somebody small in the distance. One
hit anywhere and it is out. The thresholds are set far lower than usual, so a statue or a coat on a chair gets turned
down too, which is the right way to be wrong. I tried the checks on 600 photographs known to have a person or a pet in
them, and one got through.

The page then picks a moment first, and one photograph from it second. Otherwise forty frames of the same sunset would
come up forty times as often as one good picture.

## If somebody copies one

Anything a browser can show, a person can copy, if only by pointing a phone at the screen. So I didn't try to make it
impossible. The aim is that copying one is a nuisance, and that a copy can be recognised afterwards.

**The nuisance.** The page never loads the photograph as an image file, so there is no address to save it from. The
server makes a copy for each visit, no larger than that screen needs, cuts it into tiles, shuffles them and encrypts
the result. The page puts it back together on a canvas that the browser won't let scripts read. That stops a
right-click, a drag, "save page as" and the usual image downloaders. It doesn't stop a screenshot, and it can't stop
somebody patient who knows how web pages work, because the page has to be able to show the picture.

**The marks.** So each copy also carries three watermarks that you can't see. They are there for different questions:

| Mark | Question it answers | Who can read it |
| --- | --- | --- |
| [Pixel Seal](https://github.com/facebookresearch/videoseal), Meta's open watermark | Is this one of Chris Juresh's photographs? | Anybody. It holds a hash of my copyright line |
| The site pattern | Did this copy come from chrisj.uk? | Me |
| The load pattern | When was the page it came from opened? | Me |

One public mark wasn't enough. A mark that anybody can read is good evidence, because nobody has to take my word for
it. But whoever can read a mark can also test whether they have got rid of it. The other two come from a secret
key, so there is nothing to test against.

Both patterns work the same way. A fine grid is laid over the photograph, and every point on it is made very slightly
lighter or darker, by about one level in 255 in a clear sky and more where there is detail to hide it. The key decides
which. One nudge is lost in the noise of any JPEG. Thousands of them, compared with what the key predicts, either
agree far more often than chance allows or they don't. That is why a crop still works: part of the picture is still
thousands of points.

The load pattern also spells out the second the page was opened. To read it, I compare the copy with every second
since December 2026 and see whether one stands out. It records no visitor: it says when a copy was made, not who made
it.

This is what is left after what usually happens to a picture online. Each figure is the worse of two test photographs,
and a picture of somebody else's matches about 128 of the 256 bits by luck:

| | Pixel Seal, bits of 256 | Time of the visit |
| --- | --- | --- |
| Screenshot | 248 | read |
| Half cropped away | 242 | read |
| Saved as a very poor JPEG (quality 30) | 235 | read |
| Shrunk to 640 pixels and compressed | 225 | read |
| Four fifths cropped away | 164 | read |

**What the marks can't do.** They don't stop anything, they only give evidence. They survive ordinary use, not every
deliberate attempt: somebody with the right software and enough patience can remove them. The last resort is the
original. I have it at full size, and [commitments.txt](commitments.txt) holds a salted hash of each one. It gives
nothing away, and if I ever need to, I can show that an original matches a line published here on a known date.

## Websites that photograph themselves

![The same page with cs2.chrisj.uk pointed at. A preview of the Counter-Strike guide, with its 3D map, fills the frame where the photograph was](docs/images/preview.webp)

The previews have to look like the websites do now, and I change those most days. So a GitHub Actions job, scheduled
every hour, opens each of the ten in Chrome and takes its picture in the four shapes my photographs come in. Whichever
photograph is up, a preview fills the same frame.

- **Knowing when a page is ready.** It waits until the page has loaded and its network has gone quiet, with a limit
  for the ones that never do. The Counter-Strike map is drawn in 3D on a machine with no graphics card, so it waits
  for the labels on the map to appear.
- **Knowing when a page has changed.** No page looks exactly the same twice. Photographed twice, my portfolio differs
  in about 0.1% of its pixels with nothing changed. A new picture counts only when more than 0.15% looks different,
  and if none does, nothing is published.
- **Sites behind a sign-in.** The job never signs in to anything. The film catalogue is shown by its public demo, the
  photo library by the clip already on my portfolio, and the private archive by a card with a lock.
- **Failing quietly.** If a website is down or comes out blank, its last good picture stays.

The pictures go to GitHub Pages, and chrisj.uk asks there which are newest, so a new preview doesn't need the site to
be published again. The job holds no keys or passwords. GitHub starts scheduled jobs when it has room, so in practice
it is often every few hours.

## How it fits together

```mermaid
flowchart TB
    L[My photo library] --> C[Checks for people,<br/>pets and home]
    C --> E[(Encrypted photographs)]
    E --> S[Server function:<br/>choose, resize, mark, shuffle]
    S --> P[chrisj.uk]
    W[My websites] --> G[GitHub Actions<br/>takes their pictures]
    G --> H[(GitHub Pages)]
    H --> P
```

The checks and the public mark run on my computer, where the photographs and the graphics card are, each time I
publish new ones. Everything a visitor touches runs on Vercel and GitHub. The stored photographs are encrypted, each
with its own key, so the place that stores them can't see them.

Making a copy for each visit sounds slow. The server starts on the photograph while it is still sending the page, so
the work is under way by the time the browser asks. It also keeps a smaller version of each one, which is enough for a
phone and loads in a sixth of the time.

Showing a preview takes no JavaScript: it is a CSS rule for each name. On a phone, where nothing hovers, you swipe the
photograph and the name of the website that is showing lights up.

## More

- [docs/marks.md](docs/marks.md): the marks, what they survive, and how to check a picture.
- [docs/operating.md](docs/operating.md): what each folder is for, publishing, and setting it up. It doesn't run from a
  fresh clone, because the photographs and the key aren't here.

Built with Node, sharp, Python and PyTorch. The checks use YOLO11, Faster R-CNN and SigLIP 2.

The photographs are © Chris Juresh, all rights reserved.
