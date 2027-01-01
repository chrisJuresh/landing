// Takes the pictures of each website that the page shows, in place of the photograph, when its name is pointed at: npm run previews [name ...]
// Chrome, with no window and nobody signed in, so each is what any visitor would see. Some have pictures in
// them, so like the photographs they are not in git: public/previews/ has them and data/previews.json says which is whose.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { address } from "../lib/page.mjs";
import { WINDOWS } from "../lib/previews.mjs";

const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const SHARP = 1.5, AT_ONCE = 3, LEAST = 5000, QUIET = 2000, LONGEST = 20000;
const here = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const sites = JSON.parse(readFileSync(here("sites.json"))), LIST = here("data/previews.json"), FOLDER = here("public/previews");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const asked = process.argv.slice(2).map((word) => { // "portfolio" will do for "/portfolio", which Git Bash would take for a file
  const name = sites.find((s) => s === word || s === `/${word}`);
  if (!name) throw new Error(`not in sites.json: ${word}`);
  return name;
});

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
  const { targetId } = await send("Target.createTarget", { url: "about:blank", newWindow: true }); // a tab behind another would stop drawing
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const tab = (method, params) => send(method, params, sessionId);
  const coming = new Set(), pictures = {};
  let status, loaded = false, heardAt = 0;
  const hear = (m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === "Network.responseReceived" && m.params.type === "Document" && m.params.frameId === targetId) status = m.params.response.status;
    if (m.method === "Page.loadEventFired") loaded = true;
    if (m.method === "Network.requestWillBeSent") coming.add(m.params.requestId);
    else if (m.method === "Network.loadingFinished" || m.method === "Network.loadingFailed") coming.delete(m.params.requestId);
    else return;
    heardAt = Date.now();
  };
  // The portfolio and the sign-in page of `gallery` ask chrisj.uk for photographs, given out one load at a time and never
  // as a file, which a preview is, so here they are refused them: one shows empty frames, the other a plain background.
  await Promise.all([tab("Page.enable"), tab("Network.enable"), tab("Network.setBlockedURLs", { urls: ["*://chrisj.uk/api/*"] }),
    tab("Emulation.setFocusEmulationEnabled", { enabled: true })]);
  const look = ([width, height]) => tab("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: SHARP, mobile: false });
  // Until it has loaded, fetched what it goes on to ask for, and had a moment to draw it; a page that never rests is taken as it is.
  const rest = async (least) => {
    const began = Date.now(), age = () => Date.now() - began;
    while (age() < LONGEST && !(loaded && age() > least && !coming.size && Date.now() - heardAt > QUIET)) await wait(200);
  };
  heard.add(hear);
  await look(Object.values(WINDOWS)[0]);
  const { errorText } = await tab("Page.navigate", { url: address(name) });
  if (errorText) throw new Error(errorText);
  await rest(LEAST);
  if (status !== 200) throw new Error(`answered ${status}`);
  for (const [shape, size] of Object.entries(WINDOWS)) {
    await look(size);
    await rest(QUIET); // what the new shape brings into view is fetched and drawn too
    const { data } = await tab("Page.captureScreenshot", { format: "png" });
    pictures[shape] = await sharp(Buffer.from(data, "base64")).webp({ quality: 78 }).toBuffer();
  }
  heard.delete(hear);
  await send("Target.closeTarget", { targetId });
  return pictures;
}

const before = existsSync(LIST) ? JSON.parse(readFileSync(LIST)) : {}, now = {};
const profile = mkdtempSync(join(tmpdir(), "previews-")), browser = await chrome(profile);
mkdirSync(FOLDER, { recursive: true });
try {
  for (const name of sites) if (before[name]) now[name] = before[name]; // stays if this one is not asked for, or cannot be had
  const left = asked.length ? [...asked] : [...sites];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let name; (name = left.shift());) try {
      const taken = Object.entries(await take(browser, name)).map(([shape, bytes]) => {
        const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 10); // a new picture has a new address, so it can be cached for good
        const file = `${name.replace("/", "")}.${shape}.${hash}.webp`;
        writeFileSync(join(FOLDER, file), bytes);
        return [shape, file, Math.round(bytes.length / 1000)];
      });
      now[name] = Object.fromEntries(taken);
      console.log(name, taken.map(([shape, , kB]) => `${shape} ${kB} kB`).join(", "));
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
for (const file of readdirSync(FOLDER)) if (!Object.values(now).flatMap(Object.values).includes(file)) rmSync(join(FOLDER, file));
