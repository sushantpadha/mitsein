// The things in a scene that can be used: tap picking, the "Go to" list, the `?edit` overlay and check:sandbox all read
// this one table. Pure; boxes come from the live layout values. A new thing is a new row.
import { furniture, spriteSize } from "./assets";
import { CAMPFIRE, CAMPFIRE_SPOTS, FESTIVAL, FESTIVAL_SPOTS, FISHING_SPOTS, GARDEN_DOOR, GARDEN_DOOR_SPOT, MAILBOX, MAILBOX_SPOT, MERCHANT, MERCHANT_SPOT, PANTRY, PANTRY_SPOT, plotBox, plotSpot, PLOTS, POND, SIGN, SIGN_SPOT, ROOM_DOOR, ROOM_DOOR_SPOT } from "./garden/layout";
import { animals, fullName, species, type AnimalId } from "./content/animals";
import { FARM_GATE, FARM_GATE_SPOT, GARDEN_GATE, GARDEN_GATE_SPOT, STANDS } from "./farm/layout";
import { ARCADE, arcadeSpot, BOOK, BOOK_SPOT, COUCH, couchSpot, DESK_H, deskLayout, DESK_W, footballSpot, GAMES_TABLE, GAMES_TABLE_SPOT, RADIO, REFILL_MACHINE, REFILL_SPOT, WATER_SPOT, WATER_STATION, type Box, type DeskSpot } from "./desk-layout";
import { register, type SceneId } from "./layout-registry";
import type { Vessel } from "./room-client";
import type { BreakActivity, Timer } from "./timers";

type Pt = { x: number; y: number };

/** A tap picks the nearest usable thing within this many CSS px of it. */
export let REACH = 22;
if (import.meta.env.DEV)
  register<number>({ type: "number", name: "REACH", file: "src/things.ts", min: 0, max: 48, step: 1, get: () => REACH, set: (v) => void (REACH = v), code: (v) => `export let REACH = ${v};` });

/** "always": quick gestures. "walk": anywhere you can walk. "break": only on a Break. */
export type When = "always" | "walk" | "break";
/** What using a thing does now: it works, it offers to start a Break first, or nothing. */
export const canUse = (when: When, phase: Timer["phase"]): "yes" | "offer" | "no" =>
  when === "always" ? "yes" : phase === "focus" ? "no" : when === "break" && phase === "none" ? "offer" : "yes";

/** What a table's boxes and spots are worked out from: my Desk, the Football's feet and the animals' (at home if not said). */
export interface ThingCtx {
  desk: DeskSpot;
  ball: Pt;
  animals?: Partial<Record<AnimalId, Pt>>;
}
export type ThingId = "campfire" | "couch" | "football" | "radio" | "arcade" | "table" | "refill" | "water" | "desk" | "book" | "door" | "garden-door" | "farm-gate" | "garden-gate" | "pantry" | "mailbox" | "merchant" | "festival" | "pond" | "sign" | `plot-${number}` | `animal-${AnimalId}`;
export interface Thing {
  id: ThingId;
  scene: SceneId;
  label: string;
  when: When;
  /** What using it on a Break makes my Break Activity. The Desk, with no timer, just sits me down. */
  activity?: BreakActivity;
  /** Using it is a Refill of this. */
  refill?: Vessel;
  /** Using it takes me to this scene, at its first spot. */
  go?: SceneId;
  /** It is this Plot (0..5): using it walks there and opens its bubble. */
  plot?: number;
  /** It is this animal: using it walks up to it and opens its bubble. */
  animal?: AnimalId;
  /** The tap box, in scene px. */
  box(c: ThingCtx): Box;
  /** Where a Character stands (its top-left) to use it. */
  spots(c: ThingCtx): Pt[];
}

/** A floor sprite's box, from its feet. */
const onFeet = (markup: string, feet: Pt): Box => {
  const { w, h } = spriteSize(markup), x0 = Math.round(feet.x - w / 2);
  return { x0, y0: feet.y - h, x1: x0 + w, y1: feet.y };
};
const couchSeat = () => [couchSpot(0, 1)];

export const roomThings: Thing[] = [
  { id: "couch", scene: "room", label: "Couch", when: "break", activity: "couch", box: () => ({ x0: COUCH.x, y0: COUCH.y, x1: COUCH.x + COUCH.w, y1: COUCH.y + COUCH.h }), spots: couchSeat },
  {
    id: "football", scene: "room", label: "Football", when: "break", activity: "football",
    box: ({ ball }) => ({ x0: Math.round(ball.x - 3), y0: ball.y - 7, x1: Math.round(ball.x - 3) + 7, y1: ball.y }),
    spots: ({ ball }) => [footballSpot(ball, 0)],
  },
  // Music any time; on a Break its listeners sit on the Couch and hear the same track.
  { id: "radio", scene: "room", label: "Radio", when: "always", activity: "radio", box: () => onFeet(furniture.radio, RADIO), spots: couchSeat },
  { id: "arcade", scene: "room", label: "Arcade", when: "break", activity: "arcade", box: () => onFeet(furniture.arcade, ARCADE), spots: () => [arcadeSpot(0)] },
  // A board left out between Breaks: passed by like the tome, with no need of a Break.
  { id: "table", scene: "room", label: "Games table", when: "walk", box: () => onFeet(furniture.gamesTable, GAMES_TABLE), spots: () => [GAMES_TABLE_SPOT] },
  { id: "refill", scene: "room", label: "Refill Machine", when: "always", refill: "mug", box: () => onFeet(furniture.refillMachine, REFILL_MACHINE), spots: () => [REFILL_SPOT] },
  { id: "water", scene: "room", label: "Water Station", when: "always", refill: "bottle", box: () => onFeet(furniture.waterStation, WATER_STATION), spots: () => [WATER_SPOT] },
  {
    id: "desk", scene: "room", label: "Your Desk", when: "walk", activity: "desk",
    // Tighter than the drawing: the floor inside its corners is for walking.
    box: ({ desk: { desk } }) => ({ x0: desk.x + 14, y0: desk.y + 8, x1: desk.x + DESK_W - 14, y1: desk.y + DESK_H - 8 }),
    spots: ({ desk }) => [desk.atDesk],
  },
  // The Collection. Walked to like anything else, with no need of a Break.
  { id: "book", scene: "room", label: "Collection", when: "walk", box: () => onFeet(furniture.book, BOOK), spots: () => [BOOK_SPOT] },
  { id: "door", scene: "room", label: "Door to the Garden", when: "walk", go: "garden", box: () => onFeet(furniture.door, ROOM_DOOR), spots: () => [ROOM_DOOR_SPOT] },
];

/** The Garden's things. Something with no use yet has no row, so it is only scenery. */
export const gardenThings: Thing[] = [
  { id: "garden-door", scene: "garden", label: "Door to the Room", when: "walk", go: "room", box: () => onFeet(furniture.door, GARDEN_DOOR), spots: () => [GARDEN_DOOR_SPOT] },
  { id: "farm-gate", scene: "garden", label: "Gate to the Farm", when: "walk", go: "farm", box: () => onFeet(furniture.gate, GARDEN_GATE), spots: () => [GARDEN_GATE_SPOT] },
  { id: "pond", scene: "garden", label: "Pond", when: "break", activity: "fish", box: () => ({ x0: POND.x, y0: POND.y, x1: POND.x + POND.w, y1: POND.y + POND.h }), spots: () => FISHING_SPOTS },
  { id: "campfire", scene: "garden", label: "Campfire", when: "break", activity: "cook", box: () => onFeet(furniture.campfire, CAMPFIRE), spots: () => CAMPFIRE_SPOTS },
  // Read from wherever you are.
  { id: "sign", scene: "garden", label: "Pond's sign", when: "always", box: () => onFeet(furniture.pondSign, SIGN), spots: () => [SIGN_SPOT] },
  { id: "pantry", scene: "garden", label: "Pantry", when: "walk", box: () => onFeet(furniture.pantryCrate, PANTRY), spots: () => [PANTRY_SPOT] },
  { id: "mailbox", scene: "garden", label: "Mailbox", when: "walk", box: () => onFeet(furniture.mailbox, MAILBOX), spots: () => [MAILBOX_SPOT] },
  // There only on its visit days: away, a floor tap ignores it and "Go to" leaves it out. Never solid.
  { id: "merchant", scene: "garden", label: "Merchant", when: "walk", box: () => onFeet(furniture.merchant, MERCHANT), spots: () => [MERCHANT_SPOT] },
  // There only on its weekend, as the Merchant is on its days. Never solid.
  { id: "festival", scene: "garden", label: "Festival", when: "walk", box: () => ({ x0: FESTIVAL.x - 22, y0: FESTIVAL.y - 20, x1: FESTIVAL.x + 22, y1: FESTIVAL.y }), spots: () => FESTIVAL_SPOTS },
  ...PLOTS.map((p, i): Thing => ({ id: `plot-${i + 1}`, scene: "garden", label: `Plot ${i + 1}`, when: "walk", plot: i, box: () => plotBox(p), spots: () => [plotSpot(p)] })),
];
/** The Farm's things. */
export const farmThings: Thing[] = [
  { id: "garden-gate", scene: "farm", label: "Gate to the Garden", when: "walk", go: "garden", box: () => onFeet(furniture.gate, FARM_GATE), spots: () => [FARM_GATE_SPOT] },
  ...animals.map((a): Thing => ({
    id: `animal-${a.id}`, scene: "farm", label: fullName(a), when: "walk", animal: a.id,
    box: (c) => {
      const { x, y } = c?.animals?.[a.id] ?? STANDS[a.id].home, [w, h] = species[a.species].size;
      return { x0: Math.round(x - w / 2), y0: y - h, x1: Math.round(x - w / 2) + w, y1: y };
    },
    spots: () => [STANDS[a.id].spot],
  })),
];
export const sceneThings: Record<SceneId, Thing[]> = { room: roomThings, garden: gardenThings, farm: farmThings };
export const allThings = () => Object.values(sceneThings).flat();

/**
 * The "Go to" list, in order: the things, standing about, and the other two scenes (see `leadsTo`),
 * then the Garden's and the Farm's things, each listed only when I'm there (the Pond and Campfire always: they can be gone to from inside).
 */
export type GoId = ThingId | "stand" | "decorate" | "gate";
export const goTo: { id: GoId; label: string; when: When; /** Listed only in this scene. */ only?: SceneId }[] = [
  ...(["couch", "football", "stand", "radio", "arcade", "table", "refill", "water", "desk", "book", "door"] as const).map((id) =>
    id === "door" ? { id, label: "Garden", when: "walk" as const } : (roomThings.find((t) => t.id === id) ?? { id: "stand" as const, label: "Stand", when: "walk" as const }),
  ),
  { id: "gate", label: "Farm", when: "walk" },
  // The sign is only read, so it isn't somewhere to go.
  ...gardenThings.filter((t) => !t.go && t.id !== "sign").map(({ id, label, when }) => ({ id, label, when, ...(id !== "pond" && id !== "campfire" && { only: "garden" as const }) })),
  ...farmThings.filter((t) => !t.go).map(({ id, label, when }) => ({ id, label, when, only: "farm" as const })),
  // Every Decoration place, in one list. Shown once the Room owns a piece.
  { id: "decorate", label: "Decorate", when: "walk" },
];

/** Where the "Go to" list's Door and Gate rows lead from `shown`: the two scenes that aren't on screen, the Room first. */
export const leadsTo = (id: "door" | "gate", shown: SceneId): SceneId => (id === "door" ? (shown === "room" ? "garden" : "room") : shown === "farm" ? "garden" : "farm");

/**
 * The thing a tap at `p` means: of those usable in `phase` within `reach` scene px, the nearest box, and of two it is
 * inside, the smaller. Undefined is the floor.
 */
export function pickThing(things: Thing[], c: ThingCtx, phase: Timer["phase"], p: Pt, reach: number): Thing | undefined {
  let best: Thing | undefined, far = Infinity, size = Infinity;
  for (const t of things) {
    if (canUse(t.when, phase) === "no") continue;
    const b = t.box(c);
    const d = Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.y0 - p.y, 0, p.y - b.y1));
    const area = (b.x1 - b.x0) * (b.y1 - b.y0);
    if (d <= reach && (d < far || (d === far && area < size))) [best, far, size] = [t, d, area];
  }
  return best;
}

/** The same context read off a drawn Room (for `?edit` and check:sandbox); null before my Desk is there. */
export function thingsOnScreen(scene: HTMLElement): (ThingCtx & { desks: number }) | null {
  const mine = scene.querySelector<HTMLElement>('[data-thing="desk"]')?.parentElement;
  const desks = scene.querySelectorAll(".desk").length;
  const desk = mine && deskLayout(desks).find((d) => d.desk.x === parseFloat(mine.style.left) && d.desk.y === parseFloat(mine.style.top));
  const ball = scene.querySelector<HTMLElement>(".football");
  if (!desk || !ball?.style.left) return null;
  // As drawn this moment, part way through a step too.
  const animal = (id: AnimalId) => {
    const el = scene.querySelector<HTMLElement>(`[data-thing="animal-${id}"]`);
    return el?.offsetWidth ? { [id]: { x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + el.offsetHeight } } : {};
  };
  return { desk, desks, animals: Object.assign({}, ...animals.map((a) => animal(a.id))), ball: { x: parseFloat(ball.style.left) + 3, y: parseFloat(ball.style.top) + 7 } };
}
