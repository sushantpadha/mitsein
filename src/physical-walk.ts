// Where a Kiss, Hug or Fill walks: where the giver stands, the way there and the way back. Pure; the scene plays it.
import { besideSpot, bodyAt, COUCH, DESK_H, lowRoute, machineSpot, REFILL_SPOT, ROOM_W, solidCounter, WATER_SPOT, type Box } from "./desk-layout";
import { findPath, standable, nearest, type Floor } from "./paths";
import { overlaps, roomFloor, type Where } from "./places";
import type { RoomTheme, Vessel } from "./room-client";
import type { MemberView } from "./view-model";

type Pt = { x: number; y: number };
type Gesture = "kiss" | "hug";

/** A Character on screen as a walk starts. `free`: at a Place, or on the way to or from one. */
export interface From {
  pos: Pt;
  pose: Where["pose"];
  free: boolean;
}

/** Solid-pixel counters for a low walk by `walker`: every Desk and seated Character, and the same without one Member's Desk. */
export function floorOf(members: MemberView[], walker: string) {
  const seated = members.filter((m) => m.uid !== walker && m.where.pose === "desk");
  const bodies = seated.map((m) => bodyAt(m.spot.atDesk));
  const desks = (skip?: string) => members.filter((m) => m.uid !== skip).map((m) => m.spot);
  return { all: solidCounter(desks(), bodies), without: (uid: string) => solidCounter(desks(uid), bodies) as (b: Box) => number };
}

/** Where a Character at the Couch's `p` steps on or off it: by its front. */
const couchFront = (p: Pt) => ({ x: p.x, y: COUCH.feet - 1 });
/** A walk round the furniture, on and off the Couch by its front, not through its back. */
export const wayRound = (f: Floor, from: Pt, offCouch: boolean, to: Pt, onCouch: boolean): Pt[] => [
  ...(offCouch ? [from] : []),
  ...findPath(f, offCouch ? couchFront(from) : from, onCouch ? couchFront(to) : to),
  ...(onCouch ? [to] : []),
];

/** How far to the side of the receiver the giver stands: a Hug overlaps by 4 px. */
const APART: Record<Gesture, number> = { kiss: 14, hug: 12 };
/** The furthest to the side it still looks like touching. */
const APART_MAX = 22;

/** Sitting here is sitting on the Couch: at most as far out as its arm. */
const onCouch = (p: Pt) => p.x + 4 >= COUCH.x && p.x + 12 <= COUCH.x + COUCH.w;

/**
 * Where the giver of a Kiss or Hug stands. Beside a Desk: the tuned spot, on the side toward the middle of the Room.
 * Anywhere else: that side or the other, clear of the furniture and of `others`; with neither, squeezed up beside them on the Couch, else the nearest spot that is.
 */
export function gestureSpot(kind: Gesture, to: Where, others: Pt[], f: Floor): Pt {
  const { at, pose } = to;
  const middle = at.x + 8 < ROOM_W / 2 ? 1 : -1;
  if (pose === "desk") return { x: at.x + middle * APART[kind], y: at.y };
  // Behind the Couch only if the receiver is: on it, or already back there.
  const behind = pose === "couch" || !standable(f, at);
  const free = (p: Pt) => !others.some((o) => overlaps(o, p));
  // Beside someone on the Couch: on it too, or clear of its end, not half off it.
  const level = (p: Pt) => (pose !== "couch" || onCouch(p) || p.x + 15 <= COUCH.x || p.x + 1 >= COUCH.x + COUCH.w) && standable(f, p, behind || p.y + 16 >= COUCH.feet);
  for (let d = APART[kind]; d <= APART_MAX; d++)
    for (const side of [middle, -middle]) {
      const p = { x: at.x + side * d, y: at.y };
      if (level(p) && free(p)) return p;
    }
  if (pose === "couch") {
    // Boxed in: squeeze up on the Couch over a neighbour's edge, on the roomier side.
    const room = (p: Pt) => Math.min(...others.map((o) => Math.abs(o.x - p.x) + Math.abs(o.y - p.y)));
    const [p] = [middle, -middle].map((side) => ({ x: at.x + side * APART[kind], y: at.y })).filter(onCouch).sort((a, b) => room(b) - room(a));
    if (p) return p;
  }
  return nearest(f, { x: at.x + middle * APART[kind], y: at.y }, (p) => !overlaps(at, p) && free(p), 2.5);
}

/** The walk up for a Kiss or Hug from `giver` (now shown as `from`) to `receiver`. */
export function gestureWalk(kind: Gesture, giver: MemberView, receiver: MemberView, members: MemberView[], theme: RoomTheme, from: From) {
  const f = roomFloor(members.length, theme), to = receiver.where;
  const others = members.filter((m) => m !== giver && m !== receiver).map((m) => m.where.at);
  const spot = gestureSpot(kind, to, others, f);
  /** Which side of the receiver the giver is on. */
  const side = spot.x > to.at.x || (spot.x === to.at.x && to.at.x + 8 < ROOM_W / 2) ? 1 : -1;
  // Next to someone on the Couch, the giver sits on it too.
  const pose: Where["pose"] = to.pose === "couch" && spot.y === to.at.y && onCouch(spot) ? "couch" : "stand";
  const home = giver.spot.atDesk;
  const seated = giver.where.pose === "desk" && to.pose === "desk" && !from.free && from.pos.x === home.x && from.pos.y === home.y;
  // From Desk to Desk: round the front of the Desks, not through them.
  const front = Math.max(...members.map((m) => m.spot.desk.y + DESK_H)) - 12;
  const there = seated ? [home, { x: home.x, y: front }, { x: spot.x, y: front }, spot] : wayRound(f, from.pos, from.pose === "couch", spot, pose === "couch");
  return { spot, side, pose, seated, there };
}

/**
 * The walk back from a Kiss or Hug. After a Desk to Desk walk up, with the giver still belonging at their Desk, it is
 * that walk in reverse, from as far along it as they got.
 */
export function gestureReturn(walk: { seated: boolean; there: Pt[] }, f: Floor, from: From, home: Where): Pt[] {
  if (!walk.seated || home.pose !== "desk") return wayRound(f, from.pos, from.pose === "couch", home.at, home.pose === "couch");
  const { pos } = from, { there } = walk;
  const between = (v: number, a: number, b: number) => v >= Math.min(a, b) && v <= Math.max(a, b);
  // Its legs are all straight up, down or across.
  let k = there.length - 1;
  while (k > 1 && !(between(pos.x, there[k - 1].x, there[k].x) && between(pos.y, there[k - 1].y, there[k].y))) k--;
  return [pos, ...there.slice(0, k).reverse()];
}

/**
 * Where a Member chose to be: their pose, their Place and their Break Activity. The same across a move of a shared spot
 * (others joining the Couch or a queue, the Football rolling), which mustn't cut a trip of theirs short.
 */
export const chosen = ({ where, place, activity }: MemberView) => `${where.pose} ${where.placed ? place?.at : ""} ${activity}`;

/** What a Kiss or Hug needs its receiver to keep: where they are, what they're doing, not focusing, not Offline. */
const stance = ({ where: w, activity, timer, presence }: MemberView) =>
  `${w.pose} ${w.at.x},${w.at.y} ${w.placed} ${activity} ${timer.phase === "focus"} ${presence === "offline"}`;
/** Whether a Kiss or Hug under way from `from` to `receiver` (as it started) must end early: either left, or the receiver no longer keeps still. */
export function gestureCut(members: MemberView[], from: string, receiver: MemberView) {
  const to = members.find((m) => m.uid === receiver.uid);
  return !to || !members.some((m) => m.uid === from) || stance(to) !== stance(receiver);
}

/**
 * The legs of a Fill: to beside the receiver's chair, to the machine, back, and home to wherever the giver belongs.
 * Seated at their Desk the giver takes the tuned low walk, else finds a way round.
 */
export function fillLegs(drink: Vessel, giver: MemberView, receiver: MemberView, members: MemberView[], theme: RoomTheme, from: From) {
  const floor = floorOf(members, giver.uid), f = roomFloor(members.length, theme);
  const home = giver.where.at;
  const seated = giver.where.pose === "desk" && !from.free;
  const spot = besideSpot(receiver.spot.atDesk, floor.without(receiver.uid));
  const machine = machineSpot(drink === "mug" ? REFILL_SPOT : WATER_SPOT, floor.all);
  return {
    spot,
    machine,
    seated,
    there: seated ? lowRoute(from.pos, spot, floor.all, floor.without(giver.uid), floor.without(receiver.uid)) : wayRound(f, from.pos, from.pose === "couch", spot, false),
    toMachine: lowRoute(spot, machine, floor.all, floor.without(receiver.uid), floor.all),
    back: lowRoute(machine, spot, floor.all, floor.all, floor.without(receiver.uid)),
    home: seated ? lowRoute(spot, home, floor.all, floor.without(receiver.uid), floor.without(giver.uid)) : wayRound(f, spot, false, home, giver.where.pose === "couch"),
  };
}
