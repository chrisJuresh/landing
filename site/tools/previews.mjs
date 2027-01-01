// Takes the pictures of each website that the page shows, in place of the photograph, when its name is pointed at:
// npm run previews [name ...]. pipeline/sync.py does it every hour, so that they look as the websites do. Chrome takes
// them, with no window and nobody signed in. One that looks as it did is left alone, so nothing is published for it.
// Some have photographs in them, so they are not in git: public/previews/ has them, data/previews.json says which is whose.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { address } from "../lib/page.mjs";
import { differ, LESS, small, TALL, WINDOWS } from "../lib/previews.mjs";

const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const AT_ONCE = 4, LEAST = 4000, QUIET = 1500, ENDLESS = 5000, LONGEST = 20000;
const here = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const sites = JSON.parse(readFileSync(here("sites.json"))), LIST = here("data/previews.json"), FOLDER = here("public/previews");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const encode = (image, quality = 84) => image.webp({ quality, smartSubsample: true }).toBuffer();

// What the owner wants shown of a website, where that is not its first page as anybody finds it.
const SHOWN = {
  // the real one is behind a sign-in; what stands under the demo's banner moves up with it gone
  films: { url: address("demo.films"),
    css: ".topstrip { display: none !important; } .sidebar { top: 0 !important; height: 100vh !important; } .results-bar { top: 0 !important; }" },
  rcr: { press: "Explore the demo", until: "/protected/" }, // its tasks, where the demo begins
  photo: { pictures: portfolioClip },
  which: { html: privately("Private archive") },
};

// The same picture of the photos app as the portfolio is showing now, which has one for a phone's shape as well.
async function portfolioClip() {
  const get = async (url) => {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
    return answer;
  };
  const clip = /\/portfolio\/video\/photos-grid\.webp(\?v=\w+)?/.exec(await (await get(address("/portfolio"))).text());
  if (!clip) throw new Error("the portfolio no longer shows photos-grid.webp: see what it shows instead");
  const poster = async (name) => Buffer.from(await (await get(new URL(clip[0].replace("photos-grid", `${name}-4k`), address("/portfolio")))).arrayBuffer());
  const wide = await poster("photos-grid"), upright = await poster("photos-phone"), made = {};
  for (const [shape, [w, h]] of Object.entries(WINDOWS)) {
    const from = sharp(w > h ? wide : upright), { width, height } = await from.metadata();
    const top = Math.round(width * (w > h ? 0.03 : 0.13)); // both leave room there for a window's title
    made[shape] = await encode(from.extract({ left: 0, top, width, height: height - top }).resize(Math.round((TALL * w) / h), TALL, { fit: "cover", position: "top" }));
  }
  return made;
}

// The front of an archive box: cloth, the edge of its lid, a label in its holder and the hole to pull it out by.
function privately(words) {
  const font = readFileSync(here("public/names.woff2")).toString("base64");
  return `<!doctype html><style>
@font-face { font-family: Names; src: url(data:font/woff2;base64,${font}) format("woff2"); font-weight: 400 600; font-stretch: 75% 125%; }
* { box-sizing: border-box; margin: 0; }
body { height: 100vh; overflow: hidden; background: #33443f; }
svg, .light, .lid { position: absolute; inset: 0; width: 100%; height: 100%; }
.light { background: radial-gradient(120% 90% at 32% 8%, #fff3 0%, #fff0 55%), linear-gradient(#0000 55%, #0007); }
.lid { height: 17vh; border-bottom: 1px solid #0009; box-shadow: 0 1px 0 #ffffff1c, 0 10px 22px -4px #0009; background: linear-gradient(#ffffff12, #ffffff05); }
.holder { position: absolute; left: 50%; top: 43vh; translate: -50% -50%; width: 470px; height: 218px; padding: 11px; border-radius: 7px;
  background: linear-gradient(160deg, #d9c08a, #8d713c 38%, #cdb27a 60%, #7b6130); box-shadow: 0 1px 0 #fff6 inset, 0 -1px 0 #0006 inset, 0 2px 3px #0009, 0 14px 26px -6px #000a; }
.card { height: 100%; display: grid; place-content: center; border-radius: 2px; background: linear-gradient(178deg, #e4dac4, #f3ecdc 22%, #efe6d3); box-shadow: 0 3px 7px #0009 inset, 0 0 0 1px #0005; position: relative; }
.card::before { content: ""; position: absolute; inset: 15px; border: 1px solid #7d2f2a; outline: 1px solid #7d2f2a66; outline-offset: -5px; }
p { font: 500 46px/1 Names; font-stretch: 92%; color: #2b2622; white-space: nowrap; }
.pull { position: absolute; left: 50%; top: 77vh; translate: -50% -50%; width: 92px; height: 92px; border-radius: 50%; padding: 10px; background: linear-gradient(160deg, #d9c08a, #7f6534 45%, #c9ae76); box-shadow: 0 1px 0 #fff6 inset, 0 2px 3px #0009, 0 10px 18px -4px #000a; }
.pull i { display: block; height: 100%; border-radius: 50%; background: radial-gradient(circle at 50% 75%, #1a211f, #070a09 70%); box-shadow: 0 5px 9px #000 inset; }
</style>
<svg><filter id="cloth" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".018 .55" numOctaves="2" seed="3" result="a"/><feTurbulence type="fractalNoise" baseFrequency=".55 .018" numOctaves="2" seed="8" result="b"/>
<feComposite in="a" in2="b" operator="arithmetic" k2=".5" k3=".5"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  1.5 1.5 0 0 -1.15" result="n"/><feFlood flood-color="#0c1412"/><feComposite in2="n" operator="in"/></filter>
<rect width="100%" height="100%" filter="url(#cloth)" opacity=".75"/></svg>
<div class="light"></div><div class="lid"></div><div class="holder"><div class="card"><p>${words}</p></div></div><div class="pull"><i></i></div>`;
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
  const { url = address(name), css, press, until, pictures: ready, html } = SHOWN[name] ?? {};
  if (ready) return ready();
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
    await Promise.all([tab("Page.enable"), tab("Network.enable"), tab("Emulation.setFocusEmulationEnabled", { enabled: true })]);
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
const before = existsSync(LIST) ? JSON.parse(readFileSync(LIST)) : {}, now = {};
const profile = mkdtempSync(join(tmpdir(), "previews-")), browser = await chrome(profile);
mkdirSync(FOLDER, { recursive: true });
try {
  for (const name of sites) if (before[name]) now[name] = before[name]; // stays if this one is not asked for, or cannot be had
  const left = asked.length ? [...asked] : [...sites];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let name; (name = left.shift());) try {
      const began = Date.now();
      const files = {}, said = [];
      for (const [shape, bytes] of Object.entries(await take(browser, name))) {
        const old = now[name]?.[shape], had = old && existsSync(join(FOLDER, old)) ? readFileSync(join(FOLDER, old)) : null;
        const share = had ? await differ(had, bytes) : 1;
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
      console.log(name, `(${Math.round((Date.now() - began) / 1000)} s)`, said.length ? `looks different: ${said.join(", ")}` : "looks as it did");
    } catch (e) {
      console.error(name, "was not taken:", e.message);
      process.exitCode = 1;
    }
  }));
} finally {
  await browser.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
writeFileSync(LIST, JSON.stringify(now));
for (const file of readdirSync(FOLDER)) if (!Object.values(now).flatMap(Object.values).some((kept) => file === kept || file === small(kept))) rmSync(join(FOLDER, file));
