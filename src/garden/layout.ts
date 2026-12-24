// The Door's two sides and where everything stands in the Garden, in scene px (the Room's 176x144), with the Garden's
// solid map. Pure, and small: it is in the main bundle, as places and walks need it. The drawing is scene.ts, loaded
// when first needed. A spot is a Character's top-left; a prop is placed by its feet (bottom-centre) unless it says.
import { register, registerPoint, scenes, type SceneId } from "../layout-registry";
import { floor, type Floor } from "../paths";
import type { Box } from "../desk-layout";

type Pt = { x: number; y: number };

/** The Door on the Room's back wall, between the Refill Machine and the window, and where a Character stands at it. */
export const ROOM_DOOR: Pt = { x: 29, y: 39 };
export const ROOM_DOOR_SPOT: Pt = { x: 18, y: 28 };
/** The same Door from outside, in the house wall. */
export const GARDEN_DOOR: Pt = { x: 20, y: 41 };
export const GARDEN_DOOR_SPOT: Pt = { x: 12, y: 30 };
export const doorSpot = (scene: SceneId) => (scene === "garden" ? GARDEN_DOOR_SPOT : ROOM_DOOR_SPOT);
/**
 * A step out from the Door on each side: where coming through leaves you. In the Room, walks to the Door also line up
 * here and go straight up, past the Refill Machine and the Desks, rather than all the way round them.
 */
export const ROOM_DOOR_PORCH: Pt = { x: 16, y: 56 };
export const GARDEN_DOOR_PORCH: Pt = { x: 12, y: 40 };
export const doorPorch = (scene: SceneId) => (scene === "garden" ? GARDEN_DOOR_PORCH : ROOM_DOOR_PORCH);

/** A Plot's soil, centred on each of `PLOTS`; its tender stands just below. */
export const PLOT = { w: 16, h: 12 };
export const PLOTS: Pt[] = [
  { x: 46, y: 68 }, { x: 68, y: 68 }, { x: 90, y: 68 },
  { x: 46, y: 96 }, { x: 68, y: 96 }, { x: 90, y: 96 },
];
export const plotBox = (p: Pt): Box => ({ x0: p.x - PLOT.w / 2, y0: p.y - PLOT.h / 2, x1: p.x + PLOT.w / 2, y1: p.y + PLOT.h / 2 });
export const plotSpot = (p: Pt): Pt => ({ x: p.x - 8, y: p.y + PLOT.h / 2 - 2 });

/** The Pond's water, by its top-left. */
export const POND = { x: 118, y: 50, w: 52, h: 36 };
export const FISHING_SPOTS: Pt[] = [{ x: 102, y: 56 }, { x: 102, y: 72 }, { x: 126, y: 86 }, { x: 148, y: 86 }];
/** Which way an angler at each spot faces, towards the water. */
export const FISHING_FACES: ("left" | "right")[] = ["right", "right", "right", "left"];
/** The Pond's sign, by its feet, and a place to stand by it. */
export const SIGN: Pt = { x: 170, y: 98 };
export const SIGN_SPOT: Pt = { x: 160, y: 100 };
export const CAMPFIRE: Pt = { x: 136, y: 122 };
/** Sitting round the fire: left, right, behind and in front. */
export const CAMPFIRE_SPOTS: Pt[] = [{ x: 112, y: 106 }, { x: 144, y: 106 }, { x: 128, y: 99 }, { x: 128, y: 122 }];
/** Which way a cook at each spot faces. */
export const CAMPFIRE_FACES: ("left" | "right" | "front")[] = ["right", "left", "front", "front"];
export const MAILBOX: Pt = { x: 42, y: 50 };
export const MAILBOX_SPOT: Pt = { x: 46, y: 36 };
/** The Pantry's crate, against the house wall left of the Door, and where a Character stands to open it. */
export const PANTRY: Pt = { x: 6, y: 47 };
export const PANTRY_SPOT: Pt = { x: 0, y: 46 };
/** The Merchant's snail, and where its customer stands. */
export const MERCHANT: Pt = { x: 17, y: 100 };
export const MERCHANT_SPOT: Pt = { x: 10, y: 100 };
/** The festival's centre (a blanket, long table, lanterns or snowman), on the open lawn, and places round it. */
export const FESTIVAL: Pt = { x: 68, y: 132 };
export const FESTIVAL_SPOTS: Pt[] = [{ x: 25, y: 122 }, { x: 54, y: 126 }, { x: 72, y: 126 }, { x: 97, y: 122 }];
/** The festival's lanterns in the sky right of the house (top-lefts), its bunting along the fence, and what stands by it. */
export const LANTERNS: Pt[] = [{ x: 52, y: 6 }, { x: 70, y: 13 }, { x: 108, y: 5 }, { x: 124, y: 13 }, { x: 140, y: 4 }, { x: 158, y: 12 }, { x: 82, y: 2 }, { x: 46, y: 14 }];
export const BUNTING: Pt[] = [{ x: 46, y: 25 }, { x: 101, y: 25 }];
export const FESTIVAL_SIDES: Pt[] = [{ x: 44, y: 142 }, { x: 93, y: 142 }];
/** In the Room: the bunting's left end along the back wall, and what stands on each theme's window ledge (by its feet). */
export const ROOM_BUNTING: Pt = { x: 37, y: 0 };
export const LEDGES: Record<"lofi" | "office" | "christmas" | "beach", Pt[]> = {
  lofi: [{ x: 61, y: 32 }, { x: 115, y: 32 }],
  office: [{ x: 62, y: 33 }, { x: 114, y: 33 }],
  christmas: [{ x: 61, y: 32 }, { x: 115, y: 32 }],
  beach: [{ x: 60, y: 46 }, { x: 116, y: 46 }],
};
/** Places kept for Decorations: a path lamp, a bench, and one on the fence. */
export const DECOR = { lamp: { x: 31, y: 68 }, bench: { x: 17, y: 137 }, fence: { x: 92, y: 37 } };
/** The tree and bush that frame the lawn. */
export const TREE: Pt = { x: 163, y: 46 };
export const BUSH: Pt = { x: 167, y: 140 };

/** A prop's footprint: `w` wide and `h` deep, at its feet. */
const foot = (p: Pt, w: number, h: number): Box => ({ x0: p.x - w / 2, y0: p.y - h, x1: p.x + w / 2, y1: p.y });

/** The Garden's solid map: the Pond, the Campfire and the posts are solid; Plots can be crossed but not stood on. */
export function gardenFloor(): Floor {
  const { x, y, w, h } = POND;
  return floor(
    [],
    [
      // The Pond's oval, as a cross of two boxes.
      { x0: x, y0: y + 8, x1: x + w, y1: y + h - 7 },
      { x0: x + 7, y0: y, x1: x + w - 7, y1: y + h },
      foot(CAMPFIRE, 14, 7),
      foot(SIGN, 8, 4),
      foot(MAILBOX, 6, 4),
      foot(PANTRY, 12, 5),
      foot(TREE, 10, 6),
      foot(BUSH, 14, 7),
    ],
    PLOTS.map(plotBox),
  );
}

/** Every place someone is meant to stand. */
export const gardenSpots = (): [string, Pt][] => [
  ["Door", GARDEN_DOOR_SPOT],
  ["Door porch", GARDEN_DOOR_PORCH],
  ...PLOTS.map((p, i): [string, Pt] => [`Plot ${i + 1}`, plotSpot(p)]),
  ...FISHING_SPOTS.map((p, i): [string, Pt] => [`Pond ${i + 1}`, p]),
  ...CAMPFIRE_SPOTS.map((p, i): [string, Pt] => [`Campfire ${i + 1}`, p]),
  ["Mailbox", MAILBOX_SPOT],
  ["Pond sign", SIGN_SPOT],
  ["Pantry", PANTRY_SPOT],
  ["Merchant", MERCHANT_SPOT],
  ...FESTIVAL_SPOTS.map((p, i): [string, Pt] => [`Festival ${i + 1}`, p]),
];

if (import.meta.env.DEV) {
  scenes.set("garden", "Garden");
  const file = "src/garden/layout.ts";
  const decl = (name: string) => (v: Pt) => `export const ${name}: Pt = { x: ${v.x}, y: ${v.y} };`;
  const prop = (name: string, v: Pt, el?: string, scene: SceneId = "garden", also?: string) =>
    registerPoint(name, v, { anchor: "feet", file, scene, also, code: decl(name), ...(el ? { el } : { size: [10, 8] }) });
  const spot = (name: string, v: Pt, code = decl(name), scene: SceneId = "garden") =>
    registerPoint(name, v, { anchor: "topleft", layer: "spots", size: [16, 16], file, scene, code });
  prop("ROOM_DOOR", ROOM_DOOR, "door", "room", "[data-hut]");
  spot("ROOM_DOOR_SPOT", ROOM_DOOR_SPOT, decl("ROOM_DOOR_SPOT"), "room");
  spot("ROOM_DOOR_PORCH", ROOM_DOOR_PORCH, decl("ROOM_DOOR_PORCH"), "room");
  spot("GARDEN_DOOR_PORCH", GARDEN_DOOR_PORCH);
  prop("GARDEN_DOOR", GARDEN_DOOR, "garden door");
  spot("GARDEN_DOOR_SPOT", GARDEN_DOOR_SPOT);
  PLOTS.forEach((p, i) =>
    registerPoint(`PLOT_${i + 1}`, p, { anchor: "topleft", file, scene: "garden", el: `plot ${i + 1}`, group: "PLOTS", code: (v) => `  { x: ${v.x}, y: ${v.y} }, // ${i + 1}` }),
  );
  register<typeof POND>({
    type: "point", name: "POND", file, scene: "garden", anchor: "topleft", layer: "furniture", el: "pond", also: "[data-reeds]",
    get: () => POND,
    set: (v) => void Object.assign(POND, v),
    code: (v) => `export const POND = { x: ${v.x}, y: ${v.y}, w: ${v.w}, h: ${v.h} };`,
  });
  prop("SIGN", SIGN, "pond sign");
  spot("SIGN_SPOT", SIGN_SPOT);
  prop("CAMPFIRE", CAMPFIRE, "campfire");
  prop("MAILBOX", MAILBOX, "mailbox");
  spot("MAILBOX_SPOT", MAILBOX_SPOT);
  prop("PANTRY", PANTRY, "pantry");
  spot("PANTRY_SPOT", PANTRY_SPOT);
  prop("MERCHANT", MERCHANT, "merchant");
  spot("MERCHANT_SPOT", MERCHANT_SPOT);
  prop("FESTIVAL", FESTIVAL, "festival");
  const list = (name: string, items: Pt[], scene: SceneId, anchor: "topleft" | "feet", el: (i: number) => string) =>
    items.forEach((p, i) => registerPoint(`${name}_${i + 1}`, p, { anchor, file, scene, el: el(i), group: name, code: (v) => `  { x: ${v.x}, y: ${v.y} }, // ${i + 1}` }));
  list("LANTERNS", LANTERNS, "garden", "topleft", (i) => `lantern ${i + 1}`);
  list("BUNTING", BUNTING, "garden", "topleft", (i) => `bunting ${i + 1}`);
  list("FESTIVAL_SIDES", FESTIVAL_SIDES, "garden", "feet", (i) => `festival side ${i + 1}`);
  registerPoint("ROOM_BUNTING", ROOM_BUNTING, { anchor: "topleft", file, scene: "room", el: "room bunting", code: decl("ROOM_BUNTING") });
  // One handle each way: the themes share names, and the one drawn moves.
  for (const [theme, at] of Object.entries(LEDGES)) list(`LEDGES_${theme.toUpperCase()}`, at, "room", "feet", (i) => `${theme} ledge ${i + 1}`);
  prop("TREE", TREE, "tree");
  prop("BUSH", BUSH, "bush");
  for (const [k, v] of Object.entries(DECOR))
    registerPoint(`DECOR_${k.toUpperCase()}`, v, { anchor: "feet", file, scene: "garden", size: [10, 8], group: "DECOR", also: `[data-name="${k} stone"]`, code: (p) => `  ${k}: { x: ${p.x}, y: ${p.y} },` });
  for (const [name, list] of [["FISHING_SPOTS", FISHING_SPOTS], ["CAMPFIRE_SPOTS", CAMPFIRE_SPOTS], ["FESTIVAL_SPOTS", FESTIVAL_SPOTS]] as const)
    list.forEach((p, i) =>
      registerPoint(`${name}_${i + 1}`, p, { anchor: "topleft", layer: "spots", size: [16, 16], file, scene: "garden", group: name, code: (v) => `  { x: ${v.x}, y: ${v.y} }, // ${i + 1}` }),
    );
}
