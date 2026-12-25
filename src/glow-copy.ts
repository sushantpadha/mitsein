// The glow (things-look.ts) follows each thing's silhouette: a copy of its svg sits behind the real one and carries a static
// drop-shadow filter; only the copy's opacity pulses (style.css). Copies are kept in step with the art by a MutationObserver.
// A thing with no svg of its own (Plots, the Pond) has none, and style.css gives it a soft shape instead.

/** Art that is not the thing itself: effects, paws, a ball, a gift, a crop, the tome's circle and sparks. */
const NOT_ART = ".animal-fx, .animal-paw, .animal-ball, .animal-gift, .plot-crop, .tome > i, .table-mark, .glow-copy";

const sources = (thing: HTMLElement) => [...thing.querySelectorAll<SVGElement>("svg")].filter((s) => !s.closest(NOT_ART));

/** Brings `thing`'s copies in line: one before each svg of its art if it is lit, none if not. */
function sync(thing: HTMLElement, on: boolean) {
  const art = on && thing.classList.contains("lit") ? sources(thing) : [];
  for (const c of thing.querySelectorAll<SVGElement>(".glow-copy")) {
    const next = c.nextElementSibling;
    if (!art.includes(next as SVGElement) || (next as SVGElement).outerHTML !== c.dataset.art) c.remove();
  }
  for (const s of art) {
    if ((s.previousElementSibling as SVGElement | null)?.classList.contains("glow-copy")) continue;
    const c = s.cloneNode(true) as SVGElement;
    c.dataset.art = s.outerHTML;
    c.classList.add("glow-copy");
    c.setAttribute("aria-hidden", "true");
    c.removeAttribute("data-edge");
    c.querySelectorAll("[data-edge]").forEach((e) => e.removeAttribute("data-edge"));
    s.before(c);
  }
  if (art.length) thing.dataset.glow = "copy";
  else delete thing.dataset.glow;
}

/** Keeps copies on every lit thing under `scene` while `on`. Call again after the lit set changes; the observer follows art changes. */
export function glowCopies(scene: HTMLElement) {
  let seen = false;
  const watch = new MutationObserver((records) => {
    const things = new Set<HTMLElement>();
    for (const r of records) {
      if ([...r.addedNodes, ...r.removedNodes].every((n) => n instanceof Element && n.classList.contains("glow-copy"))) continue;
      const t = (r.target as Element).closest<HTMLElement>("[data-thing]");
      if (t) things.add(t);
    }
    for (const t of things) sync(t, true);
  });
  return {
    sync(on: boolean) {
      for (const t of scene.querySelectorAll<HTMLElement>("[data-thing]")) sync(t, on);
      if (on && !seen) watch.observe(scene, { childList: true, subtree: true });
      if (!on && seen) watch.disconnect();
      seen = on;
    },
    stop: () => watch.disconnect(),
  };
}
