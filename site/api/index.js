import { randomBytes } from "node:crypto";
import { choose } from "../lib/choose.mjs";
import { masterKey } from "../lib/keys.mjs";
import { page } from "../lib/page.mjs";
import { moments, PREVIEWS, previews, sites, STORE } from "../lib/photos.mjs";
import { begin } from "../lib/view.mjs";

// With no photograph to show, which a fault in the pipeline could bring about, the sites are still listed.
const PLAIN = { field: "#24384a", ink: "#e6edf5", accent: "#efb98a", w: 3, h: 2 };

export default async function handler(request, response) {
  if (request.method !== "GET" && request.method !== "HEAD") return response.writeHead(405).end();
  const photo = moments.length ? choose(moments) : null, nonce = randomBytes(16).toString("base64"), taken = await previews();
  response.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "content-security-policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; style-src-attr 'none'; img-src 'self' data: ${new URL(STORE).origin} ${new URL(PREVIEWS).origin}; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  });
  response.end(page({ photo: photo ?? PLAIN, sites, previews: taken, from: PREVIEWS, nonce, store: STORE, ...(photo && begin(masterKey(), photo.id)) }));
}
