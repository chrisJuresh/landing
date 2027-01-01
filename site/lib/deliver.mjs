// One photograph, made for one page load: sized to the screen, marked, scrambled and saved as JPEG.
import sharp from "sharp";
import { lattice, mark } from "./mark.mjs";
import { plan, TILE } from "./shuffle.mjs";

export const LEAST = 320, MOST = 2560;
// Full colour, always: at half of it the tiles, which lie beside strangers, bleed into each other and leave a grid.
const QUALITY = [91, 86, 80, 70];
const HEAVIEST = 4_200_000; // Vercel cuts an answer off at 4.5 MB

/** The size a copy is made at when one of this width is asked for. */
export function sized(width, { w: fw, h: fh }) {
  const w = Math.min(fw, Math.max(LEAST, Math.round(width)));
  return { w, h: Math.round((fh * w) / fw) };
}

// `from` is a file, or one already decoded and its `raw` size. `seed` null leaves the picture whole, for the tests. `full` is
// the photograph's own size, when `from` is the smaller copy.
export async function deliver({ data, raw }, { master, id, second, width, seed, full }) {
  const picture = sharp(data, raw && { raw });
  const { w: fw, h: fh } = full ?? await picture.metadata().then(({ width: w, height: h }) => ({ w, h }));
  const { w, h } = sized(width, { w: fw, h: fh });
  const rgb = await picture.resize(w, h, { fit: "fill", kernel: "lanczos3" }).removeAlpha().toColourspace("srgb").raw().toBuffer();
  await mark(rgb, w, h, lattice(master, id, fw, fh, second));
  const across = Math.ceil(w / TILE), down = Math.ceil(h / TILE);
  const [pixels, pw, ph] = seed ? [scramble(rgb, w, h, across, down, plan(seed, across * down)), across * TILE, down * TILE] : [rgb, w, h];
  let bytes;
  for (const quality of QUALITY) {
    bytes = await sharp(pixels, { raw: { width: pw, height: ph, channels: 3 } })
      .jpeg({ quality, chromaSubsampling: "4:4:4", optimiseCoding: true }).toBuffer();
    if (bytes.length <= HEAVIEST) break;
  }
  return { bytes, width: w, height: h };
}

function scramble(rgb, w, h, across, down, { place, turn }) {
  const out = Buffer.allocUnsafe(across * down * TILE * TILE * 3), line = across * TILE * 3;
  for (let tile = 0; tile < place.length; tile++) {
    const fx = (tile % across) * TILE, fy = Math.floor(tile / across) * TILE;
    const tx = (place[tile] % across) * TILE, ty = Math.floor(place[tile] / across) * TILE;
    const mirrored = turn[tile] & 1, over = turn[tile] & 2, negative = turn[tile] & 4 ? 255 : 0;
    for (let y = 0; y < TILE; y++) {
      const row = Math.min(h - 1, fy + (over ? TILE - 1 - y : y)) * w;
      let o = (ty + y) * line + tx * 3;
      for (let x = 0; x < TILE; x++, o += 3) {
        const p = (row + Math.min(w - 1, fx + (mirrored ? TILE - 1 - x : x))) * 3; // past the edge, the edge again
        out[o] = rgb[p] ^ negative; out[o + 1] = rgb[p + 1] ^ negative; out[o + 2] = rgb[p + 2] ^ negative;
      }
    }
  }
  return out;
}
