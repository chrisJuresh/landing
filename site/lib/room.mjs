// Runs in the page as soon as the list is there, before anything is drawn. It may use nothing that is not in here.
// Two things a phone's browser does that CSS has no word for, and that would put the last names out of sight:
// - Some lay the page out under their own bar at the bottom and say nothing of it. Such a one knows no difference
//   between the page with its bars and without, and claims all there is between the phone's own two bars.
// - Some draw type larger or smaller than it is set, as the phone's owner has asked.
export function room() {
  const root = document.documentElement, list = document.querySelector("nav"), BARS = 96;
  const px = (length) => {
    const rule = document.body.appendChild(document.createElement("div"));
    rule.style.cssText = `position:absolute;visibility:hidden;width:0;height:${length}`;
    const { height } = rule.getBoundingClientRect();
    rule.remove();
    return height;
  };
  const fit = () => {
    const covered = /Android/.test(navigator.userAgent) && matchMedia("(display-mode: browser)").matches
      && Math.abs(px("100lvh") - px("100svh")) < 1 && screen.height - innerHeight < BARS;
    root.style.setProperty("--under", covered ? `${BARS}px` : "0px");
    root.style.setProperty("--type", "1");
    const set = px("var(--list)");
    if (set) root.style.setProperty("--type", (list.getBoundingClientRect().height / set).toFixed(3)); // none is set beside an upright list
  };
  fit();
  addEventListener("resize", fit);
}
