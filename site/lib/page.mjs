import { plan, TILE } from "./shuffle.mjs";
import { client } from "./client.mjs";
import { fitting } from "./previews.mjs";

const HOST = "chrisj.uk";
// "cs2" is cs2.chrisj.uk, and "/portfolio" is chrisj.uk/portfolio.
export const address = (name) => name.startsWith("/") ? `https://${HOST}${name}` : `https://${name}.${HOST}/`;
const site = (name) => {
  const path = name.startsWith("/"), [first, last] = path ? [HOST, name] : [name, `.${HOST}`];
  return `<li><a${path ? ' class="path"' : ""} href="${address(name)}"><span>${first}</span><span>${last}</span></a></li>`;
};
// While a website is pointed at, its preview takes the photograph's place. Those are fetched once the list is pointed at.
const preview = (file, n) => file ? `<img class="preview" id="p${n}" src="/previews/${file}" alt="" loading="lazy" decoding="sync">` : "";
const swap = (file, n) => {
  const when = (state) => `main:has(li:nth-child(${n + 1}) a:${state}) #p${n} { display: block; visibility: visible; }`;
  return file ? `@media (hover: hover) { ${when("hover")} }\n${when("focus-visible")}` : "";
};

export const page = ({ photo, sites, previews = {}, view, seed, nonce, store }) => {
  const files = sites.map((name) => fitting(previews[name], photo));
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
  --edge: clamp(16px, 3.2vmin, 44px); --size: clamp(18px, (100vw - 100svh * var(--ratio)) / 24, 2.35vw); --names: calc(var(--size) * 10.9); }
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
ul { list-style: none; padding: 0; width: max-content; max-width: 100%; }
a { display: grid; grid-template-columns: 5.7em auto; color: inherit; text-decoration: none; width: max-content; max-width: 100%; border-radius: 2px; }
a span:first-child { text-align: right; }
.path { display: block; width: auto; text-align: right; }
a:not(.path) span:last-child, .path span:first-child { opacity: .68; transition: opacity .2s; }
a:hover, a:focus-visible { color: var(--accent); }
a:hover span, a:focus-visible span { opacity: 1 !important; }
a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.preview { display: none; position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: top; }
@media (hover: hover) { main:has(nav:hover) .preview { display: block; visibility: hidden; } }
${files.map(swap).filter(Boolean).join("\n")}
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
${sites.map(site).join("\n")}
</ul></nav>
${view ? `<div class="frame" role="img" aria-label="A photograph by Chris Juresh"><div id="photo"></div><div class="cover"></div>${files.map(preview).join("")}</div>` : ""}
</main>
${view ? `<script nonce="${nonce}">
const plan = ${plan}, TILE = ${TILE};
(${client})(${JSON.stringify({ view, seed: seed.toString("base64"), other: `${store}/t.gif`, most: [photo.w, photo.h] })});
</script>
<noscript>The photograph needs JavaScript.</noscript>` : ""}
</body>
</html>`;
};
