import { createHash } from "node:crypto";
import { deliver } from "../lib/deliver.mjs";
import { derive, masterKey, open, seal } from "../lib/keys.mjs";
import { photos, STORE } from "../lib/photos.mjs";
import { resume } from "../lib/view.mjs";

const no = (response, status) => response.writeHead(status, { "cache-control": "no-store" }).end();

export default async function handler(request, response) {
  if (request.method !== "POST") return no(response, 405);
  const from = request.headers["sec-fetch-site"];
  if (from && from !== "same-origin") return no(response, 403);
  let asked;
  try { asked = request.body ?? JSON.parse(await text(request)); } catch { return no(response, 400); }
  const master = masterKey(), view = resume(master, asked?.view);
  if (!view || !Number.isFinite(asked.width)) return no(response, 400);
  if (view.stale || !photos.has(view.id)) return no(response, 410); // the page loads itself again
  const stored = await fetch(`${STORE}/s/${view.id}`);
  if (!stored.ok) return no(response, stored.status === 404 ? 410 : 502);
  const photograph = open(derive(master, "photo", view.id), Buffer.from(await stored.arrayBuffer()));
  const made = await deliver(photograph, { master, ...view, width: asked.width });
  const sealed = seal(createHash("sha256").update(view.seed).digest(), made.bytes);
  response.writeHead(200, { "content-type": "application/octet-stream", "cache-control": "no-store", "x-size": `${made.width}x${made.height}` });
  response.end(sealed);
}

async function text(request) {
  let all = "";
  for await (const part of request) if ((all += part).length > 2000) throw new Error("too long");
  return all;
}
