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
  REACH: 22,
  RADIO: { x: 130, y: 138 },
  ARCADE: { x: 26, y: 137 },
  REFILL_MACHINE: { x: 13, y: 46 },
  WATER_STATION: { x: 163, y: 46 },
  TALL_PLANT_LEFT: { x: 9, y: 140 },
  TALL_PLANT_RIGHT: { x: 167, y: 140 },
  XMAS_TREE: { x: 160, y: 141 },
  GIFTS: { x: 162, y: 142 },
  REFILL_SPOT: { x: 18, y: 32 },
  WATER_SPOT: { x: 144, y: 32 },
  REFILL_CUP: { x: 9, y: 36 },
  WATER_CUP: { x: 161, y: 39 },
  COUCH_SEAT: { x: 25, y: -1 },
  STAND_LEFT: { x: -21, y: -2 },
  STAND_RIGHT: { x: 2, y: -2 },
  ARCADE_QUEUE: { x: 8, y: -17 },
  BOOK: { x: 141, y: 30 },
  BOOK_SPOT: { x: 144, y: 52 },
  // The Door and the Garden (src/garden/layout.ts).
  ROOM_DOOR: { x: 29, y: 39 }, ROOM_DOOR_SPOT: { x: 18, y: 28 }, GARDEN_DOOR: { x: 20, y: 41 }, GARDEN_DOOR_SPOT: { x: 12, y: 30 },
  ROOM_DOOR_PORCH: { x: 16, y: 56 }, GARDEN_DOOR_PORCH: { x: 12, y: 40 },
  PLOT_1: { x: 46, y: 68 }, PLOT_2: { x: 68, y: 68 }, PLOT_3: { x: 90, y: 68 }, PLOT_4: { x: 46, y: 96 }, PLOT_5: { x: 68, y: 96 }, PLOT_6: { x: 90, y: 96 },
  POND: { x: 118, y: 50, w: 52, h: 36 }, CAMPFIRE: { x: 136, y: 122 }, MAILBOX: { x: 42, y: 50 }, MAILBOX_SPOT: { x: 46, y: 36 },
  PANTRY: { x: 6, y: 47 }, PANTRY_SPOT: { x: 0, y: 46 },
  "hen minutes": 100, "cow minutes": 200, "sheep minutes": 360,
  // Crop growth (content/crops.ts and garden/growth.ts).
  SIGN: { x: 170, y: 98 }, SIGN_SPOT: { x: 160, y: 100 },
  "bite wait min": 2, "bite wait max": 6, "fishing difficulty": 1,
  "carrot minutes": 100, "tomato minutes": 300, "sunflower minutes": 600, "strawberry minutes": 200, "tulip minutes": 150, "corn minutes": 400, "blueberry minutes": 240, "pumpkin minutes": 500, "grape minutes": 360, "snowdrop minutes": 80, "leek minutes": 180, "water my own": 20, "water another's": 30, "rain boost": 20,
  MERCHANT: { x: 17, y: 100 }, MERCHANT_SPOT: { x: 10, y: 100 }, FESTIVAL: { x: 68, y: 132 }, ROOM_BUNTING: { x: 37, y: 0 },
  LANTERNS_1: { x: 52, y: 6 }, LANTERNS_2: { x: 70, y: 13 }, LANTERNS_3: { x: 108, y: 5 }, LANTERNS_4: { x: 124, y: 13 }, LANTERNS_5: { x: 140, y: 4 }, LANTERNS_6: { x: 158, y: 12 }, LANTERNS_7: { x: 82, y: 2 }, LANTERNS_8: { x: 46, y: 14 },
  BUNTING_1: { x: 46, y: 25 }, BUNTING_2: { x: 101, y: 25 }, FESTIVAL_SIDES_1: { x: 44, y: 142 }, FESTIVAL_SIDES_2: { x: 93, y: 142 },
  LEDGES_LOFI_1: { x: 61, y: 32 }, LEDGES_LOFI_2: { x: 115, y: 32 }, LEDGES_OFFICE_1: { x: 62, y: 33 }, LEDGES_OFFICE_2: { x: 114, y: 33 },
  LEDGES_ROOFTOP_1: { x: 65, y: 32 }, LEDGES_ROOFTOP_2: { x: 112, y: 32 },
  LEDGES_CHRISTMAS_1: { x: 61, y: 32 }, LEDGES_CHRISTMAS_2: { x: 115, y: 32 }, LEDGES_BEACH_1: { x: 60, y: 46 }, LEDGES_BEACH_2: { x: 116, y: 46 }, LEDGES_COURT_1: { x: 51, y: 32 }, LEDGES_COURT_2: { x: 125, y: 32 }, LEDGES_ECLIPSE_1: { x: 61, y: 32 }, LEDGES_ECLIPSE_2: { x: 115, y: 32 }, TREE: { x: 163, y: 46 }, BUSH: { x: 167, y: 140 },
  // The Gate and the Farm (src/farm/layout.ts).
  GARDEN_GATE: { x: 107, y: 40 }, GARDEN_GATE_SPOT: { x: 99, y: 30 }, GARDEN_GATE_PORCH: { x: 99, y: 38 }, PATH_5: { x: 101, y: 39, w: 12, h: 13 },
  FARM_GATE: { x: 68, y: 144 }, FARM_GATE_SPOT: { x: 60, y: 126 }, FARM_GATE_PORCH: { x: 60, y: 112 },
  BARN: { x: 34, y: 58 }, COOP: { x: 147, y: 56 }, HAY: { x: 78, y: 50 }, TROUGH: { x: 106, y: 48 },
  "Pip's gift": { x: 130, y: 66 }, "Pip's home": { x: 130, y: 78 }, "Pip's spot": { x: 108, y: 63 },
  "Dot's gift": { x: 146, y: 67 }, "Dot's home": { x: 152, y: 82 }, "Dot's spot": { x: 158, y: 67 },
  "Maple's gift": { x: 162, y: 66 }, "Maple's home": { x: 140, y: 112 }, "Maple's spot": { x: 146, y: 97 },
  "Clover's gift": { x: 10, y: 86 }, "Clover's home": { x: 28, y: 82 }, "Clover's spot": { x: 40, y: 67 },
  "Bramble's gift": { x: 14, y: 121 }, "Bramble's home": { x: 34, y: 116 }, "Bramble's spot": { x: 46, y: 101 },
  "Wisp's home": { x: 84, y: 78 }, "Wisp's spot": { x: 93, y: 63 },
  "Fern's home": { x: 94, y: 112 }, "Fern's spot": { x: 103, y: 97 },
  // The Decoration places and where to stand at them; on a Desk, `propPlaces.decor`.
  decor: [10, 1],
  // Where a served Dish sits.
  dish: [24, 4],
  PLACE_WALL_LEFT: { x: 10, y: 25 }, PLACE_WALL_RIGHT: { x: 161, y: 25 }, PLACE_RUG_LEFT: { x: 16, y: 96 }, PLACE_RUG_RIGHT: { x: 160, y: 96 }, PLACE_LAMP_LEFT: { x: 7, y: 74 }, PLACE_LAMP_RIGHT: { x: 169, y: 74 },
  SPOT_WALL_LEFT: { x: 3, y: 44 }, SPOT_WALL_RIGHT: { x: 157, y: 44 }, SPOT_RUG_LEFT: { x: 8, y: 73 }, SPOT_RUG_RIGHT: { x: 152, y: 73 }, SPOT_LAMP_LEFT: { x: 13, y: 58 }, SPOT_LAMP_RIGHT: { x: 147, y: 58 },
  SPOT_GARDEN_PATH: { x: 23, y: 68 }, SPOT_GARDEN_LAWN: { x: 24, y: 118 }, SPOT_GARDEN_FENCE: { x: 84, y: 36 },
  DECOR_LAMP: { x: 31, y: 68 }, DECOR_BENCH: { x: 17, y: 137 }, DECOR_FENCE: { x: 92, y: 37 },
  FISHING_SPOTS_1: { x: 102, y: 56 }, FISHING_SPOTS_2: { x: 102, y: 72 }, FISHING_SPOTS_3: { x: 126, y: 86 }, FISHING_SPOTS_4: { x: 148, y: 86 },
  CAMPFIRE_SPOTS_1: { x: 112, y: 106 }, CAMPFIRE_SPOTS_2: { x: 144, y: 106 }, CAMPFIRE_SPOTS_3: { x: 128, y: 99 }, CAMPFIRE_SPOTS_4: { x: 128, y: 122 },
  HOUSE: { x: 0, y: 2 }, GARDEN_WINDOW: { x: 30, y: 20 }, FENCE: { x: 44, y: 27 }, TREELINE: { x: 44, y: 17 },
  PATH_1: { x: 14, y: 39, w: 14, h: 15 }, PATH_2: { x: 16, y: 46, w: 92, h: 10 }, PATH_3: { x: 96, y: 50, w: 12, h: 62 }, PATH_4: { x: 40, y: 112, w: 66, h: 7 },
  STONES_1: { x: 20, y: 42 }, STONES_2: { x: 19, y: 49 }, STONES_3: { x: 30, y: 50 }, STONES_4: { x: 44, y: 49 }, STONES_5: { x: 58, y: 51 }, STONES_6: { x: 73, y: 50 }, STONES_7: { x: 88, y: 49 }, STONES_8: { x: 101, y: 56 }, STONES_9: { x: 100, y: 68 }, STONES_10: { x: 103, y: 80 }, STONES_11: { x: 99, y: 92 }, STONES_12: { x: 101, y: 104 }, STONES_13: { x: 88, y: 114 }, STONES_14: { x: 72, y: 115 }, STONES_15: { x: 55, y: 114 }, STONES_16: { x: 44, y: 115 },
  FLOWERS_1: { x: 4, y: 56 }, FLOWERS_2: { x: 9, y: 62 }, FLOWERS_3: { x: 3, y: 74 }, FLOWERS_4: { x: 110, y: 41 }, FLOWERS_5: { x: 116, y: 44 }, FLOWERS_6: { x: 164, y: 90 }, FLOWERS_7: { x: 157, y: 98 }, FLOWERS_8: { x: 30, y: 130 }, FLOWERS_9: { x: 112, y: 134 }, FLOWERS_10: { x: 106, y: 138 }, FLOWERS_11: { x: 52, y: 140 }, FLOWERS_12: { x: 60, y: 41 }, FLOWERS_13: { x: 4, y: 114 },
  TUFTS_1: { x: 34, y: 60 }, TUFTS_2: { x: 6, y: 88 }, TUFTS_3: { x: 108, y: 96 }, TUFTS_4: { x: 160, y: 74 }, TUFTS_5: { x: 86, y: 122 }, TUFTS_6: { x: 36, y: 108 }, TUFTS_7: { x: 120, y: 140 }, TUFTS_8: { x: 150, y: 134 }, TUFTS_9: { x: 70, y: 136 }, TUFTS_10: { x: 10, y: 68 },
  FESTIVAL_SPOTS_1: { x: 25, y: 122 }, FESTIVAL_SPOTS_2: { x: 54, y: 126 }, FESTIVAL_SPOTS_3: { x: 72, y: 126 }, FESTIVAL_SPOTS_4: { x: 97, y: 122 },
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
    const t = changed({ RADIO: { x: 100, y: 130 }, WATER_STATION: { x: 162, y: 47 }, TALL_PLANT_RIGHT: { x: 160, y: 140 }, STAND_LEFT: { x: -23, y: -2 } });
    expect(t).toContain("export const RADIO: Pt = { x: 100, y: 130 };");
    expect(t).toContain("export const WATER_STATION = { x: 162, y: 47 };");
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
