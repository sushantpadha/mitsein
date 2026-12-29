// Pooled, anywhere-placeable Decorations: resolving `decorSpots` (with read-only fallback to legacy `decor`),
// clamping a piece inside the 176×144 scene, stacking depth, and my Desk's personal mark (`propPlaces.decor`).
// Pure, and in the main bundle; the drawing is decor-scene.ts and Decorate mode is decor-ui.ts. No piece is solid.
import { decorationOf, slotOf } from "./content/decorations";
import { DESK_W, floorZ, iso, propPlaces, ROOM_H, ROOM_W, type Box } from "./desk-layout";
import { DECOR } from "./garden/layout";
import type { SceneId } from "./layout-registry";
import type { MemberView } from "./view-model";

type Pt = { x: number; y: number };

/** Where a free-placed Decoration stands: its bottom centre, in scene px (integers). */
export interface DecorSpot {
  scene: SceneId;
  x: number;
  y: number;
}

/** Stored `decorSpots`: a spot, or `false` when explicitly put away (so legacy `decor` does not bring it back). */
export type RawDecorSpots = Record<string, DecorSpot | false>;

/** A furniture or building box and its own z-index, so a piece whose foot rests on it draws on top. */
export interface Surface {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  z: number;
}

/**
 * Legacy fixed places, read only as a fallback for pieces with no `decorSpots` entry.
 * Hand-tuned coordinates: do not move them.
 */
export const LEGACY_PLACES: { id: string; scene: SceneId; at: Pt }[] = [
  { id: "wall-left", scene: "room", at: { x: 10, y: 25 } },
  { id: "wall-right", scene: "room", at: { x: 161, y: 25 } },
  { id: "rug-left", scene: "room", at: { x: 16, y: 96 } },
  { id: "rug-right", scene: "room", at: { x: 160, y: 96 } },
  { id: "lamp-left", scene: "room", at: { x: 7, y: 74 } },
  { id: "lamp-right", scene: "room", at: { x: 169, y: 74 } },
  { id: "garden-path", scene: "garden", at: DECOR.lamp },
  { id: "garden-lawn", scene: "garden", at: DECOR.bench },
  { id: "garden-fence", scene: "garden", at: DECOR.fence },
];

const isScene = (s: unknown): s is SceneId => s === "room" || s === "garden" || s === "farm";

/**
 * Resolves what is currently placed by kind. Explicit `decorSpots` entries always win (`false` means put away).
 * A piece with no `decorSpots` entry that a legacy `decor` place holds stays at that place's `at` point.
 * Unknown kinds (from a newer version) are kept so callers don't lose them; `decor-scene.ts` skips drawing them.
 */
export function resolveDecor(spots: RawDecorSpots = {}, legacy: Record<string, string> = {}): Record<string, DecorSpot> {
  const out: Record<string, DecorSpot> = {};
  for (const [kind, spot] of Object.entries(spots)) {
    if (spot && typeof spot === "object" && isScene(spot.scene) && Number.isFinite(spot.x) && Number.isFinite(spot.y)) {
      out[kind] = { scene: spot.scene, x: Math.round(spot.x), y: Math.round(spot.y) };
    }
  }
  const used = new Set<string>();
  for (const p of LEGACY_PLACES) {
    const kind = legacy[p.id];
    if (!kind || used.has(kind)) continue;
    used.add(kind);
    if (!Object.hasOwn(spots, kind)) out[kind] = { scene: p.scene, x: p.at.x, y: p.at.y };
  }
  return out;
}

/** Clamps a piece's bottom centre `(x, y)` so its entire `size` sprite stays inside the 176×144 scene, as integers. */
export function clampSpot(x: number, y: number, size: { w: number; h: number }): Pt {
  const left = Math.max(0, Math.min(ROOM_W - size.w, Math.round(x - size.w / 2)));
  const top = Math.max(0, Math.min(ROOM_H - size.h, Math.round(y - size.h)));
  return { x: left + Math.floor(size.w / 2), y: top + size.h };
}

/**
 * Depth for a Decoration with bottom centre `(x, y)`. Rugs always lie under people (`z = 1`); everything else stacks
 * by its bottom edge (`floorZ`), raised just above any furniture surface its foot rests on.
 */
export function decorZ(kind: string, x: number, y: number, surfaces: Surface[]): number {
  if (slotOf(kind) === "rug") return 1;
  let z = floorZ(y);
  for (const s of surfaces) {
    if (x >= s.x0 && x <= s.x1 && y >= s.y0 && y <= s.y1 && s.z >= z) z = s.z + 1;
  }
  return z;
}

/** My Desk's personal Decoration spot, kept alongside free placement. */
export const DESK = "desk";
/** A Desk piece is too small to press easily, so its mark is larger than it. */
const DESK_MARK = 14;

export const pieceName = (kind: string | undefined) => (!kind ? "empty" : (decorationOf(kind)?.name ?? "something newer (reload to see it)"));

/** The owned desk-kind pieces this build knows (for the personal Desk picker). */
export const deskKinds = (owned: Record<string, unknown>) => Object.keys(owned).filter((k) => slotOf(k) === "desk" && decorationOf(k));

/** The owned pieces this build knows that aren't currently placed in the scene (for the Decorate tray). */
export const trayKinds = (owned: Record<string, unknown>, placed: Record<string, DecorSpot>) =>
  Object.keys(owned)
    .filter((k) => decorationOf(k) && !Object.hasOwn(placed, k))
    .sort();

/** Where the mark on my own Desk sits (in Room px), or undefined when I'm not in the view. */
export function deskMark(view: { deskDecor: Record<string, string>; members: Pick<MemberView, "uid" | "isMe" | "spot">[] }): { label: string; box: Box } | undefined {
  const me = view.members.find((m) => m.isMe);
  if (!me) return undefined;
  const at = iso(...propPlaces.decor);
  // A right-hand Desk is mirrored.
  const x = me.spot.desk.x + (me.spot.mirror ? DESK_W - at.x : at.x), y = me.spot.desk.y + at.y - 3;
  const half = DESK_MARK / 2;
  return { label: `Your Desk: ${pieceName(view.deskDecor[me.uid])}`, box: { x0: x - half, y0: y - half, x1: x + half, y1: y + half } };
}
