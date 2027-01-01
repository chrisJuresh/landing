// The other pages of the owner's that may show photographs from here, and how a browser is told so.
const PAGES = new Set(["https://photo.chrisj.uk", "https://gallery.chrisj.uk", ...(process.env.ALSO_FROM ?? "").split(",").filter(Boolean)]);

/** Answers what needs no more than an answer and returns null, or returns the headers to answer with. */
export function greet(request, response) {
  const { origin } = request.headers, site = request.headers["sec-fetch-site"], known = PAGES.has(origin);
  const headers = { "cache-control": "no-store", vary: "origin", ...(known && { "access-control-allow-origin": origin, "access-control-expose-headers": "x-size, x-load" }) };
  const no = (status, more) => (response.writeHead(status, { ...headers, ...more }).end(), null);
  const ours = site ? site === "same-origin" : !origin || origin.endsWith(`//${request.headers.host}`);
  if (!known && !ours) return no(403); // a script can say what it likes here; this is for browsers
  if (request.method === "OPTIONS" && known) return no(204, { "access-control-allow-methods": "POST", "access-control-allow-headers": "content-type", "access-control-max-age": "86400" });
  return request.method === "POST" ? headers : no(405);
}

export async function body(request) {
  let all = request.body ?? ""; // Vercel has read it, and made sense of it if it was said to be JSON
  if (request.body === undefined) for await (const part of request) if ((all += part).length > 2000) throw new Error("too long");
  return typeof all === "string" ? JSON.parse(all) : all;
}
