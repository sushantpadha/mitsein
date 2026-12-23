import { describe, expect, it } from "vitest";
import { arcadeSpot, couchSpot, iso, propPlaces, standSpot } from "../src/desk-layout";
import { dragUV, handoff, migrate, type EditState, type Saved } from "../src/layout-editor";
import { entries, registerPoint } from "../src/layout-registry";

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
    expect(t).toContain("let SIT_IN = 16;");
    expect(t).toContain("export const COUCH_BLOCK: Box = { x0: COUCH.x - 24, y0: COUCH.y - 2, x1: COUCH.x + COUCH.w + 24, y1: COUCH.feet + 4 };");
    expect(t).toContain("export const FLOOR_EDGE = { side: 22, underDesks: 8, bottom: 2 };");
    expect(t).not.toContain("KICK");
    expect(t).toContain("- notebook (u, v 30, 8; room x 60, y 58): pages look open");
  });
});

/** Every registered value as the code had it before the registry. */
const DEFAULTS = {
  plant: [3.5, 2.5], bottle: [2, 10], monitor: [19, 0], keyboard: [25.5, 13.5], mouse: [31, 11], notebook: [14.5, 9], mug: [31, 2], cake: [30.5, 0],
  SIT_IN: 18,
  COUCH: { x: 55, y: 106, w: 66, h: 24, feet: 128 },
  COUCH_BLOCK: { x0: 54, y0: 108, x1: 122, y1: 129 },
  FLOOR_EDGE: { side: 1, underDesks: -2, bottom: 2 },
  KICK: { x: 65, y: 32 },
  DESK_SIGN: { x: 35, y: -5 },
  FOCUS_PLANT: { x: 141, y: 30 },
  REACH: 22,
  RADIO: { x: 130, y: 138 },
  ARCADE: { x: 26, y: 137 },
  REFILL_MACHINE: { x: 13, y: 46 },
  WATER_STATION: { x: 163, y: 46 },
  TALL_PLANT_LEFT: { x: 9, y: 140 },
  TALL_PLANT_RIGHT: { x: 167, y: 140 },
  XMAS_TREE: { x: 17, y: 142 },
  GIFTS: { x: 162, y: 142 },
  REFILL_SPOT: { x: 18, y: 32 },
  WATER_SPOT: { x: 144, y: 32 },
  REFILL_CUP: { x: 9, y: 36 },
  WATER_CUP: { x: 161, y: 39 },
  COUCH_SEAT: { x: 25, y: -1 },
  STAND_LEFT: { x: -21, y: -2 },
  STAND_RIGHT: { x: 2, y: -2 },
  ARCADE_QUEUE: { x: 8, y: -17 },
  // The Door and the Garden (src/garden/layout.ts).
  ROOM_DOOR: { x: 29, y: 39 }, ROOM_DOOR_SPOT: { x: 18, y: 28 }, GARDEN_DOOR: { x: 20, y: 41 }, GARDEN_DOOR_SPOT: { x: 12, y: 30 },
  ROOM_DOOR_PORCH: { x: 16, y: 56 }, GARDEN_DOOR_PORCH: { x: 12, y: 40 },
  PLOT_1: { x: 46, y: 68 }, PLOT_2: { x: 68, y: 68 }, PLOT_3: { x: 90, y: 68 }, PLOT_4: { x: 46, y: 96 }, PLOT_5: { x: 68, y: 96 }, PLOT_6: { x: 90, y: 96 },
  POND: { x: 118, y: 50, w: 52, h: 36 }, CAMPFIRE: { x: 136, y: 122 }, MAILBOX: { x: 42, y: 50 }, MAILBOX_SPOT: { x: 46, y: 36 },
  PANTRY: { x: 6, y: 47 }, PANTRY_SPOT: { x: 0, y: 46 },
  // Crop growth (content/crops.ts and garden/growth.ts).
  "carrot minutes": 100, "tomato minutes": 300, "sunflower minutes": 600, "water my own": 20, "water another's": 30, "rain boost": 20,
  MERCHANT: { x: 17, y: 100 }, MERCHANT_SPOT: { x: 10, y: 100 }, FESTIVAL: { x: 68, y: 132 }, TREE: { x: 163, y: 46 }, BUSH: { x: 167, y: 140 },
  DECOR_LAMP: { x: 31, y: 68 }, DECOR_BENCH: { x: 17, y: 137 }, DECOR_FENCE: { x: 92, y: 37 },
  FISHING_SPOTS_1: { x: 102, y: 56 }, FISHING_SPOTS_2: { x: 102, y: 72 }, FISHING_SPOTS_3: { x: 126, y: 86 }, FISHING_SPOTS_4: { x: 148, y: 86 },
  CAMPFIRE_SPOTS_1: { x: 112, y: 106 }, CAMPFIRE_SPOTS_2: { x: 144, y: 106 }, CAMPFIRE_SPOTS_3: { x: 128, y: 99 }, CAMPFIRE_SPOTS_4: { x: 128, y: 122 },
  FESTIVAL_SPOTS_1: { x: 38, y: 116 }, FESTIVAL_SPOTS_2: { x: 54, y: 126 }, FESTIVAL_SPOTS_3: { x: 72, y: 126 }, FESTIVAL_SPOTS_4: { x: 88, y: 116 },
};
const nothing: Saved = { values: {}, notes: [] };
const changed = (values: Saved["values"]) => handoff({ values, notes: [] }, nothing);

describe("registry", () => {
  it("registers the code's values unchanged", () => {
    expect(Object.fromEntries([...entries.values()].map((e) => [e.name, e.initial]))).toEqual(DEFAULTS);
  });
  it("keeps the seats where they were", () => {
    expect([couchSpot(0, 1), couchSpot(0, 2), couchSpot(1, 2)]).toEqual([{ x: 80, y: 105 }, { x: 73, y: 105 }, { x: 88, y: 105 }]);
    expect([0, 1, 2, 3].map(standSpot)).toEqual([{ x: 34, y: 104 }, { x: 123, y: 104 }, { x: 22, y: 104 }, { x: 135, y: 104 }]);
    expect([0, 3].map(arcadeSpot)).toEqual([{ x: 34, y: 120 }, { x: 48, y: 109 }]);
  });
});

describe("copy block by value type", () => {
  it("writes a Desk position under its group", () => {
    expect(changed({ mug: [30, 3] })).toBe("Layout Editor changes for src/desk-layout.ts:\npropPlaces:\n  mug: [30, 3],");
  });
  it("writes a number", () => {
    expect(changed({ SIT_IN: 20 })).toContain("let SIT_IN = 20;");
  });
  it("writes a box", () => {
    expect(changed({ KICK: { x: 70, y: 30 } })).toContain("export const KICK = { x: 70, y: 30 };");
  });
  it("writes points as the code declares them", () => {
    const t = changed({ RADIO: { x: 100, y: 130 }, FOCUS_PLANT: { x: 140, y: 31 }, TALL_PLANT_RIGHT: { x: 160, y: 140 }, STAND_LEFT: { x: -23, y: -2 } });
    expect(t).toContain("export const RADIO: Pt = { x: 100, y: 130 };");
    expect(t).toContain("export const FOCUS_PLANT = { x: 140, y: 31 };");
    expect(t).toContain("export const TALL_PLANT_RIGHT: Pt = { x: ROOM_W - 16, y: ROOM_H - 4 };");
    expect(t).toContain("export const STAND_LEFT: Pt = { x: -23, y: -2 };");
    expect(t).not.toContain("COUCH_BLOCK");
  });
  it("does not report the Couch block for moving with the Couch", () => {
    const t = changed({ COUCH: { x: 57, y: 108, w: 66, h: 24, feet: 130 }, COUCH_BLOCK: { x0: 56, y0: 110, x1: 124, y1: 131 } });
    expect(t).toContain("export const COUCH = { x: (ROOM_W - 66) / 2 + 2, y: 108, w: 66, h: 24, feet: 130 };");
    expect(t).not.toContain("COUCH_BLOCK");
  });
});

describe("saved state", () => {
  it("reads the shape saved before the registry", () => {
    const old = { ...base(), sitIn: 16, notes: [{ name: "rug", at: "room x 1, y 2", text: "redder" }] };
    old.props.mug = [31, 11];
    const s = migrate(JSON.parse(JSON.stringify(old)));
    expect(s.values).toMatchObject({ mug: [31, 11], SIT_IN: 16, COUCH_BLOCK: old.couch, FLOOR_EDGE: old.floor, KICK: old.kick });
    expect(s.notes).toEqual(old.notes);
    expect(migrate(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
  it("reads nothing as nothing", () => {
    expect(migrate(null)).toEqual(nothing);
    expect(migrate({ sitIn: 15 })).toEqual({ values: { SIT_IN: 15 }, notes: [] });
  });
});

// Last: these add to the registry.
describe("registering", () => {
  it("takes one registration to be copied, under its own file", () => {
    const BENCH = { x: 1, y: 2 };
    registerPoint("BENCH", BENCH, { anchor: "feet", el: "bench", file: "src/garden.ts" });
    expect(changed({ BENCH: { x: 3, y: 2 }, SIT_IN: 20 })).toBe(
      "Layout Editor changes for src/desk-layout.ts:\nlet SIT_IN = 20;\n\nLayout Editor changes for src/garden.ts:\nexport const BENCH = { x: 3, y: 2 };",
    );
  });
});
