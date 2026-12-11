// Where everything stands in the Room, in Room px (176x144): the Desks for
// each Member count, the seats, the Couch, the machines, and the routes a
// Character walks between them. Pure geometry; the art is in assets.ts.
export const ROOM_W = 176;
export const ROOM_H = 144;
/** The back wall's height; the floor starts below it. */
export const WALL = 38;

/** The Desk is an iso rectangle: long edge "\" DESK_L units, short edge "/" DESK_SHORT. */
export const DESK_L = 39;
export const DESK_SHORT = 16;
export const DESK_W = DESK_L + DESK_SHORT + 2;
/** Desk-local (u, v) to px inside the Desk box. u runs along the long edge from the upper-left end; v from the back edge. */
export const iso = (u: number, v: number) => ({ x: u - v + DESK_SHORT, y: (u + v) / 2 });
/** Props on the left-hand Desk at (u, v); the right-hand Desk mirrors them. */
export const propPlaces = {
  plant: [2, 3],
  bottle: [6, 9],
  notebook: [12, 13],
  monitor: [21, 2],
  keyboard: [21, 11],
  mouse: [27, 12],
  mug: [29, 6],
  books: [36, 3],
} as const;

type Pt = { x: number; y: number };
export interface DeskSpot {
  /** Top-left of the Desk box (DESK_W wide). */
  desk: Pt;
  /** A right-hand Desk is the left one mirrored. */
  mirror: boolean;
  /** Top-left of the seated Character (16x16). */
  seat: Pt;
  facing: "left" | "right";
}

const spot = (x: number, y: number, mirror: boolean): DeskSpot => ({
  desk: { x, y },
  mirror,
  // In front of the near long edge, toward the keyboard.
  seat: { x: mirror ? x + DESK_W - 39 : x + 23, y: y + 16 },
  facing: mirror ? "right" : "left",
});
const pair = (x: number, y: number, flip = false) => [spot(x, y, flip), spot(ROOM_W - x - DESK_W, y, !flip)];
const layouts: Record<number, DeskSpot[]> = {
  1: [spot((ROOM_W - DESK_W) / 2, 50, false)],
  // A V.
  2: pair(31, 50),
  // The V plus one Desk on top.
  3: [...pair(31, 64), spot((ROOM_W - DESK_W) / 2, 34, false)],
  // An X: the V with an inverted V below it.
  4: [...pair(31, 34), ...pair(31, 70, true)],
};

/** Spots for `count` Members, in Desk order. */
export const deskLayout = (count: number): DeskSpot[] => layouts[Math.min(Math.max(count, 1), 4)];

/** The Couch drawing: top-left, size, and where its feet touch the floor. */
export const COUCH = { x: (ROOM_W - 66) / 2, y: 106, w: 66, h: 24, feet: 128 };
/** Seat `k` of `n` people on the Couch (Character top-left). */
export const couchSeat = (k: number, n: number): Pt => ({ x: Math.round(COUCH.x + 25 + (k - (n - 1) / 2) * 15), y: COUCH.y - 1 });
/** Standing beside the Couch: left, right, then further out. */
export const standSpot = (k: number): Pt => ({ x: k % 2 ? COUCH.x + COUCH.w + 2 + (k >> 1) * 12 : COUCH.x - 21 - (k >> 1) * 12, y: COUCH.y - 2 });
/** Playing next to the Football (its feet at `ball`): left of it, right of it, then a step back. */
export function footballSpot(ball: Pt, k: number): Pt {
  const x = k % 2 ? ball.x + 4 : ball.x - 20;
  return { x: clamp(x, 0, ROOM_W - 16), y: clamp(ball.y - 16 - (k >> 1) * 10, WALL, ROOM_H - 16) };
}
/** Fixed furniture feet, and where a Character stands to use the machines. */
export const REFILL_MACHINE = { x: 13, y: 46 };
export const WATER_STATION = { x: 163, y: 46 };
export const REFILL_SPOT: Pt = { x: 21, y: 34 };
export const WATER_SPOT: Pt = { x: 139, y: 34 };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const AISLE = { left: 4, right: ROOM_W - 20 };

/**
 * Waypoints from `from` to `to`. Via the side aisle on `side`'s half of the Room (out, down, along)
 * when the walk starts or ends at the Desks; otherwise across then down.
 */
export function route(from: Pt, to: Pt, side?: Pt): Pt[] {
  if (!side) return [from, { x: to.x, y: from.y }, to];
  const a = side.x + 8 < ROOM_W / 2 ? AISLE.left : AISLE.right;
  return [from, { x: a, y: from.y }, { x: a, y: to.y }, to];
}

/** Every point along `waypoints`, `step` px apart: the frames of a walk. */
export function steps(waypoints: Pt[], step = 3): Pt[] {
  const out: Pt[] = [];
  for (let i = 1; i < waypoints.length; i++) {
    const a = waypoints[i - 1], b = waypoints[i];
    const n = Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) / step);
    for (let j = 1; j <= n; j++) out.push({ x: Math.round(a.x + ((b.x - a.x) * j) / n), y: Math.round(a.y + ((b.y - a.y) * j) / n) });
  }
  return out;
}

/** A random resting spot for a kicked Football (its feet): open floor near the Couch, clear of it and the corner plants. */
export function kickTarget(rand = Math.random): Pt {
  for (;;) {
    const p = { x: Math.round(24 + rand() * 128), y: Math.round(96 + rand() * 42) };
    const onCouch = p.x > COUCH.x - 4 && p.x < COUCH.x + COUCH.w + 4 && p.y > COUCH.y - 2 && p.y < COUCH.feet + 4;
    if (!onCouch) return p;
  }
}
