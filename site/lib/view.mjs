// A page load: which photograph it was given and when, sealed so that the visitor can hand it back
// but neither read nor change it.
import { randomBytes } from "node:crypto";
import { derive, open, seal } from "./keys.mjs";
import { EPOCH } from "./mark.mjs";

export const LASTS = 6 * 3600; // for a window made larger later; every answer carries the first load's mark

// `load` is an earlier one's { seed, second }, for several photographs on one page.
export function begin(master, id, { seed, second } = { seed: randomBytes(32), second: Math.floor(Date.now() / 1000) - EPOCH }) {
  return { seed, second, view: seal(derive(master, "view"), JSON.stringify([id, second, seed.toString("base64")])).toString("base64url") };
}

export function resume(master, view, now = Date.now()) {
  if (typeof view !== "string" || view.length > 400) return null;
  try {
    const [id, second, seed] = JSON.parse(open(derive(master, "view"), Buffer.from(view, "base64url")));
    return { id, second, seed: Buffer.from(seed, "base64"), stale: Math.floor(now / 1000) - EPOCH - second > LASTS };
  } catch {
    return null;
  }
}
