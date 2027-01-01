import { plan, TILE } from "./shuffle.mjs";
import { client } from "./client.mjs";
import { fitting, widths } from "./previews.mjs";
import { room } from "./room.mjs";
import { swipe } from "./swipe.mjs";

const HOST = "chrisj.uk";
// "cs2" is cs2.chrisj.uk, and "/portfolio" is chrisj.uk/portfolio.
export const address = (name) => name.startsWith("/") ? `https://${HOST}${name}` : `https://${name}.${HOST}/`;
const link = (name) => name.startsWith("/")
  ? `<a class="path" href="${address(name)}"><span>${HOST}</span><span>${name}</span></a>`
  : `<a href="${address(name)}"><span>${name}</span><span>.${HOST}</span></a>`;
// The demo of a site goes under it, in type of the size that makes the two lines equally wide: the width of
// films.chrisj.uk over that of demo.films.chrisj.uk, in this font. Another demo needs its own number here.
const FIT = { films: 0.6897, photo: 0.7023 };
const demoOf = (name) => `demo.${name}`;
const shows = (name, sites) => FIT[name] && sites.includes(demoOf(name));
const demo = (name, sites) => shows(name, sites) ? `<div class="demo ${name}">${link(demoOf(name))}</div>` : "";
const listed = (sites) => sites.filter((name) => !Object.keys(FIT).some((of) => name === demoOf(of) && sites.includes(of)));
// The names from the top down, each demo after its site.
const down = (sites) => listed(sites).flatMap((name) => shows(name, sites) ? [name, demoOf(name)] : [name]);
const list = (sites) => listed(sites).map((name) => `<li>${link(name)}${demo(name, sites)}</li>`).join("\n");
// How tall the list is in its own type, where a line of it is `line` tall: nobody should have to scroll, so the type and
// the photograph are made to fit what there is. One with a demo is PAIR for each line, and ROOM above and below the two.
const ROOM = 0.22, PAIR = 1.16;
export const tall = (sites, line) => listed(sites).reduce((sum, name) => sum + (shows(name, sites) ? 2 * ROOM + PAIR * (1 + FIT[name]) : line), 0).toFixed(3);

// While a website is pointed at, its preview takes the photograph's place. They are fetched once the list is pointed at.
// With a finger it is the photograph that is swiped to them: ./swipe.mjs.
// `sizes` is at most what the frame's own width comes to, in what may be written there.
const preview = (photo, from) => ({ name, file }, n) => `<img class="preview" id="p${n}" data-site="${address(name)}" srcset="${widths(file).map(([name, w]) => `${from}/${name} ${w}w`).join(", ")}" sizes="min(100vw, ${Math.round((100 * photo.w) / photo.h)}vh)" alt="" loading="lazy" decoding="sync">`;
const swap = ({ name }, n) => {
  const when = (state) => `main:has(a[href="${address(name)}"]:${state}) #p${n} { display: block; visibility: visible; z-index: 1; transition-delay: 0s; }`;
  return `@media (hover: hover) { html:not(.finger) ${when("hover")} }\n${when("focus-visible")}`;
};

export const page = ({ photo, sites, previews = {}, from, view, seed, nonce, store }) => {
  const shown = down(sites).map((name) => ({ name, file: fitting(previews[name], photo) })).filter(({ file }) => file);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${HOST}</title>
<meta name="theme-color" content="${photo.field}">
<link rel="preload" href="/names.woff2" as="font" type="font/woff2" crossorigin>
${view ? `<link rel="preload" href="${store}/t.gif" as="image">` : ""}
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="${photo.field}" d="M0 0h16v16H0z"/><circle cx="8" cy="8" r="3" fill="${photo.accent}"/></svg>`)}">
<style nonce="${nonce}">
@font-face { font-family: Names; src: url(/names.woff2) format("woff2"); font-weight: 400 600; font-stretch: 75% 125%; font-display: block; }
:root { --field: ${photo.field}; --ink: ${photo.ink}; --accent: ${photo.accent}; --ratio: ${(photo.w / photo.h).toFixed(5)};
  --edge: clamp(16px, 3.2vmin, 44px); --size: min(clamp(18px, (100vw - 100svh * var(--ratio)) / 24, 2.35vw), (100svh - var(--edge) * 2) / ${tall(sites, 1.5)}); --names: calc(var(--size) * 8.5); }
* { box-sizing: border-box; margin: 0; }
html { background: var(--field); color: var(--ink); -webkit-text-size-adjust: 100%; }
body { min-height: 100svh; display: grid; padding: var(--edge); font: 500 var(--size)/1.5 Names, "Segoe UI", system-ui, sans-serif; font-stretch: 96%; }
main { display: grid; grid-template-columns: var(--names) auto; column-gap: calc(var(--edge) * 1.5); place-content: center; align-items: end; }
.frame { position: relative; overflow: hidden; aspect-ratio: var(--ratio); background: color-mix(in oklab, var(--field) 88%, var(--ink));
  width: min(100vw - var(--edge) * 3.5 - var(--names), (100svh - var(--edge) * 2) * var(--ratio)); }
.frame, .frame * { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-user-drag: none; }
.frame { touch-action: pan-y pinch-zoom; }
/* Until the photograph is there, the empty frame breathes. It has begun to already, so that it is seen in a short wait,
   and holds its breath once the photograph is over it. Nothing waits for it. It goes from the frame's own colour a little
   further towards the ink, which is the way that colour already lies from the page's: never nearer to it, nor of another hue. */
.frame::before { content: ""; position: absolute; inset: 0; background: var(--ink); opacity: 0; animation: breathe 2.4s cubic-bezier(.45, 0, .55, 1) -.6s infinite alternate; }
.frame:has(#photo.in)::before { animation-play-state: paused; }
@keyframes breathe { to { opacity: .1; } }
#photo { display: block; position: relative; opacity: 0; transition: opacity .7s cubic-bezier(.2, .6, .2, 1); }
#photo.in { opacity: 1; }
#photo.away { visibility: hidden; }
.cover { position: absolute; inset: 0; }
nav { justify-self: end; }
ul { list-style: none; padding: 0; }
a { display: block; width: max-content; margin-left: auto; color: inherit; text-decoration: none; border-radius: 2px; }
li:has(.demo) { padding: ${ROOM}em 0; line-height: ${PAIR}; }
${Object.entries(FIT).map(([name, fit]) => `.demo.${name} { font-size: ${fit}em; }`).join(" ")}
a:not(.path) span:last-child, .path span:first-child { opacity: .68; transition: opacity .2s; }
/* Only a mouse hovers: after a finger the browser goes on saying so of the last name it touched, whatever is showing. */
html:not(.finger) a[href]:hover, a:focus-visible, a[aria-current] { color: var(--accent); }
html:not(.finger) a[href]:hover span, a:focus-visible span, a[aria-current] span { opacity: 1 !important; }
a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
/* One stays a moment after it is left, so that the photograph does not flash up between two names. */
.preview { display: none; position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: top; transition: visibility 0s .12s; }
@media (hover: hover) { main:has(nav:hover) .preview { display: block; visibility: hidden; } }
${shown.map(swap).join("\n")}
@media (max-aspect-ratio: 1/1) {
  :root { --gap: calc(var(--edge) * 1.2); --high: calc(100svh - var(--under, 0px)); --size: min(34px, 5.2vw, var(--high) * .43 / ${tall(sites, 1.35)});
    --list: calc(var(--size) * ${tall(sites, 1.35)}); }
  body { min-height: var(--high); }
  main { grid-template-columns: auto; row-gap: var(--gap); line-height: 1.35; }
  .frame { order: -1; justify-self: center; width: min(100vw - var(--edge) * 2, (var(--high) - var(--edge) * 2 - var(--gap) - var(--list) * var(--type, 1)) * var(--ratio)); }
  nav { justify-self: center; }
}
@media (prefers-reduced-motion: reduce) { #photo, a span { transition: none; } .frame::before { animation: none; } }
@media print { .frame { display: none; } }
</style>
</head>
<body>
<main>
<nav aria-label="Sites"><ul>
${list(sites)}
</ul></nav>
<script nonce="${nonce}">(${room})();</script>
${view ? `<div class="frame" role="img" aria-label="A photograph by Chris Juresh"><div id="photo"></div><div class="cover"></div>${shown.map(preview(photo, from)).join("")}</div>` : ""}
</main>
${view ? `<script nonce="${nonce}">
const plan = ${plan}, TILE = ${TILE};
(${client})(${JSON.stringify({ view, seed: seed.toString("base64"), other: `${store}/t.gif`, most: [photo.w, photo.h] })});
(${swipe})();
</script>
<noscript>The photograph needs JavaScript.</noscript>` : ""}
</body>
</html>`;
};
