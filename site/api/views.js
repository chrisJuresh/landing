import { body, greet } from "../lib/from.mjs";
import { several, SHAPES } from "../lib/choose.mjs";
import { masterKey } from "../lib/keys.mjs";
import { moments, STORE } from "../lib/photos.mjs";
import { begin } from "../lib/view.mjs";

export const MOST = 6;

// A few photographs of one shape, for a page of the owner's that shows one after another: { wide: 6 } or
// { upright: 3 }. Each is then asked of `/api/photo` by its own view, and all go by the one seed.
export default async function handler(request, response) {
  const headers = greet(request, response);
  if (!headers) return;
  let asked;
  try { asked = await body(request); } catch { asked = null; }
  const shape = Object.keys(SHAPES).find((name) => Number.isInteger(asked?.[name]) && asked[name] >= 1);
  if (!shape) return response.writeHead(400, headers).end();
  const photos = several(moments, SHAPES[shape], Math.min(MOST, asked[shape]));
  if (!photos.length) return response.writeHead(503, headers).end();
  const master = masterKey(), load = begin(master, photos[0].id);
  response.writeHead(200, { ...headers, "content-type": "application/json" });
  response.end(JSON.stringify({
    seed: load.seed.toString("base64"), other: `${STORE}/t.gif`,
    photos: photos.map(({ id, w, h, colour }) => ({ w, h, colour, view: begin(master, id, load).view })),
  }));
}
