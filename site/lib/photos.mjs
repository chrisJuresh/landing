import { readFileSync } from "node:fs";
import { odds } from "./choose.mjs";

const at = (name) => new URL(`../${name}`, import.meta.url), read = (name) => JSON.parse(readFileSync(at(name)));
export const photos = new Map(read("data/photos.json").map((p) => [p.id, p]));
export const moments = odds([...photos.values()]);
export const sites = read("sites.json");
export const STORE = process.env.STORE ?? "https://landing-store.vercel.app";

// The pictures of the websites, which GitHub takes every hour and publishes by itself (.github/workflows/previews.yml),
// so the page asks which there are. Without an answer it goes on with those it knew of, or the photograph stays.
export const PREVIEWS = process.env.PREVIEWS ?? "https://chrisjuresh.github.io/landing";
const OFTEN = 300_000, PATIENCE = 1000;
let known = Promise.resolve({}), asked = -Infinity;
export function previews(now = Date.now()) {
  if (now - asked >= OFTEN) {
    asked = now;
    const before = known;
    known = fetch(`${PREVIEWS}/previews.json`, { signal: AbortSignal.timeout(PATIENCE) }) // everybody who comes meanwhile waits for it too
      .then((answer) => answer.ok ? answer.json() : before).catch(() => before);
  }
  return known;
}
