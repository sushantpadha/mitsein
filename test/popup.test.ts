import { afterEach, describe, expect, it, vi } from "vitest";
import { createPopups, INSET, MARGIN, placeBubble, WEDGE, type Box } from "../src/popup";
import { Doc, Observer, press, type Node } from "./mini-dom";

const screen = { w: 360, h: 640 };
const size = { w: 200, h: 120 };
const thing = (x: number, y: number): Box => ({ x, y, w: 20, h: 20 });

describe("bubble placement", () => {
  it("sits above its target, centred, the wedge at the middle", () => {
    expect(placeBubble(thing(170, 300), size, screen)).toEqual({ side: "above", x: 80, y: 300 - size.h - WEDGE, tip: 100 });
  });

  it("takes the preferred side when it fits", () => {
    expect(placeBubble(thing(20, 300), size, screen, "right")).toEqual({ side: "right", x: 40 + WEDGE, y: 250, tip: 60 });
  });

  it("goes below a target at the top", () => {
    expect(placeBubble(thing(170, 10), size, screen)).toMatchObject({ side: "below", y: 30 + WEDGE });
  });

  it("stays on screen at the left and right edges, the wedge still at the target", () => {
    expect(placeBubble(thing(10, 300), size, screen)).toMatchObject({ x: MARGIN, tip: 20 - MARGIN });
    const right = placeBubble(thing(330, 300), size, screen);
    expect(right.x).toBe(screen.w - size.w - MARGIN);
    expect(right.x + right.tip).toBe(340);
  });

  it("keeps the wedge off the corners for a target in the very corner", () => {
    expect(placeBubble(thing(0, 620), size, screen)).toMatchObject({ side: "above", x: MARGIN, tip: INSET });
    expect(placeBubble(thing(340, 620), size, screen)).toMatchObject({ tip: size.w - INSET });
  });

  it("clamps a side bubble against the top and bottom", () => {
    expect(placeBubble(thing(20, 0), size, screen, "right")).toMatchObject({ side: "right", y: MARGIN });
    expect(placeBubble(thing(20, 620), size, screen, "right")).toMatchObject({ side: "right", y: screen.h - size.h - MARGIN });
  });

  it("goes to the left of a target at the right edge", () => {
    expect(placeBubble(thing(330, 60), { w: 200, h: 560 }, screen)).toMatchObject({ side: "left", x: 330 - 200 - WEDGE });
  });

  it("starts at the near edge when bigger than the screen", () => {
    expect(placeBubble(thing(170, 300), { w: 400, h: 700 }, screen)).toMatchObject({ x: MARGIN, y: MARGIN });
  });

  it("takes the roomiest side, still on screen, when none fits", () => {
    const p = placeBubble(thing(170, 200), { w: 352, h: 500 }, screen);
    expect(p).toMatchObject({ side: "below", x: MARGIN, y: screen.h - 500 - MARGIN });
  });
});

function popups(dock?: () => DOMRect | null) {
  const doc = new Doc();
  vi.stubGlobal("document", doc);
  vi.stubGlobal("ResizeObserver", Observer);
  const make = (tag = "div") => doc.createElement(tag);
  const root = make(), area = make(), scene = make(), opener = make("button"), home = make("button");
  root.append(area, opener, home);
  area.append(scene);
  doc.body.append(root);
  const opened: boolean[] = [];
  const p = createPopups(root as never, { scene: scene as never, area: area as never, home: () => home as never, onopen: (o) => opened.push(o), dock });
  const content = () => {
    const c = make(), b = make("button");
    c.append(b);
    return { c: c as never, b };
  };
  const modal = (title: string, o: { quiet?: boolean; onclose?(): void } = {}) => {
    const { c, b } = content();
    const popup = p.modal({ title, content: c, ...o });
    return { popup, el: popup.el as unknown as Node, b };
  };
  opener.focus();
  return { doc, root, scene, opener, home, p, modal, content, opened };
}

describe("focus as a popup comes and goes", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("goes to the first control inside, and back to what opened it", () => {
    const s = popups();
    const onclose = vi.fn();
    const m = s.modal("A", { onclose });
    expect(s.doc.activeElement).toBe(m.b);
    press(s.doc, "Escape");
    expect([s.doc.activeElement === s.opener, s.p.busy(), onclose.mock.calls.length]).toEqual([true, false, 1]);
    m.popup.close();
    expect(onclose).toHaveBeenCalledTimes(1);
    expect(s.opened).toEqual([true, false]);
  });

  it("goes back to the first opener when one popup replaced another from inside", () => {
    const s = popups();
    const onclose = vi.fn();
    const a = s.modal("A", { onclose });
    a.b.focus();
    s.modal("B").popup.close();
    expect([onclose.mock.calls.length, s.doc.activeElement === s.opener]).toEqual([1, true]);
  });

  it("goes to the target, else home, when what opened it is gone", () => {
    for (const gone of [false, true]) {
      const s = popups();
      const target = s.doc.createElement("button");
      s.root.append(target);
      const b = s.p.bubble({ target: target as never, label: "B", content: s.content().c });
      s.opener.remove();
      if (gone) target.remove();
      b.close();
      expect(s.doc.activeElement).toBe(gone ? s.home : target);
    }
  });

  it("is left alone when it has moved elsewhere meanwhile", () => {
    const s = popups();
    const m = s.modal("A");
    s.home.focus();
    m.popup.close();
    expect(s.doc.activeElement).toBe(s.home);
  });

  it("is not taken by a quiet card, which waits out of sight under another popup", () => {
    const s = popups();
    const card = s.modal("Card", { quiet: true });
    expect([s.doc.activeElement === s.opener, s.opened]).toEqual([true, []]);
    const m = s.modal("A");
    expect(card.el.hidden).toBe(true);
    s.p.close();
    expect([card.el.hidden, s.p.busy(), m.el.isConnected]).toEqual([false, true, false]);
    s.p.dispose();
    expect(s.p.busy()).toBe(false);
  });
});

describe("docked popups", () => {
  afterEach(() => vi.unstubAllGlobals());
  const dock = (width: number) => () => ({ x: 0, y: 300, width, height: 340 }) as DOMRect;

  it("are a sheet at the top of the dock, centred and at most 520px wide, with no wedge", () => {
    for (const [width, w, left] of [[360, 352, 4], [800, 520, 140]]) {
      const s = popups(dock(width));
      const el = s.p.bubble({ target: { x: 0, y: 0, w: 10, h: 10 }, label: "B", content: s.content().c }).el as unknown as Node;
      expect([el.style.width, el.style.left, el.style.top, el.style.maxHeight]).toEqual([`${w}px`, `${left}px`, "304px", "332px"]);
      expect([el.classList.contains("popup-docked"), el.children[0].style.display]).toEqual([true, "none"]);
    }
  });

  it("keep a tour's bubble pointing at its target, from inside the dock", () => {
    const s = popups(dock(360));
    s.scene.rect = { x: 0, y: 0, width: 360, height: 640 };
    s.scene.offsetWidth = 360;
    // The target is above the dock, so the bubble sits at the dock's top.
    const el = s.p.bubble({ target: { x: 170, y: 100, w: 20, h: 20 }, label: "B", content: s.content().c, loose: true }).el as unknown as Node;
    expect([el.classList.contains("popup-docked"), el.style.top, el.dataset.side]).toEqual([false, "304px", "below"]);
  });
});
