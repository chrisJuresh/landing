// Runs in the page, which carries its source text: it may use nothing that is not in here.
// A finger across the photograph goes on to the next website's preview, or back to the one before, round and round, and
// the name of the website that is showing is lit. The photograph itself is the first, with no name.
export function swipe() {
  for (const kind of ["pointerdown", "pointermove"]) addEventListener(kind, (e) => document.documentElement.classList.toggle("finger", e.pointerType !== "mouse"), true);
  if (matchMedia("(hover: none)").matches) document.documentElement.classList.add("finger");
  const frame = document.querySelector(".frame"), slides = [document.getElementById("photo"), ...frame.querySelectorAll(".preview")];
  const many = slides.length, SLOP = 8, FAR = 0.2, FAST = 0.35, TAKES = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 280;
  if (many < 2) return;
  const names = slides.map((slide) => slide.dataset.site && document.querySelector(`nav a[href="${slide.dataset.site}"]`));
  const round = (n) => (n + many) % many;
  let now = 0, finger = null, beside = null, finish = null;

  const light = (n) => names.forEach((name, i) => name && (i === n ? name.setAttribute("aria-current", "true") : name.removeAttribute("aria-current")));
  const show = (n) => { if (n) slides[n].style.display = "block", slides[n].style.visibility = "visible"; else slides[0].style.visibility = ""; };
  const hide = (n) => { slides[n].style.cssText = ""; if (!n) slides[0].style.visibility = "hidden"; };
  // Fetched before they are wanted: the one on either side.
  const ready = () => { for (const n of [round(now + 1), round(now - 1)]) if (n) { slides[n].loading = "eager"; slides[n].decode().catch(() => {}); } };
  const move = (x, ms) => {
    const side = x < 0 || (x === 0 && beside?.side > 0) ? 1 : -1, n = round(now + side);
    if (!ms && beside?.side !== side) {
      if (beside && beside.n !== n) hide(beside.n);
      beside = { n, side };
      show(n);
    }
    for (const [slide, at] of [[slides[now], x], [slides[beside.n], x + beside.side * finger.width]]) {
      slide.style.transition = ms ? `transform ${ms}ms cubic-bezier(.2, .7, .2, 1)` : "none";
      slide.style.transform = `translateX(${at}px)`;
    }
  };

  frame.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" || !e.isPrimary) return;
    finish?.();
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY, width: frame.clientWidth, last: [[e.timeStamp, e.clientX]], moving: false };
    ready();
  });
  frame.addEventListener("pointermove", (e) => {
    if (e.pointerId !== finger?.id || finish) return;
    const x = e.clientX - finger.x, y = e.clientY - finger.y;
    if (!finger.moving) {
      if (Math.abs(x) < SLOP || Math.abs(x) < Math.abs(y)) return;
      finger.moving = true;
      finger.x += Math.sign(x) * SLOP; // from where it began to move, so that nothing jumps
      frame.setPointerCapture(e.pointerId);
    }
    finger.last = [...finger.last.filter(([at]) => e.timeStamp - at < 100), [e.timeStamp, e.clientX]];
    const to = Math.max(-finger.width, Math.min(finger.width, e.clientX - finger.x));
    move(to, 0);
    light(Math.abs(to) > finger.width / 2 ? beside.n : now);
  });
  const lift = (e) => {
    if (e.pointerId !== finger?.id || finish) return;
    if (!finger.moving) return void (finger = null);
    const x = e.clientX - finger.x, [began, from] = finger.last[0], speed = (e.clientX - from) / Math.max(1, e.timeStamp - began);
    const on = e.type === "pointerup" && Math.sign(x) === -beside.side && (Math.abs(x) > finger.width * FAR || Math.abs(speed) > FAST) && speed * x >= 0;
    const old = on ? now : beside.n, next = on ? beside.n : now;
    const lit = setTimeout(light, TAKES / 4, next); // by then the one it names is most of what is seen
    frame.offsetWidth; // so that it goes on from where the finger left it
    move(on ? -beside.side * finger.width : 0, TAKES || 1);
    const timer = setTimeout(() => finish(), TAKES);
    finish = () => {
      clearTimeout(timer);
      clearTimeout(lit);
      finger = beside = finish = null;
      if (old !== next) hide(old);
      now = next;
      light(now);
      slides[now].style.transition = slides[now].style.transform = "";
      ready();
    };
  };
  frame.addEventListener("pointerup", lift);
  frame.addEventListener("pointercancel", lift);
  if (matchMedia("(hover: none)").matches && !navigator.connection?.saveData) addEventListener("load", () => setTimeout(ready, 1000));
}
