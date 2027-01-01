import { readFileSync } from "node:fs";
import { odds } from "./choose.mjs";

const read = (name) => JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url)));
export const photos = new Map(read("data/photos.json").map((p) => [p.id, p]));
export const moments = odds([...photos.values()]);
export const sites = read("sites.json");
export const STORE = process.env.STORE ?? "https://landing-store.vercel.app";
