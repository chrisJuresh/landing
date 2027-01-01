// Takes the pictures of each website that the page shows, in place of the photograph, when its name is pointed at:
// npm run previews [name ...]. GitHub does it every hour (.github/workflows/previews.yml), so that they look as the
// websites do. Chrome takes them, with no window and nobody signed in. One that looks as it did is left alone, and if all
// of them do nothing is published. Some have photographs in them, so they are not in git: previews/ has them, and a list.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { address } from "../lib/page.mjs";
import { differ, LESS, small, TALL, WINDOWS } from "../lib/previews.mjs";

const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const AT_ONCE = 4, LEAST = 4000, QUIET = 1500, ENDLESS = 5000, LONGEST = 20000;
const here = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const sites = JSON.parse(readFileSync(here("sites.json"))), FOLDER = here("previews"), LIST = join(FOLDER, "previews.json");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const encode = (image, quality = 84) => image.webp({ quality, smartSubsample: true }).toBuffer();

// What the owner wants shown of a website, where that is not its first page as anybody finds it.
const SHOWN = {
  // the real one is behind a sign-in; what stands under the demo's banner moves up with it gone
  films: { url: address("demo.films"),
    css: ".topstrip { display: none !important; } .sidebar { top: 0 !important; height: 100vh !important; } .results-bar { top: 0 !important; }" },
  // its map fades in, which takes a machine with no graphics card longer than anybody waits: at once, then, and with its labels up
  cs2: { still: true, ready: `[...document.querySelectorAll("#labels > *")].some((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }))` },
  rcr: { press: "Explore the demo", until: "/protected/" }, // its tasks, where the demo begins
  photo: { pictures: portfolioClip },
  which: { html: privately("Private\narchive") },
};

// The photos app as the portfolio is showing it now: from the same filming, laid out for each shape so that none of it is cut off at the sides.
async function portfolioClip() {
  const get = async (url) => {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
    return answer;
  };
  const clip = /\/portfolio\/video\/photos-grid\.webp(\?v=\w+)?/.exec(await (await get(address("/portfolio"))).text());
  if (!clip) throw new Error("the portfolio no longer shows photos-grid.webp: see what it shows instead");
  const poster = async (name) => Buffer.from(await (await get(new URL(clip[0].replace("photos-grid", `${name}-4k`), address("/portfolio")))).arrayBuffer());
  const made = {};
  for (const [shape, [w, h]] of Object.entries(WINDOWS)) { // a wide one is there in its own shape; an upright one is the top of the phone's
    const from = sharp(await poster(w > h ? `photos-${shape}` : "photos-phone")), { width, height } = await from.metadata();
    const top = w > h ? 0 : Math.round(width * 0.13); // less the room that leaves for the camera
    made[shape] = await encode(from.extract({ left: 0, top, width, height: height - top }).resize(Math.round((TALL * w) / h), TALL, { fit: "cover", position: "top" }));
  }
  return made;
}

// The words, set as large as a cover's, and a lock as tall as both lines, in strokes as wide as a letter's.
function privately(words) {
  const font = readFileSync(here("public/names.woff2")).toString("base64");
  return `<!doctype html><style>
@font-face { font-family: Names; src: url(data:font/woff2;base64,${font}) format("woff2"); font-weight: 400 600; font-stretch: 75% 125%; }
body { box-sizing: border-box; margin: 0; height: 100vh; padding: 7.5vmin; display: flex; align-items: end; justify-content: space-between; background: #efebe2; color: #1d1c1a; font: 500 17vmin/.92 Names; }
p { margin: 0 0 0 -.04em; letter-spacing: -.035em; white-space: pre-line; }
svg { flex: none; width: 1.08em; height: 1.66em; margin-bottom: .075em; fill: none; stroke: currentColor; stroke-width: 9.5; }
</style><p>${words}</p><svg viewBox="0 -3 108 166"><rect x="4.75" y="76.75" width="98.5" height="81.5" rx="13"/><path d="M22 76.75V33.75a32 32 0 0 1 64 0v43"/><g fill="currentColor" stroke="none"><circle cx="54" cy="110" r="10"/><path d="M50.6 112h6.8l3.4 21.5h-13.6z"/></g></svg>`;
}

async function chrome(profile) {
  const child = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const at = await new Promise((done, fail) => {
    let said = "";
    child.stderr.on("data", (d) => { const m = /ws:\/\/\S+/.exec((said += d)); if (m) done(m[0]); });
    child.on("error", fail);
    child.on("exit", () => fail(new Error(`Chrome stopped: ${said.slice(-500)}`)));
  });
  const socket = new WebSocket(at), waiting = new Map(), heard = new Set();
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (!m.id) return heard.forEach((f) => f(m));
    const { done, fail } = waiting.get(m.id);
    waiting.delete(m.id);
    m.error ? fail(new Error(m.error.message)) : done(m.result);
  };
  let last = 0;
  const send = (method, params = {}, sessionId) => new Promise((done, fail) => {
    waiting.set(++last, { done, fail });
    socket.send(JSON.stringify({ id: last, method, params, sessionId }));
  });
  const gone = new Promise((done) => child.on("exit", done));
  return { send, heard, close: () => (send("Browser.close").catch(() => {}), gone) };
}

async function take({ send, heard }, name) {
  const { url = address(name), css, press, until, still, ready, pictures: made, html } = SHOWN[name] ?? {};
  if (made) return made();
  // Each has its own window, as a tab behind another would stop drawing, and its own cookies.
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: "about:blank", newWindow: true, browserContextId });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const tab = (method, params) => send(method, params, sessionId);
  const run = async (expression) => (await tab("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
  const coming = new Map(), pictures = {};
  let status, loaded = false, heardAt = 0;
  const hear = (m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === "Network.responseReceived" && m.params.type === "Document" && m.params.frameId === targetId) status = m.params.response.status;
    if (m.method === "Page.loadEventFired") loaded = true;
    if (m.method === "Network.requestWillBeSent") coming.set(m.params.requestId, Date.now());
    else if (m.method === "Network.loadingFinished" || m.method === "Network.loadingFailed") coming.delete(m.params.requestId);
    else return;
    heardAt = Date.now();
  };
  const fetching = () => [...coming.values()].some((since) => Date.now() - since < ENDLESS); // a video or a stream goes on for good
  const look = ([width, height]) => tab("Emulation.setDeviceMetricsOverride", { width: Math.round(width), height, deviceScaleFactor: TALL / height, mobile: false });
  // Until it has loaded, fetched what it goes on to ask for, and had a moment to draw it; a page that never rests is taken as it is.
  const rest = async (least) => {
    const began = Date.now(), age = () => Date.now() - began;
    while (age() < LONGEST && !(loaded && age() > least && !fetching() && Date.now() - heardAt > QUIET)) await wait(200);
  };
  try {
    await Promise.all([tab("Page.enable"), tab("Network.enable"), tab("Emulation.setFocusEmulationEnabled", { enabled: true }),
      tab("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }, ...(still ? [{ name: "prefers-reduced-motion", value: "reduce" }] : [])] })]); // whatever the computer is set to
    heard.add(hear);
    await look(Object.values(WINDOWS)[0]);
    if (html) {
      await tab("Page.setDocumentContent", { frameId: targetId, html });
      await run("document.fonts.ready.then(() => 1)");
    } else {
      const { errorText } = await tab("Page.navigate", { url });
      if (errorText) throw new Error(errorText);
      await rest(LEAST);
      if (status !== 200) throw new Error(`answered ${status}`);
      if (css) await run(`document.head.append(Object.assign(document.createElement("style"), { textContent: ${JSON.stringify(css)} }))`);
      if (press) {
        await run(`[...document.querySelectorAll("a, button")].find((e) => e.textContent.trim() === ${JSON.stringify(press)})?.click()`);
        await rest(QUIET);
        if (!(await run("location.pathname")).startsWith(until)) throw new Error(`"${press}" did not lead to ${until}`);
      }
    }
    for (const [shape, size] of Object.entries(WINDOWS)) {
      await look(size);
      await (html ? wait(300) : rest(QUIET)); // what the new shape brings into view is fetched and drawn too
      for (const began = Date.now(); ready && !(await run(ready)); await wait(200)) if (Date.now() - began > LONGEST * 2) throw new Error("what is to be seen in it never came");
      if (ready) await run("new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 500))))"); // and drawn in this shape
      const { data } = await tab("Page.captureScreenshot", { format: "png" });
      const image = sharp(Buffer.from(data, "base64"));
      if (!html && (await image.stats()).channels.every(({ stdev }) => stdev < 2)) throw new Error("it came out blank");
      pictures[shape] = await encode(image);
    }
  } finally {
    heard.delete(hear);
    await send("Target.disposeBrowserContext", { browserContextId });
  }
  return pictures;
}

const asked = process.argv.slice(2).map((word) => { // "portfolio" will do for "/portfolio", which Git Bash would take for a file
  const name = sites.find((s) => s === word || s === `/${word}`);
  if (!name) throw new Error(`not in sites.json: ${word}`);
  return name;
});
mkdirSync(FOLDER, { recursive: true });
if (process.env.PUBLISHED) { // those that are published now, where there are none yet to compare with
  const get = (file) => fetch(`${process.env.PUBLISHED}/${file}`);
  const list = await get("previews.json");
  if (list.ok) {
    const files = await list.json();
    await Promise.all(Object.values(files).flatMap(Object.values).flatMap((file) => [file, small(file)]).map(async (file) => {
      if (!/^[\w.-]+\.webp$/.test(file)) throw new Error(`not a preview: ${file}`);
      const answer = await get(file);
      if (answer.ok) writeFileSync(join(FOLDER, file), Buffer.from(await answer.arrayBuffer()));
    }));
    writeFileSync(LIST, JSON.stringify(files));
  } else if (list.status !== 404) throw new Error(`the published list answered ${list.status}`);
}
const before = existsSync(LIST) ? JSON.parse(readFileSync(LIST)) : {}, now = {};
const profile = mkdtempSync(join(tmpdir(), "previews-")), browser = await chrome(profile);
let taken = 0;
try {
  for (const name of sites) if (before[name]) now[name] = before[name]; // stays if this one is not asked for, or cannot be had
  const all = asked.length ? asked : sites, alone = (name) => Boolean(SHOWN[name]?.still); // a slow one to draw would hold the others up
  for (const [left, atOnce] of [[all.filter((name) => !alone(name)), AT_ONCE], [all.filter(alone), 1]]) await Promise.all(Array.from({ length: atOnce }, async () => {
    for (let name; (name = left.shift());) try {
      const began = Date.now();
      const files = {}, said = [];
      for (const [shape, bytes] of Object.entries(await take(browser, name))) {
        const old = now[name]?.[shape], had = old && existsSync(join(FOLDER, old)) ? readFileSync(join(FOLDER, old)) : null;
        const share = had ? await differ(had, bytes, SHOWN[name]?.html && 0) : 1 /* what is drawn here never changes by itself */;
        if (share > 0) said.push(`${shape} ${(share * 100).toFixed(1)}%`);
        files[shape] = old;
        if (!share) continue;
        const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 10); // a new picture has a new address, so it can be cached for good
        files[shape] = `${name.replace("/", "")}.${shape}.${hash}.webp`;
        writeFileSync(join(FOLDER, files[shape]), bytes);
        const { width } = await sharp(bytes).metadata();
        writeFileSync(join(FOLDER, small(files[shape])), await encode(sharp(bytes).resize(Math.round(width * LESS))));
      }
      now[name] = files;
      taken++;
      console.log(name, `(${Math.round((Date.now() - began) / 1000)} s)`, said.length ? `looks different: ${said.join(", ")}` : "looks as it did");
    } catch (e) {
      console.error(process.env.GITHUB_ACTIONS ? "::warning::" : "", name, "was not taken:", e.message);
    }
  }));
} finally {
  await browser.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
writeFileSync(LIST, JSON.stringify(now));
// Those it replaces stay until the next time, for a page that was open before.
const kept = new Set([now, before].flatMap((list) => Object.values(list).flatMap(Object.values)).flatMap((file) => [file, small(file)]));
for (const file of readdirSync(FOLDER)) if (file.endsWith(".webp") && !kept.has(file)) rmSync(join(FOLDER, file));
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${JSON.stringify(now) !== JSON.stringify(before)}\n`);
if (!taken) process.exitCode = 1;
