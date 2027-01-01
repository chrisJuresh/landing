// Which photograph: any of them, the better ones oftener. A moment is picked first, so that forty
// frames of one sunset are not forty times as likely as a single good one, and then one of its frames.
import { randomInt } from "node:crypto";

const chance = () => randomInt(2 ** 47) / 2 ** 47;

export function odds(photos) {
  const moments = new Map();
  for (const p of photos) moments.set(p.moment, [...(moments.get(p.moment) ?? []), p]);
  return [...moments.values()].map((of) => ({ of, weight: Math.exp(Math.max(...of.map((p) => p.score))) }));
}

const pick = (list, weight, at = chance()) => {
  let left = at * list.reduce((sum, one) => sum + weight(one), 0);
  return list.find((one) => (left -= weight(one)) < 0) ?? list.at(-1);
};

export const choose = (moments) => pick(pick(moments, (m) => m.weight).of, (p) => Math.exp(2 * p.score));

export const SHAPES = { wide: [1.28, 1.8], upright: [0.55, 0.85] }; // width over height

/** Up to `count` of a shape, in the order they were drawn, no two of them from one moment. */
export function several(moments, [least, most], count) {
  const left = odds(moments.flatMap((m) => m.of).filter((p) => p.w / p.h >= least && p.w / p.h <= most)), out = [];
  while (out.length < count && left.length) {
    const moment = pick(left, (m) => m.weight);
    left.splice(left.indexOf(moment), 1);
    out.push(pick(moment.of, (p) => Math.exp(2 * p.score)));
  }
  return out;
}
