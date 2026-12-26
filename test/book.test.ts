import { afterEach, describe, expect, it, vi } from "vitest";
import { countLabel, createBook, lead, OPEN_AT, turnedTo } from "../src/book";
import { Doc, Ev, Observer, press, type Node } from "./mini-dom";

describe("a book open flat", () => {
  it("pairs pages from the first, and a page's spread starts on its even one", () => {
    expect([0, 1, 2, 3, 13].map((i) => lead(i, true))).toEqual([0, 0, 2, 2, 12]);
    expect([0, 1, 2].map((i) => lead(i, false))).toEqual([0, 1, 2]);
  });
  it("turns a whole spread, and stops at the first and last", () => {
    expect(turnedTo(0, 14, true, 1)).toBe(2);
    expect(turnedTo(3, 14, true, 1)).toBe(4);
    expect(turnedTo(3, 14, true, -1)).toBe(0);
    expect(turnedTo(12, 14, true, 1)).toBe(12);
    expect(turnedTo(0, 14, true, -1)).toBe(0);
    expect(turnedTo(5, 14, true, Infinity)).toBe(12);
    expect(turnedTo(5, 14, true, -Infinity)).toBe(0);
    // An odd count: the last page is alone on the left.
    expect(turnedTo(0, 13, true, Infinity)).toBe(12);
    expect(turnedTo(2, 13, false, 1)).toBe(3);
    expect(turnedTo(12, 13, false, 1)).toBe(12);
  });
  it("says which pages are showing", () => {
    expect(countLabel(2, 14, true)).toBe("Pages 3 and 4 of 14");
    expect(countLabel(3, 14, true)).toBe("Pages 3 and 4 of 14");
    expect(countLabel(12, 13, true)).toBe("Page 13 of 13");
    expect(countLabel(0, 1, true)).toBe("Page 1 of 1");
    expect(countLabel(1, 14, false)).toBe("Page 2 of 14");
  });
  it("keeps the reader's page when the width changes", () => {
    // Narrow on page 5 (index 4), then flat: the spread holding it; then narrow again: the left page of it.
    expect(lead(4, true)).toBe(4);
    expect(lead(5, true)).toBe(4);
  });
});

/** A book of `n` pages in a popup layer `width` px wide. */
async function open(n: number, width = 360) {
  const doc = new Doc();
  doc.defaultView = { ResizeObserver: Observer };
  vi.stubGlobal("document", doc);
  const turned = vi.fn();
  const book = createBook("A book", "", turned);
  const el = book.el as unknown as Node;
  const layer = doc.createElement("div");
  layer.className = "popups";
  layer.clientWidth = width;
  doc.body.append(layer);
  layer.append(el);
  const pages = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, body: [] }));
  book.set(pages);
  await Promise.resolve();
  el.focus();
  const count = () => el.querySelector(".book-count")!.textContent;
  const sheet = el.querySelector(".book-pages")!;
  /** A finger (or `pointerType`) from (100, 100), moved by (x, y). */
  const drag = (x: number, y = 0, pointerType = "touch") => {
    sheet.dispatchEvent(new Ev("pointerdown", { clientX: 100, clientY: 100 }));
    sheet.dispatchEvent(new Ev("pointerup", { clientX: 100 + x, clientY: 100 + y, pointerType }));
  };
  const button = doc.createElement("button");
  sheet.children[0].append(button);
  return { doc, book, el, turned, count, drag, button, pages, key: (k: string, init = {}) => press(doc, k, init) };
}

describe("turning a book", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("by key stops at the first and last page, with no sound for a turn that goes nowhere", async () => {
    const b = await open(3);
    b.key("ArrowLeft");
    expect([b.count(), b.turned.mock.calls.length]).toEqual(["Page 1 of 3", 0]);
    for (const [key, page] of [["ArrowRight", 2], ["PageDown", 3], ["ArrowRight", 3], ["PageUp", 2], ["Home", 1], ["End", 3]] as const) {
      expect(b.key(key).defaultPrevented).toBe(true);
      expect(b.count(), key).toBe(`Page ${page} of 3`);
    }
    expect(b.turned).toHaveBeenCalledTimes(5);
  });

  it("leaves other keys, and those with Ctrl, Alt or Meta, to the browser", async () => {
    const b = await open(3);
    for (const e of [b.key("a"), b.key("ArrowRight", { ctrlKey: true }), b.key("ArrowRight", { altKey: true }), b.key("ArrowRight", { metaKey: true })]) expect(e.defaultPrevented).toBe(false);
    expect(b.count()).toBe("Page 1 of 3");
  });

  it("by a sideways swipe of 40px or more, not a short, steep or mouse one", async () => {
    const b = await open(3);
    b.drag(-39);
    b.drag(-60, 41);
    b.drag(-60, 0, "mouse");
    expect(b.count()).toBe("Page 1 of 3");
    b.drag(-40);
    expect(b.count()).toBe("Page 2 of 3");
    b.drag(60, 39);
    b.drag(60);
    expect(b.count()).toBe("Page 1 of 3");
  });

  it("by a swipe begun on a button doesn't press it, and the next tap does", async () => {
    const b = await open(3);
    const pressed = vi.fn();
    b.button.addEventListener("click", pressed);
    b.drag(-50);
    b.button.click();
    expect(pressed).not.toHaveBeenCalled();
    b.button.click();
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it("a spread at a time where the popup layer is wide enough", async () => {
    expect((await open(5, OPEN_AT - 1)).count()).toBe("Page 1 of 5");
    const b = await open(5, OPEN_AT);
    b.key("ArrowRight");
    expect(b.count()).toBe("Pages 3 and 4 of 5");
    b.key("End");
    expect(b.count()).toBe("Page 5 of 5");
  });

  it("stays on the page being read when the pages are drawn again", async () => {
    const b = await open(5);
    b.book.open("p3");
    b.book.set(b.pages.slice(2));
    expect(b.count()).toBe("Page 2 of 3");
    b.book.set(b.pages.slice(0, 1));
    expect(b.count()).toBe("Page 1 of 1");
  });
});
