// A popup read like a book, turned by the arrows at the foot, the arrow keys or a swipe. Where the popup layer is wide
// (`OPEN_AT`) it opens flat: two facing pages and a spine, turned a spread at a time; narrower, one page at a time. Every page
// is laid out in the same spot (one grid cell, or one per side), so the book is as big as its fullest page and never changes size.
import { pix } from "./assets";
import { h, svg } from "./dom";

export interface Page {
  /** Keeps the reader's place when the pages are drawn again. */
  id: string;
  title?: string;
  body: (HTMLElement | null)[];
}
export type Book = ReturnType<typeof createBook>;

const arrow = pix(["....x...", "....xx..", "xxxxxxx.", "xxxxxxxx", "xxxxxxx.", "....xx..", "....x..."], { x: "currentColor" });
/** How far a swipe goes to turn a page, px. */
const SWIPE = 40;
/** The popup layer is this wide, px, or wider: the book opens flat. */
export const OPEN_AT = 640;

// Spreads, pure. Pages count from 0; open flat they pair as (0, 1), (2, 3) and so on, and an odd count leaves the last right page blank.
/** The first page of the spread holding page `at`. */
export const lead = (at: number, wide: boolean) => (wide ? at - (at % 2) : at);
/** Where a turn lands: `by` whole pages (spreads, when open flat) from `at`, or the first (-Infinity) or last (Infinity) one. */
export function turnedTo(at: number, count: number, wide: boolean, by: number) {
  const last = lead(Math.max(0, count - 1), wide);
  if (!Number.isFinite(by)) return by < 0 ? 0 : last;
  return Math.min(last, Math.max(0, lead(at, wide) + by * (wide ? 2 : 1)));
}
/** "Page 2 of 14", or "Pages 2 and 3 of 14" (a lone last page is "Page 14 of 14"). */
export function countLabel(at: number, count: number, wide: boolean) {
  const a = lead(at, wide) + 1;
  return wide && a < count ? `Pages ${a} and ${a + 1} of ${count}` : `Page ${a} of ${count}`;
}

/** `turned` is called when the reader turns a page (not when the book follows a redraw), to play the sound. */
export function createBook(label: string, cls = "", turned?: () => void) {
  let ids: string[] = [];
  let at = 0;
  let wide = false;
  const leaf = h("i", { class: "book-leaf", "aria-hidden": "true" });
  const pages = h("div", { class: "book-pages" });
  const turn = (by: number) => () => go(turnedTo(at, ids.length, wide, by));
  const prev = h("button", { type: "button", class: "book-turn back", "aria-label": "Previous page", onclick: turn(-1) }, svg(arrow));
  const next = h("button", { type: "button", class: "book-turn", "aria-label": "Next page", onclick: turn(1) }, svg(arrow));
  const count = h("span", { class: "book-count", role: "status" });
  const el = h("div", { class: `book ${cls}`, tabindex: -1, role: "group", "aria-label": label }, h("div", { class: "book-paper" }, pages, leaf), h("div", { class: "book-foot" }, prev, count, next));

  function show() {
    el.classList.toggle("wide", wide);
    const a = lead(at, wide);
    [...pages.children].forEach((p, i) => p.classList.toggle("on", i === a || (wide && i === a + 1)));
    const held = el.ownerDocument.activeElement;
    prev.classList.toggle("off", a === 0);
    next.classList.toggle("off", turnedTo(at, ids.length, wide, 1) === a);
    count.textContent = countLabel(at, ids.length, wide);
    // The arrow in use went with the last page, or what was in use is on the page just turned.
    if (held && el.contains(held) && held.closest(".off, .book-page:not(.on)")) el.focus({ preventScroll: true });
  }
  function go(to: number, sound = true) {
    to = Math.min(ids.length - 1, Math.max(0, to));
    if (lead(to, wide) === lead(at, wide)) return void (at = to);
    const cls = to > at ? "ahead" : "behind";
    at = to;
    if (sound) turned?.();
    leaf.classList.remove("ahead", "behind");
    void leaf.offsetWidth;
    leaf.classList.add(cls);
    show();
  }

  el.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const by = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1, Home: -Infinity, End: Infinity }[e.key];
    if (by === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    measure();
    go(turnedTo(at, ids.length, wide, by));
  });
  let from: { x: number; y: number } | undefined, swiped = false;
  pages.addEventListener("pointerdown", (e) => ((from = { x: e.clientX, y: e.clientY }), (swiped = false)));
  pages.addEventListener("pointercancel", () => (from = undefined));
  pages.addEventListener("pointerup", (e) => {
    if (!from || e.pointerType === "mouse") return;
    const x = e.clientX - from.x, y = e.clientY - from.y;
    from = undefined;
    if (Math.abs(x) < SWIPE || Math.abs(x) < Math.abs(y) * 1.5) return;
    swiped = true;
    measure();
    go(turnedTo(at, ids.length, wide, x < 0 ? 1 : -1));
  });
  // A swipe that began on a button doesn't press it.
  pages.addEventListener("click", (e) => swiped && ((swiped = false), e.preventDefault(), e.stopPropagation()), true);

  // Open flat when the popup layer is wide. The layer, not the window, is measured, and by the window the screen is in now:
  // Pop out moves it to another document.
  let watching: ResizeObserver | undefined, watched: Document | undefined, closed = false;
  function measure() {
    const layer = el.closest(".popups");
    const doc = el.ownerDocument, win = doc.defaultView;
    if (layer && win && watched !== doc && !closed) {
      watching?.disconnect();
      watching = new (win as typeof window).ResizeObserver(measure);
      watching.observe(layer);
      watched = doc;
    }
    const now = !!layer && layer.clientWidth >= OPEN_AT;
    if (now === wide) return;
    wide = now;
    show();
  }
  // The popup puts the book in the layer right after it is made.
  queueMicrotask(measure);

  return {
    el,
    /** Call when its popup closes: stops watching the popup layer. */
    close: () => ((closed = true), watching?.disconnect()),
    /** Draws the pages, staying on the one being read if it is still there. */
    set(list: Page[]) {
      const here = ids[at];
      ids = list.map((p) => p.id);
      const now = ids.indexOf(here);
      at = now >= 0 ? now : Math.max(0, Math.min(at, ids.length - 1));
      measure();
      pages.replaceChildren(...list.map((p) => h("section", { class: "book-page", "aria-label": p.title }, p.title ? h("h3", {}, p.title) : null, ...p.body)));
      show();
    },
    open: (id: string) => ids.includes(id) && go(ids.indexOf(id)),
    /** Turns to the spread that has `child`, silently: it follows a redraw. */
    find(child: Element) {
      const i = [...pages.children].findIndex((p) => p.contains(child));
      if (i >= 0) go(i, false);
    },
  };
}

/** A line of the first page: turns to a chapter. */
export const chapter = (act: string, onclick: () => void, ...content: (Node | string | null)[]) => h("li", {}, h("button", { type: "button", class: "book-chapter", "data-act": act, onclick }, ...content));
export const chapters = (...items: HTMLElement[]) => h("ul", { class: "book-chapters" }, ...items);
export const chunk = <T>(list: T[], n: number) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
