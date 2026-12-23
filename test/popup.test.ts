import { describe, expect, it } from "vitest";
import { INSET, MARGIN, placeBubble, WEDGE, type Box } from "../src/popup";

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

  it("takes the roomiest side, still on screen, when none fits", () => {
    const p = placeBubble(thing(170, 200), { w: 352, h: 500 }, screen);
    expect(p).toMatchObject({ side: "below", x: MARGIN, y: screen.h - 500 - MARGIN });
  });
});
