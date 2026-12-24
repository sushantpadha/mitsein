// How the scenes join up: the Room, by the Door, to the Garden, and the Garden, by the Gate, to the Farm. A scene added
// here is one more side for each of its neighbours. Pure.
import { FARM_GATE_PORCH, FARM_GATE_SPOT, GARDEN_GATE_PORCH, GARDEN_GATE_SPOT } from "./farm/layout";
import { GARDEN_DOOR_PORCH, GARDEN_DOOR_SPOT, ROOM_DOOR_PORCH, ROOM_DOOR_SPOT } from "./garden/layout";
import type { SceneId } from "./layout-registry";

type Pt = { x: number; y: number };

export const sceneNames: Record<SceneId, string> = { room: "Room", garden: "Garden", farm: "Farm" };
/** ", in the Garden": said of someone who isn't in the Room. */
export const whereabouts = (s: SceneId) => (s === "room" ? "" : s === "garden" ? ", in the Garden" : ", at the Farm");

/** One side of a Door or Gate. */
export interface Side {
  /** Its thing in this scene. */
  thing: "door" | "garden-door" | "farm-gate" | "garden-gate";
  /** Where a Character stands at it, and a step out from it: where coming through leaves you. */
  spot: Pt;
  porch: Pt;
}
/** The way out of a scene, by the scene it leads to. */
const sides: Record<SceneId, Partial<Record<SceneId, Side>>> = {
  room: { garden: { thing: "door", spot: ROOM_DOOR_SPOT, porch: ROOM_DOOR_PORCH } },
  garden: {
    room: { thing: "garden-door", spot: GARDEN_DOOR_SPOT, porch: GARDEN_DOOR_PORCH },
    farm: { thing: "farm-gate", spot: GARDEN_GATE_SPOT, porch: GARDEN_GATE_PORCH },
  },
  farm: { garden: { thing: "garden-gate", spot: FARM_GATE_SPOT, porch: FARM_GATE_PORCH } },
};

/** The next scene on the way from `a` to `b`, which must differ: the Garden lies between the other two. */
export const nextTo = (a: SceneId, b: SceneId): SceneId => (sides[a][b] ? b : "garden");
/** The way out of `a` for `b`; any way out, for `a` itself. */
export const wayOut = (a: SceneId, b: SceneId): Side => sides[a][nextTo(a, b)] ?? Object.values(sides[a])[0];
/** How many Doors and Gates lie between. */
export const crossings = (a: SceneId, b: SceneId) => (a === b ? 0 : sides[a][b] ? 1 : 2);
/** Where someone sent to `to` from `from` ends up: a step in from the way they came. */
export const arrival = (from: SceneId, to: SceneId): Pt => wayOut(to, from).porch;
