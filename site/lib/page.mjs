import { plan, TILE } from "./shuffle.mjs";
import { client } from "./client.mjs";
import { fitting, widths } from "./previews.mjs";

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
// One that is not in sites.json is not there yet: it is grey, and a link that goes nowhere.
const demo = (name, sites) => !FIT[name] ? "" : `<div class="demo ${name}">${sites.includes(demoOf(name)) ? link(demoOf(name))
  : `<a role="link" aria-disabled="true" title="Not there yet"><span>${demoOf(name)}</span><span>.${HOST}</span></a>`}</div>`;
const list = (sites) => sites.filter((name) => !Object.keys(FIT).some((of) => name === demoOf(of) && sites.includes(of)))
  .map((name) => `<li>${link(name)}${demo(name, sites)}</li>`).join("\n");

// While a website is pointed at, its preview takes the photograph's place. They are fetched once the list is pointed at.
// `sizes` is at most what the frame's own width comes to, in what may be written there.
const preview = (photo) => ({ file }, n) => `<img class="preview" id="p${n}" srcset="${widths(file).map(([name, w]) => `/previews/${name} ${w}w`).join(", ")}" sizes="min(100vw, ${Math.round((100 * photo.w) / photo.h)}vh)" alt="" loading="lazy" decoding="sync">`;
const swap = ({ name }, n) => {
  const when = (state) => `main:has(a[href="${address(name)}"]:${state}) #p${n} { display: block; visibility: visible; z-index: 1; transition-delay: 0s; }`;
  return `@media (hover: hover) { ${when("hover")} }\n${when("focus-visible")}`;
};

export const page = ({ photo, sites, previews = {}, view, seed, nonce, store }) => {
  const shown = sites.map((name) => ({ name, file: fitting(previews[name], photo) })).filter(({ file }) => file);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${HOST}</title>
<meta name="description" content="Everything on ${HOST}, beside a photograph by Chris Juresh.">
<meta name="theme-color" content="${photo.field}">
<link rel="preload" href="/names.woff2" as="font" type="font/woff2" crossorigin>
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="${photo.field}" d="M0 0h16v16H0z"/><circle cx="8" cy="8" r="3" fill="${photo.accent}"/></svg>`)}">
<style nonce="${nonce}">
@font-face { font-family: Names; src: url(/names.woff2) format("woff2"); font-weight: 400 600; font-stretch: 75% 125%; font-display: block; }
:root { --field: ${photo.field}; --ink: ${photo.ink}; --accent: ${photo.accent}; --ratio: ${(photo.w / photo.h).toFixed(5)};
  --edge: clamp(16px, 3.2vmin, 44px); --size: clamp(18px, (100vw - 100svh * var(--ratio)) / 24, 2.35vw); --names: calc(var(--size) * 8.5); }
* { box-sizing: border-box; margin: 0; }
html { background: var(--field); color: var(--ink); -webkit-text-size-adjust: 100%; }
body { min-height: 100svh; display: grid; padding: var(--edge); font: 500 var(--size)/1.5 Names, "Segoe UI", system-ui, sans-serif; font-stretch: 96%; }
main { display: grid; grid-template-columns: var(--names) auto; column-gap: calc(var(--edge) * 1.5); place-content: center; align-items: end; }
.frame { position: relative; overflow: hidden; aspect-ratio: var(--ratio); background: color-mix(in oklab, var(--field) 88%, var(--ink));
  width: min(100vw - var(--edge) * 3.5 - var(--names), (100svh - var(--edge) * 2) * var(--ratio)); }
.frame, .frame * { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-user-drag: none; }
#photo { display: block; opacity: 0; transition: opacity .7s cubic-bezier(.2, .6, .2, 1); }
#photo.in { opacity: 1; }
#photo.away { visibility: hidden; }
.cover { position: absolute; inset: 0; }
nav { justify-self: end; }
ul { list-style: none; padding: 0; }
a { display: block; width: max-content; margin-left: auto; color: inherit; text-decoration: none; border-radius: 2px; }
li:has(.demo) { padding: .22em 0; line-height: 1.16; }
${Object.entries(FIT).map(([name, fit]) => `.demo.${name} { font-size: ${fit}em; }`).join(" ")}
a:not(.path) span:last-child, .path span:first-child { opacity: .68; transition: opacity .2s; }
a[aria-disabled] { color: color-mix(in oklab, var(--ink) 36%, var(--field)); cursor: default; }
a[aria-disabled] span { opacity: 1 !important; }
a[href]:hover, a:focus-visible { color: var(--accent); }
a[href]:hover span, a:focus-visible span { opacity: 1 !important; }
a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
/* One stays a moment after it is left, so that the photograph does not flash up between two names. */
.preview { display: none; position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: top; transition: visibility 0s .12s; }
@media (hover: hover) { main:has(nav:hover) .preview { display: block; visibility: hidden; } }
${shown.map(swap).join("\n")}
@media (max-width: 760px), (max-aspect-ratio: 1/1) {
  body { padding: 0 0 calc(var(--edge) * 1.2); }
  main { grid-template-columns: auto; place-content: start center; row-gap: calc(var(--edge) * 1.3); line-height: 1.35; --size: clamp(19px, 5.2vw, 34px); font-size: var(--size); }
  .frame { order: -1; width: min(100vw, 72svh * var(--ratio)); justify-self: center; }
  nav { justify-self: center; }
}
@media (prefers-reduced-motion: reduce) { #photo, a span { transition: none; } }
@media print { .frame { display: none; } }
</style>
</head>
<body>
<main>
<nav aria-label="Sites"><ul>
${list(sites)}
</ul></nav>
${view ? `<div class="frame" role="img" aria-label="A photograph by Chris Juresh"><div id="photo"></div><div class="cover"></div>${shown.map(preview(photo)).join("")}</div>` : ""}
</main>
${view ? `<script nonce="${nonce}">
const plan = ${plan}, TILE = ${TILE};
(${client})(${JSON.stringify({ view, seed: seed.toString("base64"), other: `${store}/t.gif`, most: [photo.w, photo.h] })});
</script>
<noscript>The photograph needs JavaScript.</noscript>` : ""}
</body>
</html>`;
};
