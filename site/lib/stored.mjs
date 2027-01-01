// The stored photographs. The page is sent before its photograph is asked for, and the time between is used: `expect` has
// the smaller copy fetched, opened and decoded by the time the browser has said how large it wants it.
import sharp from "sharp";
import { derive, masterKey, open } from "./keys.mjs";
import { STORE } from "./photos.mjs";

export const SMALL = 1600, smaller = (id) => `${id}-small`; // on its long edge
const KEEP = 12, LASTS = 60_000; // each is 6 MB decoded
const expected = new Map();

async function read(id, file) {
  const answer = await fetch(`${STORE}/s/${file}`);
  if (!answer.ok) throw Object.assign(new Error(`${file} answered ${answer.status}`), { status: answer.status });
  return open(derive(masterKey(), "photo", id), Buffer.from(await answer.arrayBuffer()));
}

async function little(id) {
  const { data, info } = await sharp(await read(id, smaller(id))).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  return { data, raw: { width: info.width, height: info.height, channels: 3 } };
}

/** Starts on a photograph that will be asked for. Nothing waits for it, and nothing is lost if it fails. */
export function expect(id) {
  const coming = little(id), one = { coming, until: Date.now() + LASTS };
  coming.catch(() => expected.get(id) === one && expected.delete(id));
  expected.delete(id);
  expected.set(id, one);
  for (const [old, { until }] of expected) if (expected.size > KEEP || until < Date.now()) expected.delete(old);
  return coming;
}

/** What to make a copy of `width` by `height` from: the smaller one when it is enough. */
export async function stored(id, width, height) {
  if (Math.max(width, height) <= SMALL) {
    const one = expected.get(id);
    if (one && one.until > Date.now()) try { return await one.coming; } catch {} // then it is asked for again
    try { return await little(id); } catch (e) { if (e.status !== 404) throw e; }
  }
  return { data: await read(id, id) };
}
