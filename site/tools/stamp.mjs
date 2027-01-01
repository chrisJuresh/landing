// Marks one picture as the server would, for the attack tests: node tools/stamp.mjs in out id second width
import { readFileSync, writeFileSync } from "node:fs";
import { deliver } from "../lib/deliver.mjs";
const [, , from, to, id, second, width] = process.argv;
const master = Buffer.from(process.env.LANDING_KEY, "base64");
const began = performance.now();
const made = await deliver(readFileSync(from), { master, id, second: +second, width: +width, seed: null });
writeFileSync(to, made.bytes);
console.log(JSON.stringify({ width: made.width, height: made.height, kB: Math.round(made.bytes.length / 1000), ms: Math.round(performance.now() - began) }));
