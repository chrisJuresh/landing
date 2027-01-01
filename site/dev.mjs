// The site on this computer: node dev.mjs, with LANDING_KEY read from ../private/key and photographs from ../store.
import { createReadStream, existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";

const port = +(process.env.PORT ?? 8940);
process.env.LANDING_KEY ??= readFileSync(new URL("../private/key", import.meta.url), "utf8").trim();
process.env.STORE ??= `http://127.0.0.1:${port}/store`; // the page is on localhost, so this is another site to the browser
process.env.ALSO_FROM ??= "http://localhost:8941"; // the photos app's sign-in page, tried here
process.env.PREVIEWS ??= `http://127.0.0.1:${port}/previews`; // npm run previews takes them
const [index, photo, views] = await Promise.all(["index", "photo", "views"].map((name) => import(`./api/${name}.js`)));
createServer((request, response) => {
  const path = new URL(request.url, "http://x").pathname;
  if (path === "/") return index.default(request, response);
  const api = { "/api/photo": photo, "/api/views": views }[path];
  if (api) return api.default(request, response).catch((e) => { console.error(e); response.writeHead(500).end(); });
  const file = /^\/store\/[\w./-]+$/.test(path) ? new URL(`..${path}`, import.meta.url) : /^\/previews\/[\w.-]+$/.test(path) ? new URL(`.${path}`, import.meta.url) : /^\/[\w.-]+$/.test(path) && new URL(`public${path}`, import.meta.url);
  if (!file || path.includes("..") || !existsSync(file)) return response.writeHead(404).end();
  response.writeHead(200, { "content-type": path.endsWith(".gif") ? "image/gif" : path.endsWith("woff2") ? "font/woff2" : path.endsWith("webp") ? "image/webp" : "application/octet-stream" });
  createReadStream(file).pipe(response);
}).listen(port, () => console.log(`http://localhost:${port}`));
