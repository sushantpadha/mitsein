// A popup read like a book: one page at a time, turned by the arrows at the foot, the arrow keys or a swipe. Every page is
// laid out in the same spot, so the book is as big as its fullest page and never changes size.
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

export function createBook(label: string, cls = "") {
  let ids: string[] = [];
  let at = 0;
  const leaf = h("i", { class: "book-leaf", "aria-hidden": "true" });
  const pages = h("div", { class: "book-pages" });
  const turn = (by: number) => () => go(at + by);
  const prev = h("button", { type: "button", class: "book-turn back", "aria-label": "Previous page", onclick: turn(-1) }, svg(arrow));
  const next = h("button", { type: "button", class: "book-turn", "aria-label": "Next page", onclick: turn(1) }, svg(arrow));
  const count = h("span", { class: "book-count", role: "status" });
  const el = h("div", { class: `book ${cls}`, tabindex: -1, role: "group", "aria-label": label }, h("div", { class: "book-paper" }, pages, leaf), h("div", { class: "book-foot" }, prev, count, next));

  function show() {
    [...pages.children].forEach((p, i) => p.classList.toggle("on", i === at));
    const held = el.ownerDocument.activeElement;
    prev.classList.toggle("off", at === 0);
    next.classList.toggle("off", at >= ids.length - 1);
    count.textContent = `Page ${at + 1} of ${ids.length}`;
    // The arrow in use went with the last page, or what was in use is on the page just turned.
    if (held && el.contains(held) && held.closest(".off, .book-page:not(.on)")) el.focus({ preventScroll: true });
  }
  function go(to: number) {
    to = Math.min(ids.length - 1, Math.max(0, to));
    if (to === at) return;
    const cls = to > at ? "ahead" : "behind";
    at = to;
    leaf.classList.remove("ahead", "behind");
    void leaf.offsetWidth;
    leaf.classList.add(cls);
    show();
  }

  el.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const to = { ArrowRight: at + 1, PageDown: at + 1, ArrowLeft: at - 1, PageUp: at - 1, Home: 0, End: ids.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    go(to);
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
    go(at + (x < 0 ? 1 : -1));
  });
  // A swipe that began on a button doesn't press it.
  pages.addEventListener("click", (e) => swiped && ((swiped = false), e.preventDefault(), e.stopPropagation()), true);

  return {
    el,
    /** Draws the pages, staying on the one being read if it is still there. */
    set(list: Page[]) {
      const here = ids[at];
      ids = list.map((p) => p.id);
      const now = ids.indexOf(here);
      at = now >= 0 ? now : Math.max(0, Math.min(at, ids.length - 1));
      pages.replaceChildren(...list.map((p) => h("section", { class: "book-page", "aria-label": p.title }, p.title ? h("h3", {}, p.title) : null, ...p.body)));
      show();
    },
    open: (id: string) => go(ids.indexOf(id)),
    /** Turns to the page that has `child`. */
    find: (child: Element) => go([...pages.children].findIndex((p) => p.contains(child))),
  };
}

/** A line of the first page: turns to a chapter. */
export const chapter = (act: string, onclick: () => void, ...content: (Node | string | null)[]) => h("li", {}, h("button", { type: "button", class: "book-chapter", "data-act": act, onclick }, ...content));
export const chapters = (...items: HTMLElement[]) => h("ul", { class: "book-chapters" }, ...items);
export const chunk = <T>(list: T[], n: number) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
