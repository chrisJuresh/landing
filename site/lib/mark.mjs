// The two hidden patterns every delivered copy carries. `pipeline/trace.py` reads them back and has
// to agree with this file bit for bit, which `test/mark.test.mjs` and `pipeline/attack.py` check.
//
// A lattice of points, STEP apart on the photograph at its canonical size, is each nudged lighter
// or darker by a coin toss only the key can repeat:
//   `site`: the same in every copy. It says the pixels came from here, and averaging many copies
//           together does not remove it.
//   `load`: its signs are flipped, cell by cell, by a code for the second the page was loaded. It
//           says which load a copy came from.
import { derive, stream } from "./keys.mjs";

export const EDGE = 2560; // the canonical long edge
export const STEP = 6;
export const CELL = 13; // lattice points across a cell, so about 80 pixels
export const BITS = 30; // seconds since EPOCH: 34 years of them
export const EPOCH = Date.UTC(2026, 11, 1) / 1000;
export const STRENGTH = { site: 0.42, load: 0.5 };

const DITHER = Float64Array.from({ length: 65536 }, Math.random);

export const canonical = (w, h) => {
  const by = EDGE / Math.max(w, h);
  return [Math.round(w * by), Math.round(h * by)];
};

export function lattice(master, id, w, h, second) {
  const [cw, ch] = canonical(w, h);
  const nx = Math.ceil(cw / STEP), ny = Math.ceil(ch / STEP);
  const mx = Math.ceil(nx / CELL), cells = mx * Math.ceil(ny / CELL);
  const site = stream(derive(master, "site", id), nx * ny);
  const load = stream(derive(master, "load", id), nx * ny);
  const rows = stream(derive(master, "code", id), BITS * cells);
  const code = new Uint8Array(cells);
  for (let b = 0; b < BITS; b++)
    if (Math.floor(second / 2 ** b) % 2) for (let c = 0; c < cells; c++) code[c] ^= rows[b * cells + c] & 1;
  const out = Buffer.alloc(nx * ny);
  for (let y = 0, i = 0; y < ny; y++)
    for (let x = 0; x < nx; x++, i++) {
      const flip = code[Math.floor(y / CELL) * mx + Math.floor(x / CELL)];
      const v = STRENGTH.site * (site[i] & 1 ? 1 : -1) + STRENGTH.load * ((load[i] & 1) ^ flip ? 1 : -1);
      out[i] = Math.round(128 + 100 * v);
    }
  return { nx, ny, cw, ch, points: out };
}

// Adds the patterns to raw RGB in place. Smooth areas get about one level in 255; busy ones, where
// the eye cannot see it, get more.
export function mark(rgb, w, h, points) {
  // Of the whole photograph, not of this copy of it, whose own shape is rounded.
  const { cw, ch } = points;
  // The lattice runs past the edge by a part of a step: enlarge it whole, then cut it to size.
  const pw = Math.round((points.nx * STEP * w) / cw), ph = Math.round((points.ny * STEP * h) / ch);
  const loud = busy(rgb, w, h, points, pw, ph);
  const wave = enlarge(loud, points.nx, points.ny, pw, ph, w, h);
  const held = new Uint8ClampedArray(rgb.buffer, rgb.byteOffset, rgb.length); // keeps to 0 and 255 by itself
  const lift = Float64Array.from({ length: 256 }, (_, v) => (v - 128) * LEVEL);
  for (let y = 0, i = 0, p = 0; y < h; y++) {
    let d = (y * 40503) & 65535; // dithered, so that it is not lost to rounding
    for (let x = 0; x < w; x++, i++, p += 3) {
      const by = Math.floor(lift[wave[i]] + DITHER[d]);
      d = (d + 1) & 65535;
      if (by === 0) continue;
      held[p] += by; held[p + 1] += by; held[p + 2] += by;
    }
  }
  return rgb;
}

// The first `w` by `h` of the lattice made `pw` by `ph`, by cubic interpolation. It lies where sharp, which did this at first
// and took four times as long, puts it: `trace.py` looks there.
function enlarge(from, nx, ny, pw, ph, w, h) {
  const [rows, down] = taps(ny, ph, h), [columns, over] = taps(nx, pw, w);
  const row = new Float32Array(nx), out = new Uint8ClampedArray(w * h);
  for (let y = 0, i = 0; y < h; y++) {
    const [a, b, c, d] = rows.subarray(y * 4, y * 4 + 4).map((at) => at * nx), [p, q, r, s] = down.subarray(y * 4, y * 4 + 4);
    for (let x = 0; x < nx; x++) row[x] = from[a + x] * p + from[b + x] * q + from[c + x] * r + from[d + x] * s;
    for (let x = 0, k = 0; x < w; x++, k += 4, i++)
      out[i] = row[columns[k]] * over[k] + row[columns[k + 1]] * over[k + 1] + row[columns[k + 2]] * over[k + 2] + row[columns[k + 3]] * over[k + 3] - 0.5;
  }
  return out;
}

// For each of the first `count` of `to` places among `n` points: the four points round it, and how much of each.
function taps(n, to, count) {
  const at = new Int32Array(count * 4), share = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const c = (i * n) / to - 0.5, f = Math.floor(c), t = c - f;
    share.set([((2 - t) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((4 - 3 * t) * t + 1) * t / 2, (t - 1) * t * t / 2], i * 4);
    for (let k = 0; k < 4; k++) at[i * 4 + k] = Math.min(n - 1, Math.max(0, f - 1 + k));
  }
  return [at, share];
}

// The lattice's points, each made as strong as there is something going on round it to hide it: from
// 7 (a clear sky) to 36. One part in 127 of the result is LEVEL of the picture's 255.
const LEVEL = (100 * 36 * 0.0008) / 127;

function busy(rgb, w, h, { nx, ny, points }, pw, ph) {
  const sum = new Float64Array(nx * ny), square = new Float64Array(nx * ny), n = new Uint32Array(nx * ny);
  const column = Uint32Array.from({ length: w }, (_, x) => Math.floor((x * nx) / pw));
  for (let y = 0; y < h; y += 2)
    for (let x = 0, p = y * w * 3, r = Math.floor((y * ny) / ph) * nx; x < w; x += 2, p += 6) {
      const v = 0.3 * rgb[p] + 0.6 * rgb[p + 1] + 0.1 * rgb[p + 2], i = r + column[x];
      sum[i] += v; square[i] += v * v; n[i]++;
    }
  const out = Buffer.alloc(nx * ny, 128);
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      let s = 0, q = 0, c = 0; // over the point and those beside it, so that it is never loud at the edge of a sky
      for (let v = Math.max(0, y - 1); v <= Math.min(ny - 1, y + 1); v++)
        for (let u = Math.max(0, x - 1), i = v * nx + u; u <= Math.min(nx - 1, x + 1); u++, i++) { s += sum[i]; q += square[i]; c += n[i]; }
      if (!c) continue;
      const spread = Math.sqrt(Math.max(0, q / c - (s / c) ** 2)), i = y * nx + x;
      out[i] = Math.round(128 + ((points[i] - 128) / 100) * (Math.min(36, 7 + 2.2 * spread) / 36) * 127);
    }
  return out;
}
