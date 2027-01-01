// Runs in the page, which carries its source text: it may use nothing but its argument, `plan` and `TILE`.
export async function client({ view, seed, other, most }) {
  const host = document.getElementById("photo"), frame = host.parentElement;
  const root = host.attachShadow({ mode: "closed" }); // out of reach of querySelector and of most savers
  const bytes = Uint8Array.from(atob(seed), (c) => c.charCodeAt(0));
  const key = crypto.subtle.digest("SHA-256", bytes).then((raw) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]));
  // A picture from another site, drawn first: from then on the browser refuses to let anything read the canvas back.
  const stain = new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = other; });
  let shown = 0, asked = 0; // how wide the one that is there is, and the widest that is there or coming

  async function draw() {
    const dots = devicePixelRatio || 1, across = () => Math.round(frame.getBoundingClientRect().width * dots), room = across();
    const width = Math.min(most[0], room), fit = (canvas, css = "100%") => { canvas.style.cssText = `display:block;width:${css};height:auto`; };
    if (root.firstChild) fit(root.firstChild);
    if (width <= asked * 1.04) return; // a phone's bars come and go while the page loads: what is coming is not asked for again
    asked = width;
    const answer = await fetch("/api/photo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ view, width }) });
    if (answer.status === 410 && !sessionStorage.again) { // too old, or gone since: once more, with another
      sessionStorage.again = 1;
      return location.reload();
    }
    if (!answer.ok) throw new Error(`photo: ${answer.status}`);
    const sealed = new Uint8Array(await answer.arrayBuffer());
    const [w, h] = answer.headers.get("x-size").split("x").map(Number);
    const jpeg = await crypto.subtle.decrypt({ name: "AES-GCM", iv: sealed.subarray(0, 12) }, await key, sealed.subarray(12));
    const mixed = await createImageBitmap(new Blob([jpeg], { type: "image/jpeg" }));
    if (w <= shown) return; // a larger one came first
    const canvas = document.createElement("canvas"), at = canvas.getContext("2d", { alpha: false });
    canvas.width = w; canvas.height = h;
    const dot = await stain;
    if (dot) at.drawImage(dot, 0, 0);
    at.imageSmoothingEnabled = false;
    const row = Math.ceil(w / TILE), { place, turn } = plan(bytes, row * Math.ceil(h / TILE)), negative = new Path2D();
    place.forEach((to, tile) => {
      const x = (tile % row) * TILE, y = Math.floor(tile / row) * TILE, m = turn[tile] & 1, o = turn[tile] & 2;
      at.setTransform(m ? -1 : 1, 0, 0, o ? -1 : 1, m ? x + TILE : x, o ? y + TILE : y);
      at.drawImage(mixed, (to % row) * TILE, Math.floor(to / row) * TILE, TILE, TILE, 0, 0, TILE, TILE);
      if (turn[tile] & 4) negative.rect(x, y, TILE, TILE);
    });
    at.resetTransform();
    at.globalCompositeOperation = "difference"; // white minus a negative is the picture
    at.fillStyle = "#fff";
    at.fill(negative);
    mixed.close();
    fit(canvas, across() === room && room <= most[0] ? `${w / dots}px` : undefined); // a dot for a dot, if the frame is as it was
    root.replaceChildren(canvas);
    shown = w;
    sessionStorage.removeItem("again");
    requestAnimationFrame(() => host.classList.add("in"));
  }

  const go = () => draw().catch((e) => { asked = shown; console.error(e); host.classList.add("in"); }); // none is coming, so the frame is still
  go();
  let later;
  addEventListener("resize", () => { clearTimeout(later); later = setTimeout(go, 250); });

  // Deterrents, for what they are worth. The marks in the picture are what counts.
  for (const kind of ["contextmenu", "dragstart", "selectstart"]) frame.addEventListener(kind, (e) => e.preventDefault());
  let back;
  const away = () => { host.classList.add("away"); clearTimeout(back); back = setTimeout(() => host.classList.remove("away"), 2500); };
  addEventListener("keydown", (e) => {
    const held = e.ctrlKey || e.metaKey;
    if ((e.metaKey && e.shiftKey) || e.key === "PrintScreen") away(); // before the key that takes the picture
    if (held && ["s", "p"].includes(e.key.toLowerCase())) { e.preventDefault(); away(); }
  }, true);
  addEventListener("keyup", (e) => {
    if (e.key !== "PrintScreen") return; // Windows has taken it by now, so what it took is replaced
    away();
    navigator.clipboard?.writeText("Photograph © Chris Juresh, chrisj.uk").catch(() => {});
  }, true);
}
