// The shapes photographs come in, as windows to see a website through: its preview takes the photograph's place, so it is
// taken in each of them and fills the same frame.
export const WINDOWS = { "3x2": [1200, 800], "4x3": [1200, 900], "3x4": [900, 1200], "2x3": [800, 1200] };

/** Of one website's previews, { shape: file }, the one nearest in shape to the photograph. */
export function fitting(taken, { w, h }) {
  const off = (shape) => Math.abs(Math.log((WINDOWS[shape][0] * h) / (WINDOWS[shape][1] * w)));
  const [shape] = Object.keys(taken ?? {}).filter((s) => WINDOWS[s]).sort((a, b) => off(a) - off(b));
  return shape && taken[shape];
}

const LEVELS = 20, LEAST = 0.0015; // taken twice, the portfolio differs in 0.001 of it, and the others in less

/** The share of a picture that looks different in another, and 0 when it is no more than a page does by itself. */
export async function differ(one, other) {
  const { default: sharp } = await import("sharp"); // not for the page, which needs only the above
  const [a, b] = await Promise.all([one, other].map((bytes) => sharp(bytes).resize({ width: 450 }).greyscale().raw().toBuffer()));
  if (a.length !== b.length) return 1;
  let off = 0;
  for (let i = 0; i < a.length; i++) off += Math.abs(a[i] - b[i]) > LEVELS;
  return off / a.length > LEAST ? off / a.length : 0;
}
