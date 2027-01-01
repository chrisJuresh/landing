import { createHash } from "node:crypto";
import { several, SHAPES } from "./choose.mjs";
import { deliver, sized } from "./deliver.mjs";
import { body, greet } from "./from.mjs";
import { masterKey, seal } from "./keys.mjs";
import { moments, photos, STORE } from "./photos.mjs";
import { SMALL, stored } from "./stored.mjs";
import { begin, resume } from "./view.mjs";

/** One for a window of so many of its screen's pixels to be filled with, for a page that has asked for nothing yet: as large
 * as the smaller copy of it allows, which is the one that comes quickly. The page can ask again by its view for a larger. */
function filling(master, [across, high]) {
  const [photo] = several(moments, SHAPES[across > high ? "wide" : "upright"], 1);
  if (!photo) return null;
  const { id, w, h, colour } = photo, load = begin(master, id);
  return {
    view: { id, ...load }, width: Math.min(Math.max(across, (high * w) / h), Math.floor(SMALL * Math.min(1, w / h))),
    said: { "x-load": JSON.stringify({ w, h, colour, view: load.view, seed: load.seed.toString("base64"), other: `${STORE}/t.gif` }) },
  };
}

export default async function handler(request, response) {
  const headers = greet(request, response);
  if (!headers) return;
  const no = (status) => response.writeHead(status, headers).end();
  let asked;
  try { asked = await body(request); } catch { return no(400); }
  const master = masterKey(), fill = asked?.fill;
  if (fill && !(Array.isArray(fill) && fill.length === 2 && fill.every((side) => Number.isFinite(side) && side > 0))) return no(400);
  const { view, width, said } = (fill ? filling(master, fill) : { view: resume(master, asked?.view), width: asked?.width }) ?? {};
  if (fill && !view) return no(503);
  if (!view || !Number.isFinite(width)) return no(400);
  if (view.stale || !photos.has(view.id)) return no(410); // the page loads itself again
  const full = photos.get(view.id), { w, h } = sized(width, full);
  let from;
  try { from = await stored(view.id, width, (width * full.h) / full.w); } catch (e) {
    if (e.status) return no(e.status === 404 ? 410 : 502);
    throw e;
  }
  response.writeHead(200, { ...headers, ...said, "content-type": "application/octet-stream", "x-size": `${w}x${h}` });
  response.flushHeaders?.(); // what is said of it is of use while it is being made
  const made = await deliver(from, { master, ...view, width, full });
  response.end(seal(createHash("sha256").update(view.seed).digest(), made.bytes));
}
