import { createHash } from "node:crypto";
import { deliver, SMALL, smaller } from "../lib/deliver.mjs";
import { body, greet } from "../lib/from.mjs";
import { derive, masterKey, open, seal } from "../lib/keys.mjs";
import { photos, STORE } from "../lib/photos.mjs";
import { resume } from "../lib/view.mjs";

export default async function handler(request, response) {
  const headers = greet(request, response);
  if (!headers) return;
  const no = (status) => response.writeHead(status, headers).end();
  let asked;
  try { asked = await body(request); } catch { return no(400); }
  const master = masterKey(), view = resume(master, asked?.view);
  if (!view || !Number.isFinite(asked.width)) return no(400);
  if (view.stale || !photos.has(view.id)) return no(410); // the page loads itself again
  const full = photos.get(view.id), little = Math.max(asked.width, (asked.width * full.h) / full.w) <= SMALL;
  let stored = await fetch(`${STORE}/s/${little ? smaller(view.id) : view.id}`);
  if (little && stored.status === 404) stored = await fetch(`${STORE}/s/${view.id}`);
  if (!stored.ok) return no(stored.status === 404 ? 410 : 502);
  const photograph = open(derive(master, "photo", view.id), Buffer.from(await stored.arrayBuffer()));
  const made = await deliver(photograph, { master, ...view, width: asked.width, full });
  const sealed = seal(createHash("sha256").update(view.seed).digest(), made.bytes);
  response.writeHead(200, { ...headers, "content-type": "application/octet-stream", "x-size": `${made.width}x${made.height}` });
  response.end(sealed);
}
