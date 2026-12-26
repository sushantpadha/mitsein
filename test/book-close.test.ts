import { afterEach, describe, expect, it, vi } from "vitest";
import { createBook } from "../src/book";
import { El } from "./fake-dom";

afterEach(() => vi.unstubAllGlobals());

describe("a closed book", () => {
  it("stops watching the popup layer", () => {
    const watching = new Set<object>();
    class Observer {
      observe() {
        watching.add(this);
      }
      disconnect() {
        watching.delete(this);
      }
    }
    const doc = { activeElement: null, defaultView: { ResizeObserver: Observer } };
    const layer = { clientWidth: 0 };
    const node = (tag: string) => Object.assign(new El(tag), { classList: { toggle() {}, add() {}, remove() {} }, ownerDocument: doc, closest: () => layer, contains: () => false });
    vi.stubGlobal("document", { createElement: (tag: string) => (tag === "template" ? { content: { firstElementChild: node("svg") } } : node(tag)) });

    const book = createBook("A book");
    book.set([]);
    expect(watching.size).toBe(1);
    book.close();
    expect(watching.size).toBe(0);
    // Nothing still waiting to run starts it watching again.
    book.set([]);
    expect(watching.size).toBe(0);
  });
});
