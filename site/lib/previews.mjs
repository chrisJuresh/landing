// The shapes photographs come in, as windows to see a website through: its preview takes the photograph's place, so it is
// taken in each of them and fills the same frame.
export const WINDOWS = { "3x2": [1200, 800], "4x3": [1200, 900], "3x4": [900, 1200], "2x3": [800, 1200] };

/** Of one website's previews, { shape: file }, the one nearest in shape to the photograph. */
export function fitting(taken, { w, h }) {
  const off = (shape) => Math.abs(Math.log((WINDOWS[shape][0] * h) / (WINDOWS[shape][1] * w)));
  const [shape] = Object.keys(taken ?? {}).filter((s) => WINDOWS[s]).sort((a, b) => off(a) - off(b));
  return shape && taken[shape];
}
