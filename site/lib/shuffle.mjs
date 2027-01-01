// The same shuffle on both sides: the server cuts the picture up with it and the page puts it back.
// Plain functions with nothing imported, because the page carries a copy of them.
export const TILE = 64; // a multiple of 16, so that JPEG's blocks and its colour never straddle two tiles

export function plan(seed, tiles) {
  // sfc32 over the seed's first sixteen bytes
  let [a, b, c, d] = [0, 4, 8, 12].map((i) => (seed[i] | (seed[i + 1] << 8) | (seed[i + 2] << 16) | (seed[i + 3] << 24)) | 0);
  const next = () => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0;
    return t >>> 0;
  };
  for (let i = 0; i < 16; i++) next();
  const place = Array.from({ length: tiles }, (_, i) => i);
  for (let i = tiles - 1; i > 0; i--) { const j = next() % (i + 1); [place[i], place[j]] = [place[j], place[i]]; }
  // place[i]: where in the scrambled picture tile i of the photograph went; turn[i]: 1 mirrored, 2 upside down, 4 negative
  return { place, turn: Array.from({ length: tiles }, () => next() & 7) };
}
