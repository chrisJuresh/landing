import { existsSync, readFileSync } from "node:fs";
import { odds } from "./choose.mjs";

const at = (name) => new URL(`../${name}`, import.meta.url), read = (name) => JSON.parse(readFileSync(at(name)));
export const photos = new Map(read("data/photos.json").map((p) => [p.id, p]));
export const moments = odds([...photos.values()]);
export const sites = read("sites.json");
export const previews = existsSync(at("data/previews.json")) ? read("data/previews.json") : {}; // tools/previews.mjs takes them
export const STORE = process.env.STORE ?? "https://landing-store.vercel.app";
