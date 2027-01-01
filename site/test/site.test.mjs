import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import test from "node:test";
import sharp from "sharp";
import { choose, odds, several, SHAPES } from "../lib/choose.mjs";
import { deliver } from "../lib/deliver.mjs";
import { derive, open, seal } from "../lib/keys.mjs";
import { lattice, mark } from "../lib/mark.mjs";
import { address, page, tall } from "../lib/page.mjs";
import { differ, fitting } from "../lib/previews.mjs";
import { plan, TILE } from "../lib/shuffle.mjs";
import { body, greet } from "../lib/from.mjs";
import { begin, LASTS, resume } from "../lib/view.mjs";
import { SMALL } from "../lib/stored.mjs";

const master = randomBytes(32), id = "a".repeat(32);

async function made(w, h) { // not a photograph: slopes, with some detail
  const rgb = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = (y * w + x) * 3;
    rgb[p] = (x * 255) / w; rgb[p + 1] = (y * 255) / h; rgb[p + 2] = 128 + 60 * Math.sin(x / 9) * Math.sin(y / 7);
  }
  return sharp(rgb, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
}
const pixels = (bytes) => sharp(bytes).raw().toBuffer({ resolveWithObject: true });

for (const [w, h, width] of [[900, 600, 700], [600, 901, 333], [640, 512, 640]])
  test(`${w}×${h} at ${width} goes back together as it was`, async () => {
    const stored = await made(w, h), seed = randomBytes(32), about = { master, id, second: 12345, width };
    const whole = await deliver({ data: stored }, { ...about, seed: null }), mixed = await deliver({ data: stored }, { ...about, seed });
    const a = await pixels(whole.bytes), b = await pixels(mixed.bytes), [W, H] = [mixed.width, mixed.height];
    const across = Math.ceil(W / TILE), { place, turn } = plan(seed, across * Math.ceil(H / TILE));
    let off = 0, straight = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const tile = Math.floor(y / TILE) * across + Math.floor(x / TILE), to = place[tile];
      const tx = turn[tile] & 1 ? TILE - 1 - (x % TILE) : x % TILE, ty = turn[tile] & 2 ? TILE - 1 - (y % TILE) : y % TILE;
      const p = ((Math.floor(to / across) * TILE + ty) * b.info.width + (to % across) * TILE + tx) * 3, q = (y * W + x) * 3;
      off += Math.abs((turn[tile] & 4 ? 255 - b.data[p] : b.data[p]) - a.data[q]);
      straight += Math.abs(b.data[(y * b.info.width + x) * 3] - a.data[q]);
    }
    assert.ok(off / (W * H) < 1.2, `${off / (W * H)} levels off`);
    assert.ok(straight / (W * H) > 30, "it was not scrambled");
  });

test("two loads differ in their pattern and one load does not", () => {
  const at = (second) => lattice(master, id, 1600, 1067, second).points;
  assert.deepEqual(at(5), at(5));
  const other = at(6);
  assert.ok(at(5).reduce((n, v, i) => n + (v !== other[i]), 0) > 1000);
});

test("a copy can be marked at any width", async () => {
  for (const [fw, fh] of [[2560, 1920], [2560, 1440], [1920, 2560], [2560, 1707]]) {
    const points = lattice(master, id, fw, fh, 5);
    for (let w = 320; w < 900; w += 11) { const h = Math.round((fh * w) / fw); await mark(Buffer.alloc(w * h * 3, 120), w, h, points); }
  }
});

test("several are of the shape asked for, from as many moments, and fewer when there are no more", () => {
  const list = Array.from({ length: 300 }, (_, i) => ({ id: `p${i}`, moment: i >> 2, score: i % 3, w: [900, 600, 2000, 600][i % 4], h: [600, 900, 600, 600][i % 4] }));
  for (const [name, [least, most]] of Object.entries(SHAPES)) {
    const got = several(odds(list), SHAPES[name], 6);
    assert.equal(new Set(got.map((p) => p.moment)).size, 6);
    assert.ok(got.every((p) => p.w / p.h >= least && p.w / p.h <= most));
  }
  assert.equal(several(odds(list.slice(0, 8)), SHAPES.wide, 6).length, 2);
  assert.deepEqual(several([], SHAPES.wide, 6), []);
});

test("photographs of one load share its seed and its second, and each view opens its own", () => {
  const load = begin(master, "first"), next = resume(master, begin(master, "second", load).view);
  assert.deepEqual([next.id, next.second, next.seed], ["second", load.second, load.seed]);
});

test("only this page and the two named may ask", () => {
  const ask = (method, headers) => { let status; const got = greet({ method, headers }, { writeHead(s) { status = s; return this; }, end() {} }); return status ?? got["access-control-allow-origin"] ?? "same"; };
  assert.equal(ask("POST", { "sec-fetch-site": "same-origin", origin: "https://chrisj.uk" }), "same");
  assert.equal(ask("POST", { "sec-fetch-site": "same-site", origin: "https://photo.chrisj.uk" }), "https://photo.chrisj.uk");
  assert.equal(ask("OPTIONS", { origin: "https://gallery.chrisj.uk" }), 204);
  for (const origin of ["https://evil.example", "http://photo.chrisj.uk", "https://photo.chrisj.uk.evil.example", "https://cs2.chrisj.uk", "null"]) assert.equal(ask("POST", { host: "chrisj.uk", origin }), 403);
  assert.equal(ask("GET", { "sec-fetch-site": "same-origin" }), 405);
});

test("a demo goes under its site, and is not there until it is listed", () => {
  const items = (sites) => page({ photo: { field: "#000", ink: "#fff", accent: "#f00", w: 3, h: 2 }, sites }).match(/<li>.*?<\/li>/gs);
  const [cs2, films, photo, ...more] = items(["cs2", "demo.films", "films", "photo"]);
  assert.equal(more.length, 0);
  assert.doesNotMatch(cs2, /demo/);
  assert.match(films, /href="https:\/\/films\.chrisj\.uk\/".*href="https:\/\/demo\.films\.chrisj\.uk\/"/s);
  assert.match(photo, /href="https:\/\/photo\.chrisj\.uk\/"/);
  assert.doesNotMatch(photo, /demo/); // it is not in sites.json, so nothing says there is one
  assert.match(items(["photo", "demo.photo"])[0], /href="https:\/\/demo\.photo\.chrisj\.uk\/"/);
  assert.match(items(["demo.films"])[0], /href="https:\/\/demo\.films\.chrisj\.uk\/"/); // its site gone, it is still listed
});

test("a preview takes the photograph's place for its own site, and one with none leaves the photograph", () => {
  const colours = { field: "#000", ink: "#fff", accent: "#f00" }, previews = { "/portfolio": { "3x2": "a.3x2.1.webp" }, which: { "3x2": "w.3x2.1.webp", "3x4": "u.3x4.1.webp" } };
  const html = page({ photo: { ...colours, w: 3, h: 4 }, sites: ["/portfolio", "new", "which"], previews, from: "https://p.example", view: "v", seed: randomBytes(32), store: "https://store.example" });
  const frame = html.match(/<div class="frame".*<\/div>/)[0];
  assert.deepEqual([...frame.matchAll(/id="(p\d)" data-site="[^"]+" srcset="([^"]+)"/g)].map((m) => m.slice(1)),
    [["p0", "https://p.example/a.3x2.1.s.webp 2100w, https://p.example/a.3x2.1.webp 3150w"], ["p1", "https://p.example/u.3x4.1.s.webp 1050w, https://p.example/u.3x4.1.webp 1575w"]]);
  assert.match(html, /a\[href="https:\/\/which\.chrisj\.uk\/"\]:hover\) #p1 /);
  assert.doesNotMatch(html, /new\.chrisj\.uk\/"\]/);
  assert.equal(html.match(/<li>/g).length, 3);
});

test("swiping goes through the websites as they are listed, each demo after its site", () => {
  const sites = ["/portfolio", "cs2", "demo.films", "films", "which"], previews = Object.fromEntries(sites.map((name) => [name, { "3x2": "a.3x2.1.webp" }]));
  const html = page({ photo: { field: "#000", ink: "#fff", accent: "#f00", w: 3, h: 2 }, sites, previews, from: "", view: "v", seed: randomBytes(32), store: "" });
  const order = [...html.matchAll(/data-site="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(order, ["/portfolio", "cs2", "films", "demo.films", "which"].map(address));
  assert.deepEqual(order, [...html.match(/<nav.*<\/nav>/s)[0].matchAll(/href="([^"]+)"/g)].map((m) => m[1]));
});

test("the preview is the one nearest in shape", () => {
  const all = { "3x2": 1, "4x3": 2, "3x4": 3, "2x3": 4 };
  for (const [w, h, shape] of [[2560, 1707, 1], [2560, 1920, 2], [1920, 2560, 3], [1707, 2560, 4], [900, 1800, 4]]) assert.equal(fitting(all, { w, h }), shape);
  assert.equal(fitting(undefined, { w: 3, h: 2 }), undefined);
});

test("a picture counts as different only when more of it is than a page changes by itself", async () => {
  const at = (size) => sharp({ create: { width: 900, height: 600, channels: 3, background: "#123" } })
    .composite(size ? [{ input: { create: { width: size, height: size, channels: 3, background: "#fff" } }, left: 90, top: 90 }] : []).webp().toBuffer();
  const plain = await at(0);
  assert.equal(await differ(plain, plain), 0);
  assert.equal(await differ(plain, await at(12)), 0);
  assert.ok(await differ(plain, await at(60)) > 0);
  assert.ok(await differ(plain, await at(12), 0) > 0, "on a card drawn here, anything counts");
});

test("a view comes back as it went, and not when changed, forged or old", () => {
  const { view, seed } = begin(master, id);
  assert.equal(resume(master, view).id, id);
  assert.deepEqual(resume(master, view).seed, seed);
  assert.equal(resume(master, view).stale, false);
  assert.equal(resume(master, view, Date.now() + (LASTS + 5) * 1000).stale, true);
  assert.equal(resume(master, view.slice(0, -2) + (view.endsWith("AA") ? "BB" : "AA")), null);
  assert.equal(resume(randomBytes(32), view), null);
  for (const bad of [undefined, 5, "", "x".repeat(500), {}]) assert.equal(resume(master, bad), null);
});

test("what is sealed opens with its own key alone", () => {
  const key = randomBytes(32), text = Buffer.from("a photograph");
  assert.deepEqual(open(key, seal(key, text)), text);
  assert.throws(() => open(randomBytes(32), seal(key, text)));
});

test("every photograph can come up, better moments oftener, and a long burst not oftener for its length", () => {
  const photos = [{ id: "good", moment: 0, score: 3 }, { id: "plain", moment: 1, score: 0 }, ...Array.from({ length: 40 }, (_, i) => ({ id: `burst${i}`, moment: 2, score: 0 }))];
  const seen = {}, moments = odds(photos);
  for (let i = 0; i < 60000; i++) { const p = choose(moments); seen[p.id] = (seen[p.id] ?? 0) + 1; }
  assert.equal(Object.keys(seen).length, photos.length);
  assert.ok(seen.good > 10 * seen.plain);
  const burst = Object.entries(seen).reduce((n, [k, v]) => n + (k.startsWith("burst") ? v : 0), 0);
  assert.ok(Math.abs(burst / seen.plain - 1) < 0.2);
});

test("the height of the list counts a demo with its site, and not again", () => {
  assert.equal(Number(tall(["cs2", "rcr"], 1.5)), 3);
  assert.equal(Number(tall(["cs2", "films"], 1.5)), 3);
  assert.ok(Math.abs(tall(["demo.films", "films"], 1.5) - (0.44 + 1.16 * 1.6897)) < 0.001);
});

test("everybody gets the previews, also those who come while they are being asked for, and the last ones stay if there is no answer", async (t) => {
  const { previews } = await import("../lib/photos.mjs"), list = { cs2: { "3x2": "a.webp" } };
  const asked = t.mock.method(globalThis, "fetch", () => new Promise((done) => setTimeout(() => done(Response.json(list)), 20)));
  assert.deepEqual(await Promise.all([previews(0), previews(1), previews(2)]), [list, list, list]);
  assert.equal(asked.mock.callCount(), 1);
  asked.mock.mockImplementation(() => Promise.reject(new Error("away")));
  assert.deepEqual(await previews(3_600_000), list);
  assert.equal(asked.mock.callCount(), 2);
});

test("a copy made from the smaller one stored has the same size and the same marks as one made from the whole", async () => {
  const w = 2560, h = 1920, about = { master, id, second: 1000, width: 900, seed: null };
  const whole = await sharp({ create: { width: w, height: h, channels: 3, background: "#777" } }).jpeg({ quality: 95 }).toBuffer();
  const little = await sharp(whole).resize(SMALL, SMALL, { fit: "inside" }).jpeg({ quality: 93 }).toBuffer();
  const [one, other, bare] = await Promise.all([deliver({ data: whole }, about), deliver({ data: little }, { ...about, full: { w, h } }), deliver({ data: little }, { ...about, id: "another", full: { w, h } })]);
  assert.deepEqual([other.width, other.height], [one.width, one.height]);
  const [a, b, c] = await Promise.all([one, other, bare].map(async ({ bytes }) => [...await sharp(bytes).greyscale().raw().toBuffer()].map((v) => v - 119)));
  const like = (p, q) => p.reduce((sum, v, i) => sum + v * q[i], 0) / Math.sqrt(p.reduce((sum, v) => sum + v * v, 0) * q.reduce((sum, v) => sum + v * v, 0));
  assert.ok(like(a, b) > 0.4, `alike: ${like(a, b)}`);
  assert.ok(Math.abs(like(a, c)) < 0.2, `another's: ${like(a, c)}`);
});

test("what is asked is understood however a browser sends it", async () => {
  const parts = (text) => ({ async *[Symbol.asyncIterator]() { yield text; } });
  for (const request of [{ body: { a: 1 } }, { body: '{"a":1}' }, parts('{"a":1}')]) assert.deepEqual(await body(request), { a: 1 });
  await assert.rejects(body({ body: "no" }));
});

test("one address answers for the page, a photograph and several, and the photograph is made from what was started on", async (t) => {
  process.env.LANDING_KEY = master.toString("base64");
  const { default: answer } = await import("../api/index.js"), { expect } = await import("../lib/stored.mjs"), { photos } = await import("../lib/photos.mjs");
  const [photo] = photos.values(), picture = await sharp({ create: { width: 1200, height: Math.round((1200 * photo.h) / photo.w), channels: 3, background: "#777" } }).resize(SMALL, SMALL, { fit: "inside" }).jpeg().toBuffer();
  let fetched = [];
  t.mock.method(globalThis, "fetch", async (url) => { fetched.push(String(url)); const id = /\/s\/(\w+)/.exec(url)?.[1]; return id ? new Response(seal(derive(master, "photo", id), picture)) : new Response("{}"); });
  const ask = async (method, sent, headers = { "sec-fetch-site": "same-origin" }) => {
    const said = {}, request = { method, url: "/", headers, async *[Symbol.asyncIterator]() { yield JSON.stringify(sent); } };
    await answer(request, { writeHead(status, more) { Object.assign(said, { status, headers: more }); return this; }, end(bytes) { said.bytes = bytes; } });
    return said;
  };
  const home = await ask("GET");
  assert.equal(home.status, 200);
  assert.match(home.bytes, /^<!doctype html>/i);
  await expect(photo.id);
  fetched = [];
  const load = begin(master, photo.id), made = await ask("POST", { view: load.view, width: 600 });
  assert.equal(made.status, 200);
  assert.deepEqual(fetched, [], "it was fetched already");
  assert.equal((await sharp(open(createHash("sha256").update(load.seed).digest(), made.bytes)).metadata()).format, "jpeg");
  assert.equal(JSON.parse((await ask("POST", { upright: 2 })).bytes).photos.length, 2);
  assert.equal((await ask("POST", { view: "nonsense", width: 600 })).status, 400);
  assert.equal((await ask("POST", {})).status, 400);
  for (const [across, high] of [[824, 1812], [1920, 1080], [5120, 2880], [200, 150]]) {
    const filled = await ask("POST", { fill: [across, high] }), load = JSON.parse(filled.headers["x-load"]), [w, h] = filled.headers["x-size"].split("x").map(Number);
    assert.equal(filled.status, 200);
    assert.equal(load.w > load.h, across > high, "of the window's shape");
    assert.ok(Math.max(w, h) <= SMALL, "from the copy that comes quickly");
    const { width, height } = await sharp(open(createHash("sha256").update(Buffer.from(load.seed, "base64")).digest(), filled.bytes)).metadata();
    assert.deepEqual([width, height], [w, h].map((side) => Math.ceil(side / TILE) * TILE), "the size it was said to be");
    const again = await ask("POST", { view: load.view, width: 900 });
    assert.equal(again.headers["x-size"], `900x${Math.round((900 * load.h) / load.w)}`, "and by its view at another");
  }
  for (const fill of [[1], [0, 5], ["a", 2], 7, [1, null]]) assert.equal((await ask("POST", { fill })).status, 400);
  assert.equal((await ask("POST", { fill: [800, 600] }, { origin: "https://elsewhere.example", "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await ask("POST", { view: load.view, width: 600 }, { origin: "https://elsewhere.example", "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await ask("OPTIONS", null, { origin: "https://photo.chrisj.uk", "sec-fetch-site": "cross-site" })).status, 204);
});
