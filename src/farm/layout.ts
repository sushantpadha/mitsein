// The Gate's two sides and where everything stands on the Farm, in scene px (the Room's 176x144), with its solid map.
// Pure, and small: it is in the main bundle, as places and walks need it. The drawing is scene.ts, loaded when first
// needed. As in the Garden, a spot is a Character's top-left and a prop is placed by its feet.
import { animals, type AnimalId } from "../content/animals";
import { registerPoint, scenes, type SceneId } from "../layout-registry";
import { floor, type Floor } from "../paths";
import type { Box } from "../desk-layout";

type Pt = { x: number; y: number };

/** The Gate in the Garden's back fence, where a Character stands at it, and a step out from it. */
export const GARDEN_GATE: Pt = { x: 107, y: 40 };
export const GARDEN_GATE_SPOT: Pt = { x: 99, y: 30 };
export const GARDEN_GATE_PORCH: Pt = { x: 99, y: 38 };
/** The same Gate from the Farm, in the fence along the front. */
export const FARM_GATE: Pt = { x: 68, y: 144 };
export const FARM_GATE_SPOT: Pt = { x: 60, y: 126 };
export const FARM_GATE_PORCH: Pt = { x: 60, y: 112 };

/** The barn, the coop, the haystack and the trough, by their feet, and how wide and deep each is on the ground. */
export const BARN: Pt = { x: 34, y: 58 };
export const COOP: Pt = { x: 147, y: 56 };
export const HAY: Pt = { x: 78, y: 50 };
export const TROUGH: Pt = { x: 106, y: 48 };

/**
 * Where each animal lives (its feet), how far it roams from there each way, and where a Character stands to be with it:
 * it comes over to stand beside them. Close enough that walking there is walking up to it.
 */
export const STANDS: Record<AnimalId, { home: Pt; roam: [number, number]; spot: Pt }> = {
  "hen-1": { home: { x: 130, y: 78 }, roam: [6, 4], spot: { x: 108, y: 63 } },
  "hen-2": { home: { x: 152, y: 82 }, roam: [6, 4], spot: { x: 158, y: 67 } },
  "hen-3": { home: { x: 140, y: 112 }, roam: [7, 5], spot: { x: 146, y: 97 } },
  "cow-1": { home: { x: 28, y: 82 }, roam: [9, 3], spot: { x: 40, y: 67 } },
  "cow-2": { home: { x: 34, y: 116 }, roam: [10, 4], spot: { x: 46, y: 101 } },
  "sheep-1": { home: { x: 84, y: 78 }, roam: [6, 4], spot: { x: 93, y: 63 } },
  "sheep-2": { home: { x: 94, y: 112 }, roam: [8, 5], spot: { x: 103, y: 97 } },
};

/** Where a hen leaves her egg, in a nest by the coop, and a cow's pail stands (feet). A sheep's wool is on the sheep. */
export const GIFTS: Partial<Record<AnimalId, Pt>> = {
  "hen-1": { x: 130, y: 66 },
  "hen-2": { x: 146, y: 67 },
  "hen-3": { x: 162, y: 66 },
  "cow-1": { x: 10, y: 86 },
  "cow-2": { x: 14, y: 121 },
};

const foot = (p: Pt, w: number, h: number): Box => ({ x0: p.x - w / 2, y0: p.y - h, x1: p.x + w / 2, y1: p.y });

/** The Farm's solid map: its buildings, and the front fence but for the Gate. No animal is solid. */
export const farmFloor = (): Floor =>
  floor([], [
    foot(BARN, 60, 18),
    foot(COOP, 44, 16),
    foot(HAY, 18, 7),
    foot(TROUGH, 18, 5),
    { x0: 0, y0: 138, x1: FARM_GATE.x - 11, y1: 144 },
    { x0: FARM_GATE.x + 11, y0: 138, x1: 176, y1: 144 },
  ]);

/** Every place someone is meant to stand. */
export const farmSpots = (): [string, Pt][] => [
  ["Gate", FARM_GATE_SPOT],
  ["Gate porch", FARM_GATE_PORCH],
  ...animals.map((a): [string, Pt] => [a.name, STANDS[a.id].spot]),
];

if (import.meta.env.DEV) {
  scenes.set("farm", "Farm");
  const file = "src/farm/layout.ts";
  const code = (name: string) => (v: Pt) => `export const ${name}: Pt = { x: ${v.x}, y: ${v.y} };`;
  const prop = (name: string, v: Pt, el: string, scene: SceneId = "farm") => registerPoint(name, v, { anchor: "feet", file, scene, el, code: code(name) });
  const spot = (name: string, v: Pt, scene: SceneId = "farm") => registerPoint(name, v, { anchor: "topleft", layer: "spots", size: [16, 16], file, scene, code: code(name) });
  prop("GARDEN_GATE", GARDEN_GATE, "garden gate", "garden");
  spot("GARDEN_GATE_SPOT", GARDEN_GATE_SPOT, "garden");
  spot("GARDEN_GATE_PORCH", GARDEN_GATE_PORCH, "garden");
  prop("FARM_GATE", FARM_GATE, "farm gate");
  spot("FARM_GATE_SPOT", FARM_GATE_SPOT);
  spot("FARM_GATE_PORCH", FARM_GATE_PORCH);
  prop("BARN", BARN, "barn");
  prop("COOP", COOP, "coop");
  prop("HAY", HAY, "hay");
  prop("TROUGH", TROUGH, "trough");
  for (const { id, name } of animals) {
    const s = STANDS[id], gift = GIFTS[id];
    const line = () => `  "${id}": { home: { x: ${s.home.x}, y: ${s.home.y} }, roam: [${s.roam}], spot: { x: ${s.spot.x}, y: ${s.spot.y} } },`;
    registerPoint(`${name}'s home`, s.home, { anchor: "feet", file, scene: "farm", group: "STANDS", code: line });
    if (gift) registerPoint(`${name}'s gift`, gift, { anchor: "feet", file, scene: "farm", group: "GIFTS", code: () => `  "${id}": { x: ${gift.x}, y: ${gift.y} },` });
    registerPoint(`${name}'s spot`, s.spot, { anchor: "topleft", layer: "spots", size: [16, 16], file, scene: "farm", group: "STANDS", code: line });
  }
}
