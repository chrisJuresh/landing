// The shapes photographs come in, as windows to see a website through: its preview takes the photograph's place, so it is
// taken in each of them and fills the same frame. Each is about the size the frame has on an ordinary screen, so that a
// website's words are as large as it means them to be, and is taken at TALL pixels, which is what fills a 4K one.
export const WINDOWS = { "3x2": [1260, 840], "4x3": [1120, 840], "3x4": [787.5, 1050], "2x3": [700, 1050] };
export const TALL = 2100, LESS = 2 / 3; // and a smaller copy, for every other screen

/** What is shown of a file: it and its smaller copy, by their widths. */
export const small = (file) => file.replace(/\.webp$/, ".s.webp");
export const widths = (file) => {
  const [w, h] = WINDOWS[file.split(".").at(-3)], full = Math.round((TALL * w) / h);
  return [[small(file), Math.round(full * LESS)], [file, full]];
};

/** Of one website's previews, { shape: file }, the one nearest in shape to the photograph. */
export function fitting(taken, { w, h }) {
  const off = (shape) => Math.abs(Math.log((WINDOWS[shape][0] * h) / (WINDOWS[shape][1] * w)));
  const [shape] = Object.keys(taken ?? {}).filter((s) => WINDOWS[s]).sort((a, b) => off(a) - off(b));
  return shape && taken[shape];
}

const LEVELS = 20, LEAST = 0.0015; // taken twice, the portfolio differs in 0.001 of it, and the others in less

/** The share of a picture that looks different in another, and 0 when it is no more than a page does by itself, or than `least`. */
export async function differ(one, other, least = LEAST) {
  const { default: sharp } = await import("sharp"); // not for the page, which needs only the above
  const [a, b] = await Promise.all([one, other].map((bytes) => sharp(bytes).resize({ width: 450 }).greyscale().raw().toBuffer()));
  if (a.length !== b.length) return 1;
  let off = 0;
  for (let i = 0; i < a.length; i++) off += Math.abs(a[i] - b[i]) > LEVELS;
  return off / a.length > least ? off / a.length : 0;
}
