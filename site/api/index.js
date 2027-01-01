// Everything the site answers comes from this one function, so that whoever has just been sent the page finds the one that
// makes its photograph awake. What is asked says which it is: a page, a photograph by its
// view or for a window to fill, or several by their shape.
import { body } from "../lib/from.mjs";
import home from "../lib/home.mjs";

export default async function handler(request, response) {
  if (request.method === "GET" || request.method === "HEAD") return home(request, response);
  if (request.method === "POST") {
    let asked = null;
    try { asked = await body(request); } catch {} // each says for itself that it makes no sense
    Object.defineProperty(request, "body", { value: asked, configurable: true });
    if (!asked?.view && !asked?.fill) return (await import("../lib/several.mjs")).default(request, response);
  }
  return (await import("../lib/photo.mjs")).default(request, response);
}
