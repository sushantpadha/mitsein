import { describe, expect, it } from "vitest";
import { iso, propPlaces } from "../src/desk-layout";
import { dragUV, handoff, type EditState } from "../src/layout-editor";

const base = (): EditState => ({
  props: structuredClone(propPlaces),
  sitIn: 14,
  couch: { x0: 33, y0: 104, x1: 145, y1: 132 },
  floor: { side: 20, underDesks: 8, bottom: 2 },
  kick: { x: 64, y: 32 },
  notes: [],
});

describe("dragUV", () => {
  it("inverts iso and snaps to 0.5", () => {
    const a = iso(30, 8), b = iso(33, 9.5);
    expect(dragUV([30, 8], b.x - a.x, b.y - a.y)).toEqual([33, 9.5]);
    expect(dragUV([30, 8], 0.1, 0.05)).toEqual([30, 8]);
  });
});

describe("handoff", () => {
  it("says so when nothing changed", () => {
    expect(handoff(base(), base())).toBe("No layout changes or notes.");
  });
  it("writes changed values as the code they replace, then notes", () => {
    const o = base(), s = base();
    s.props.mug = [31, 11];
    s.sitIn = 16;
    s.couch.x0 -= 2;
    s.floor.side = 22;
    s.notes.push({ name: "notebook", at: "u, v 30, 8; room x 60, y 58", text: "pages look open" });
    const t = handoff(s, o);
    expect(t).toContain("  mug: [31, 11],");
    expect(t).not.toContain("notebook: [");
    expect(t).toContain("const SIT_IN = 16;");
    expect(t).toMatch(/COUCH_BLOCK: Box = \{ x0: standSpot\(0\)\.x - \d+, y0: COUCH\.y [-+] \d+/);
    expect(t).toContain("export const FLOOR_EDGE = { side: 22, underDesks: 8, bottom: 2 };");
    expect(t).not.toContain("KICK");
    expect(t).toContain("- notebook (u, v 30, 8; room x 60, y 58): pages look open");
  });
});
