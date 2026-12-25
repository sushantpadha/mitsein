// The places for Decorations: nine shared ones, and one on each Desk (`propPlaces.decor`). Pure, and in the main bundle;
// the drawing is decor-scene.ts and the picker decor-ui.ts. No piece is solid, so none changes a walk.
import { decorationOf, slotOf, type Slot } from "./content/decorations";
import { DESK_W, iso, propPlaces, type Box } from "./desk-layout";
import { DECOR } from "./garden/layout";
import { registerPoint, type SceneId } from "./layout-registry";
import type { MemberView } from "./view-model";

type Pt = { x: number; y: number };

export interface DecorPlace {
  id: string;
  scene: SceneId;
  slot: Exclude<Slot, "desk">;
  label: string;
  /** Where the piece stands: its bottom centre. */
  at: Pt;
  /** Where a Character stands (its top-left) to change it. */
  spot: Pt;
}

/** A place's tap box, the largest piece of its slot. */
export const SLOT_SIZE: Record<DecorPlace["slot"], [number, number]> = { wall: [16, 16], rug: [26, 14], lamp: [12, 22], garden: [14, 18] };

const place = (id: string, label: string, at: Pt, spot: Pt, scene: SceneId = "room"): DecorPlace => ({ id, scene, slot: slotOf(id) as DecorPlace["slot"], label, at, spot });
/** In the order they're listed, and in which a piece stored twice is shown. The rules name the same ids. */
export const decorPlaces: DecorPlace[] = [
  place("wall-left", "Left wall", { x: 10, y: 25 }, { x: 3, y: 44 }),
  place("wall-right", "Right wall", { x: 161, y: 25 }, { x: 157, y: 44 }),
  place("rug-left", "Left floor", { x: 16, y: 96 }, { x: 8, y: 73 }),
  place("rug-right", "Right floor", { x: 160, y: 96 }, { x: 152, y: 73 }),
  place("lamp-left", "Left corner", { x: 7, y: 74 }, { x: 13, y: 58 }),
  place("lamp-right", "Right corner", { x: 169, y: 74 }, { x: 147, y: 58 }),
  place("garden-path", "By the path", DECOR.lamp, { x: 23, y: 68 }, "garden"),
  place("garden-lawn", "Lawn corner", DECOR.bench, { x: 24, y: 118 }, "garden"),
  place("garden-fence", "By the fence", DECOR.fence, { x: 84, y: 36 }, "garden"),
];

export const placeBox = ({ at, slot }: DecorPlace): Box => {
  const [w, h] = SLOT_SIZE[slot];
  return { x0: at.x - w / 2, y0: at.y - h, x1: at.x + w / 2, y1: at.y };
};

/** What each shared place shows: its stored kind, one place to a piece (the first). Places this build lacks are left out. */
export function shownDecor(stored: Record<string, string> = {}): Record<string, string> {
  const out: Record<string, string> = {}, used = new Set<string>();
  for (const { id } of decorPlaces) {
    const kind = stored[id];
    if (kind && !used.has(kind)) (used.add(kind), (out[id] = kind));
  }
  return out;
}

/** My Desk's place, beside the shared ones. */
export const DESK = "desk";
/** A Desk piece is too small to press, so its mark is larger than it. */
const DESK_MARK = 14;

export const pieceName = (kind: string | undefined) => (!kind ? "empty" : (decorationOf(kind)?.name ?? "something newer (reload to see it)"));

/** What is marked while decorating: every shared place and my own Desk, where it is (scene px) and what it's called. */
export function decorMarks(view: { decor: Record<string, string>; deskDecor: Record<string, string>; members: Pick<MemberView, "uid" | "isMe" | "spot">[] }) {
  const me = view.members.find((m) => m.isMe);
  const mark = (id: string, scene: SceneId, label: string, kind: string | undefined, box: Box) => ({ id, scene, label: `${label}: ${pieceName(kind)}`, box });
  const marks = decorPlaces.map((p) => mark(p.id, p.scene, p.label, view.decor[p.id], placeBox(p)));
  if (!me) return marks;
  const at = iso(...propPlaces.decor);
  // A right-hand Desk is mirrored.
  const x = me.spot.desk.x + (me.spot.mirror ? DESK_W - at.x : at.x), y = me.spot.desk.y + at.y - 3;
  const half = DESK_MARK / 2;
  // Before the Garden's, so that the keyboard goes through the Room first.
  marks.splice(marks.findIndex((m) => m.scene !== "room"), 0, mark(DESK, "room", "Your Desk", view.deskDecor[me.uid], { x0: x - half, y0: y - half, x1: x + half, y1: y + half }));
  return marks;
}

/** The owned kinds this build knows that go in a `slot` place. */
export const fitting = (owned: Record<string, unknown>, slot: Slot) => Object.keys(owned).filter((k) => slotOf(k) === slot && decorationOf(k));

/**
 * The place a floor tap at `p` in `scene` opens: one it is inside that shows a piece. An empty place takes no tap, nor
 * does a rug, which people walk on: those are changed while decorating (Timer's "Decorate").
 */
export function placeAt(view: { decor: Record<string, string> }, scene: SceneId, p: Pt) {
  return decorPlaces.find((d) => {
    const kind = view.decor[d.id];
    if (d.scene !== scene || d.slot === "rug" || !kind || !decorationOf(kind)) return false;
    const b = placeBox(d);
    return p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1;
  });
}

/** Whether what belongs to `scene` is in sight, to point a bubble at; a Desk's (no place) is in the Room. */
export const inSight = (place: DecorPlace | undefined, shown: SceneId) => (place?.scene ?? "room") === shown;

/**
 * Whether my Character stands at `d`'s spot, or on the way there: it really is there, or my Place is the spot and in
 * effect (beside it, when the spot is taken). A stored Place a Break Activity has since overridden doesn't count.
 */
export const standsAtPlace = ({ where, place }: Pick<MemberView, "where" | "place">, d: DecorPlace) =>
  where.scene === d.scene && ((where.placed && place?.x === d.spot.x && place.y === d.spot.y) || Math.hypot(where.at.x - d.spot.x, where.at.y - d.spot.y) <= 2);

if (import.meta.env.DEV) {
  const file = "src/decor.ts";
  for (const d of decorPlaces) {
    const name = d.id.replace("-", "_").toUpperCase();
    // Either handle prints the place's whole line.
    const pt = (v: Pt) => `{ x: ${v.x}, y: ${v.y} }`;
    const code = () => `  place("${d.id}", "${d.label}", ${d.scene === "garden" ? `DECOR.${d.id === "garden-lawn" ? "bench" : d.id.slice(7)}, ${pt(d.spot)}, "garden"` : `${pt(d.at)}, ${pt(d.spot)}`}),`;
    // The Garden's three are where `DECOR` already registers them.
    if (d.scene === "room") registerPoint(`PLACE_${name}`, d.at, { anchor: "feet", file, size: SLOT_SIZE[d.slot], el: `decor ${d.id}`, group: "decorPlaces", code });
    registerPoint(`SPOT_${name}`, d.spot, { anchor: "topleft", layer: "spots", size: [16, 16], file, scene: d.scene, group: "decorPlaces", code });
  }
}
