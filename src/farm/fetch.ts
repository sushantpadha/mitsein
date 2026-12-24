// Throwing a ball for an animal to fetch: how long it takes, where the ball lands, which throw counts and where the
// animal and the ball are at any moment. Pure, and worked out from the stored throw's `at` alone, so every screen draws
// the same and nothing more is stored.
import { hash } from "../calendar";
import { animalOf, species, type AnimalId, type Species } from "../content/animals";
import { standable, type Floor } from "../paths";
import { farmFloor, STANDS } from "./layout";
import type { FarmPlay } from "./client";

type Pt = { x: number; y: number };
type Face = "left" | "right";

/** A round trip, in ms: out after the ball and back with it. Young and grown the same. */
export const TRIP: Record<Species, number> = { hen: 2000, sheep: 3500, cow: 6000 };
/** A throw is kept this long after it is over, for a clock that runs a little behind. */
export const SLACK = 1500;
/** The ball lands this far from the animal's home. */
const NEAR = 28;
const FAR = 50;

/** A play, once the server has given it its `at`. */
export interface Throw {
  uid: string;
  animal: AnimalId;
  at: number;
}
/** A throw that counts, and is under way. */
export interface Fetch extends Throw {
  trip: number;
  /** Where the ball lands: its feet, in scene px. */
  spot: Pt;
  /** Ms since the throw. */
  elapsed: number;
}

export const tripOf = (animal: AnimalId) => TRIP[animalOf(animal)?.species ?? "hen"];

/** Whether a straight walk from `a` to `b` stays on the open floor. */
function clear(floor: Floor, a: Pt, b: Pt) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2);
  for (let i = 0; i <= n; i++) if (!open(floor, { x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n })) return false;
  return true;
}
/** An animal's feet are on the open floor, in the scene, where a Character's would be. */
const open = (floor: Floor, p: Pt) => p.x >= 6 && p.x <= 170 && standable(floor, { x: Math.round(p.x) - 8, y: Math.round(p.y) - 15 });

/**
 * Where the ball lands: from the thrower, the animal and `at` alone, never from where anyone stands. The first of a fixed
 * run of candidates that is on the open floor, 28 to 50 px from the animal's home, with nothing solid in between.
 */
export function spotFor(roomId: string, animal: AnimalId, uid: string, at: number, floor = farmFloor()): Pt {
  const { home } = STANDS[animal];
  for (let i = 0; i < 40; i++) {
    const roll = (axis: string) => hash(`${roomId} ${animal} ${uid} ${at} ${axis} ${i}`);
    const turn = roll("a") * Math.PI * 2, far = NEAR + roll("d") * (FAR - NEAR);
    // Wider than deep, as the Farm is.
    const p = { x: Math.round(home.x + Math.cos(turn) * far), y: Math.round(home.y + Math.sin(turn) * far * 0.6) };
    if (Math.hypot(p.x - home.x, p.y - home.y) >= NEAR && open(floor, p) && clear(floor, home, p)) return p;
  }
  // Rarely: a fixed ring, round to the first that is clear; failing that, where it lives.
  for (const far of [30, 36, 42, 48]) for (let k = 0; k < 16; k++) {
    const p = { x: Math.round(home.x + Math.cos((k * Math.PI) / 8) * far), y: Math.round(home.y + Math.sin((k * Math.PI) / 8) * far * 0.6) };
    if (open(floor, p) && clear(floor, home, p)) return p;
  }
  return { ...home };
}

/**
 * The throws that count, whatever order they came in: of two for one animal whose trips overlap, the earlier `at` stays
 * (the smaller uid on a tie) and the other is dropped whole. Newest last.
 */
export function counting(throws: readonly Throw[]): Throw[] {
  const sorted = [...throws].sort((a, b) => a.at - b.at || (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0));
  const kept: Throw[] = [];
  for (const t of sorted) {
    if (!animalOf(t.animal)) continue;
    if (kept.some((k) => k.animal === t.animal && t.at < k.at + tripOf(k.animal))) continue;
    kept.push(t);
  }
  return kept;
}

/** The throw that counts for `animal` and is under way at `now`. */
export function fetching(throws: readonly Throw[], roomId: string, animal: AnimalId, now: number): Fetch | undefined {
  const t = counting(throws).find((x) => x.animal === animal && now >= x.at - SLACK && now < x.at + tripOf(animal));
  return t && { ...t, trip: tripOf(animal), spot: spotFor(roomId, animal, t.uid, t.at), elapsed: Math.max(0, now - t.at) };
}

/** Whether something recorded at `at` falls inside a trip that counts, so that it is ignored. */
export const during = (throws: readonly Throw[], animal: AnimalId, at: number) => counting(throws).some((t) => t.animal === animal && at >= t.at && at < t.at + tripOf(animal));

/**
 * What is remembered of the Room's throws once its `farmPlay` has changed. A Member's entry holds only their last play,
 * so each is kept here for as long as its trip lasts, though they pet something else or leave. Mine waits for the server's
 * `at` (`unsettled`), as until then it is only my own clock's guess. Nothing over is kept, so opening a Room replays none.
 */
export function remember(kept: readonly Throw[], plays: Record<string, FarmPlay>, o: { now: number; me?: string; unsettled: boolean }): Throw[] {
  const live = (t: Throw) => o.now < t.at + tripOf(t.animal) + SLACK;
  const out = kept.filter(live);
  for (const [uid, p] of Object.entries(plays)) {
    const t: Throw = { uid, animal: p.animal, at: p.at };
    if (p.kind !== "play" || !animalOf(p.animal) || !live(t) || (uid === o.me && o.unsettled)) continue;
    if (!out.some((x) => x.uid === uid && x.at === p.at)) out.push(t);
  }
  return out.length === kept.length && out.every((t, i) => t === kept[i]) ? (kept as Throw[]) : out;
}

/** One moment on a path: where, how high off the ground (a ball), and which way the animal faces from here on. */
export interface Key {
  /** Ms from the throw. */
  t: number;
  x: number;
  y: number;
  lift?: number;
  face?: Face;
}
export interface Course {
  trip: number;
  /** The animal's feet. */
  animal: Key[];
  /** The ball's feet and height; it is there from the first key to the last. */
  ball: Key[];
}
export type Phase = "ready" | "out" | "back" | "done";

/** When the animal sets off, when the ball lands, and when the animal has it. As parts of the trip. */
const SET_OFF = 0.06;
const LANDS = 0.36;
const CAUGHT = 0.5;
/** The ball in a hand, and the top of its arc. */
const HAND = 9;
const ARC = 16;
/** The last of the trip, the ball is handed back. */
const HANDOVER = 0.06;

export const phaseAt = (trip: number, t: number): Phase => (t < SET_OFF * trip ? "ready" : t < CAUGHT * trip ? "out" : t < trip ? "back" : "done");

/**
 * The trip as paths: the ball flies from `thrower` to `spot` while the animal, `size` wide, runs from `from` to it,
 * takes the ball up in its mouth and runs back to `to`, where the ball goes to the thrower's hand.
 */
export function course(o: { trip: number; spot: Pt; from: Pt; to: Pt; thrower: Pt; face: Face; size: number }): Course {
  const { trip, spot, from, to, thrower, size } = o;
  const side = (a: Pt, b: Pt, was: Face): Face => (Math.abs(b.x - a.x) < 2 ? was : b.x < a.x ? "left" : "right");
  const out = side(from, spot, o.face), back = side(spot, to, out);
  const animal: Key[] = [
    { t: 0, ...from, face: o.face },
    { t: SET_OFF * trip, ...from, face: out },
    { t: CAUGHT * trip, ...spot, face: back },
    { t: trip, ...to, face: back },
  ];
  const mouth = (p: Pt, face: Face): Key => ({ t: 0, x: p.x + (face === "left" ? -1 : 1) * (size / 2 - 1), y: p.y, lift: 3 });
  const ball: Key[] = [];
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    ball.push({ t: u * LANDS * trip, x: thrower.x + (spot.x - thrower.x) * u, y: thrower.y + (spot.y - thrower.y) * u, lift: i === steps ? 0 : HAND * (1 - u) + ARC * Math.sin(Math.PI * u) });
  }
  ball.push({ ...ball[steps], t: CAUGHT * trip, lift: 0 }, { ...mouth(spot, back), t: CAUGHT * trip + 1 }, { ...mouth(to, back), t: (1 - HANDOVER) * trip }, { t: trip, ...thrower, lift: HAND });
  return { trip, animal, ball };
}

/** The point on `keys` at `t` ms: in between linearly, the face from the last key reached. */
export function at(keys: Key[], t: number): Required<Pick<Key, "x" | "y" | "lift">> & { face?: Face } {
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1].t <= t) i++;
  const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
  const u = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
  const mix = (p = 0, q = 0) => p + (q - p) * u;
  return { x: mix(a.x, b.x), y: mix(a.y, b.y), lift: mix(a.lift, b.lift), face: a.face };
}
