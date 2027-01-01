// Marks one picture as the server would, for the attack tests: node tools/stamp.mjs in out id second width [w h]
// With the photograph's own size, `in` is the smaller copy stored and it is made as for a phone.
import { readFileSync, writeFileSync } from "node:fs";
import { deliver } from "../lib/deliver.mjs";
const [, , from, to, id, second, width, w, h] = process.argv;
const master = Buffer.from(process.env.LANDING_KEY, "base64");
const began = performance.now();
const made = await deliver({ data: readFileSync(from) }, { master, id, second: +second, width: +width, seed: null, ...(w && { full: { w: +w, h: +h } }) });
writeFileSync(to, made.bytes);
console.log(JSON.stringify({ width: made.width, height: made.height, kB: Math.round(made.bytes.length / 1000), ms: Math.round(performance.now() - began) }));
