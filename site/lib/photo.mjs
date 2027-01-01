import { createHash } from "node:crypto";
import { deliver } from "./deliver.mjs";
import { body, greet } from "./from.mjs";
import { masterKey, seal } from "./keys.mjs";
import { photos } from "./photos.mjs";
import { stored } from "./stored.mjs";
import { resume } from "./view.mjs";

export default async function handler(request, response) {
  const headers = greet(request, response);
  if (!headers) return;
  const no = (status) => response.writeHead(status, headers).end();
  let asked;
  try { asked = await body(request); } catch { return no(400); }
  const master = masterKey(), view = resume(master, asked?.view);
  if (!view || !Number.isFinite(asked.width)) return no(400);
  if (view.stale || !photos.has(view.id)) return no(410); // the page loads itself again
  const full = photos.get(view.id);
  let from;
  try { from = await stored(view.id, asked.width, (asked.width * full.h) / full.w); } catch (e) {
    if (e.status) return no(e.status === 404 ? 410 : 502);
    throw e;
  }
  const made = await deliver(from, { master, ...view, width: asked.width, full });
  const sealed = seal(createHash("sha256").update(view.seed).digest(), made.bytes);
  response.writeHead(200, { ...headers, "content-type": "application/octet-stream", "x-size": `${made.width}x${made.height}` });
  response.end(sealed);
}
