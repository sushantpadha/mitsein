// Where everything stands in the Room, in Room px (176x144): the Desks for
// each Member count, where each Character sits at its Desk, the Couch, the machines, and the routes a
// Character walks between them. Pure geometry; the art is in assets.ts.
import { register, registerPoint, signed } from "./layout-registry";
export const ROOM_W = 176;
export const ROOM_H = 144;
/** The back wall's height; the floor starts below it. */
export const WALL = 38;

/** The Desk is an iso rectangle: long edge "\" DESK_L units, short edge "/" DESK_SHORT. */
export const DESK_L = 39;
export const DESK_SHORT = 16;
export const DESK_W = DESK_L + DESK_SHORT + 2;
/** The Desk drawing's height, legs included. */
export const DESK_H = Math.ceil((DESK_L + DESK_SHORT) / 2) + 10;
/** Desk-local (u, v) to px inside the Desk box. u runs along the long edge from the upper-left end; v from the back edge. */
export const iso = (u: number, v: number) => ({ x: u - v + DESK_SHORT, y: (u + v) / 2 });
/**
 * Named Desk anchors: where each prop sits on the left-hand Desk, as Desk-local (u, v) (see `iso`).
 * The right-hand Desk mirrors them. Everything drawn on a Desk places itself here.
 */
export const propPlaces: Record<"plant" | "bottle" | "monitor" | "keyboard" | "mouse" | "notebook" | "mug" | "cake" | "decor" | "dish", [number, number]> = {
  plant: [3.5, 2.5],
  bottle: [2, 10],
  monitor: [19, 0],
  keyboard: [25.5, 13.5],
  mouse: [31, 11],
  notebook: [14.5, 9],
  mug: [31, 2],
  // Only on a birthday: at the back edge, behind the Mug.
  cake: [30.5, 0],
  // A Decoration, if its Member chose one: behind the seat, between the plant and the monitor.
  decor: [10, 1],
  // A served Dish, until eaten: between the monitor and the keyboard.
  dish: [24, 4],
};

type Pt = { x: number; y: number };
/** Where the "Working on" sign's bottom centre sits, from the left-hand Desk box's top-left (mirrored on the right). Tunable. */
export const DESK_SIGN: Pt = { x: 35, y: -5 };
export interface DeskSpot {
  /** Top-left of the Desk box (DESK_W wide). */
  desk: Pt;
  /** A right-hand Desk is the left one mirrored. */
  mirror: boolean;
  /** Top-left of the Character (16x16) sitting at the Desk. */
  atDesk: Pt;
  facing: "left" | "right";
}

/** How far the Character sits up the Desk's near long edge from its lower-right corner: this many px across and half that up. Tunable. */
let SIT_IN = 18;
export const getSitIn = () => SIT_IN;
/** Dev Layout Editor only. */
export const setSitIn = (n: number) => void (SIT_IN = n);
const spot = (x: number, y: number, mirror: boolean): DeskSpot => {
  // The seated Character's top-left x inside the left-hand Desk box.
  const atX = 27 - SIT_IN;
  return {
    desk: { x, y },
    mirror,
    // At the near long edge, beside the keyboard.
    atDesk: { x: mirror ? x + DESK_W - 16 - atX : x + atX, y: y + 14 - SIT_IN / 2 },
    facing: mirror ? "right" : "left",
  };
};
const pair = (x: number, y: number, flip = false) => [spot(x, y, flip), spot(ROOM_W - x - DESK_W, y, !flip)];
const layouts: Record<number, () => DeskSpot[]> = {
  1: () => [spot((ROOM_W - DESK_W) / 2, 50, false)],
  // A V.
  2: () => pair(31, 50),
  // The V plus one Desk on top.
  3: () => [...pair(31, 64), spot((ROOM_W - DESK_W) / 2, 34, false)],
  // An X: the V with an inverted V below it.
  4: () => [...pair(31, 34), ...pair(31, 70, true)],
};

/** Spots for `count` Members, in Desk order. */
export const deskLayout = (count: number): DeskSpot[] => layouts[Math.min(Math.max(count, 1), 4)]();

/** The Couch drawing: top-left, size, and where its feet touch the floor. */
export const COUCH = { x: (ROOM_W - 66) / 2, y: 106, w: 66, h: 24, feet: 128 };
/** The middle Couch seat, from the Couch's top-left. Tunable. */
export const COUCH_SEAT: Pt = { x: 25, y: -1 };
/** Seat `k` of `n` people on the Couch (Character top-left). */
export const couchSpot = (k: number, n: number): Pt => ({ x: Math.round(COUCH.x + COUCH_SEAT.x + (k - (n - 1) / 2) * 15), y: COUCH.y + COUCH_SEAT.y });
/** The first Stand spot on each side, from the Couch's top-left (left) and top-right (right). Tunable. */
export const STAND_LEFT: Pt = { x: -21, y: -2 };
export const STAND_RIGHT: Pt = { x: 2, y: -2 };
/** Standing beside the Couch: left, right, then further out. */
export const standSpot = (k: number): Pt =>
  k % 2 ? { x: COUCH.x + COUCH.w + STAND_RIGHT.x + (k >> 1) * 12, y: COUCH.y + STAND_RIGHT.y } : { x: COUCH.x + STAND_LEFT.x - (k >> 1) * 12, y: COUCH.y + STAND_LEFT.y };
/** Playing next to the Football (its feet at `ball`): left of it, right of it, then a step back. Never over the Couch or its Stand spots. */
export function footballSpot(ball: Pt, k: number): Pt & { face: "left" | "right" } {
  const y = clamp(ball.y - 16 - (k >> 1) * 10, WALL, ROOM_H - 16);
  const xOf = (left: boolean) => clamp(left ? ball.x - 20 : ball.x + 4, 0, ROOM_W - 16);
  // The Couch and its Stand spots, wider than the Football's COUCH_BLOCK.
  const onCouch = (x: number) => x + 16 > standSpot(0).x && x < standSpot(1).x + 16 && y + 16 > COUCH.y - 2 && y < COUCH.feet;
  let left = k % 2 === 0;
  if (onCouch(xOf(left))) left = !left;
  return { x: xOf(left), y, face: left ? "right" : "left" };
}
/** The arcade cabinet's feet (bottom-centre): the lower-left floor, right of the corner plant and clear of the Couch, its Stand spots and every Desk layout. Tunable. */
export const ARCADE: Pt = { x: 26, y: 137 };
/** The head of the arcade queue (a Character's top-left), from the cabinet's feet. Tunable. */
export const ARCADE_QUEUE: Pt = { x: 8, y: -17 };
/** Members off playing a game stand in a queue to the cabinet's right, two rows deep, facing it. Tunable. */
export const arcadeSpot = (k: number): Pt => ({ x: ARCADE.x + ARCADE_QUEUE.x + (k >> 1) * 14, y: ARCADE.y + ARCADE_QUEUE.y - (k % 2) * 11 });
/** The radio's feet (bottom-centre): on the rug in front of the Couch's right end. Tunable. */
export const RADIO: Pt = { x: 130, y: 138 };
/** The Collection's tome, floating on the back wall right of the window: the foot of its rune circle, and where a Character stands to read it. Tunable. */
export const BOOK: Pt = { x: 141, y: 30 };
export const BOOK_SPOT: Pt = { x: 144, y: 52 };
/** The Games table's feet (bottom-centre), on the right floor between the Desks and the Football, and where a Character stands to play. Tunable. */
export const GAMES_TABLE: Pt = { x: 165, y: 104 };
export const GAMES_TABLE_SPOT: Pt = { x: 141, y: 90 };
/** Fixed furniture feet, and where a Character stands to use the machines. */
export const REFILL_MACHINE = { x: 13, y: 46 };
export const WATER_STATION = { x: 163, y: 46 };
/** Right beside each machine, side-on to it, a step in front. Tunable. */
export const REFILL_SPOT: Pt = { x: 18, y: 32 };
export const WATER_SPOT: Pt = { x: 144, y: 32 };
/** Where the drink stands while it fills (its top-left): under the Refill Machine's spout, at the Water Station's tap. Tunable. */
export const REFILL_CUP: Pt = { x: 9, y: 36 };
export const WATER_CUP: Pt = { x: 161, y: 39 };
/** The floor's corner props, by their feet: the tall plants, and Cold Christmas's tree and gifts. Tunable. */
export const TALL_PLANT_LEFT: Pt = { x: 9, y: ROOM_H - 4 };
export const TALL_PLANT_RIGHT: Pt = { x: ROOM_W - 9, y: ROOM_H - 4 };
/** In the right corner, clear of the Arcade; the gifts lie in front of its pot. */
export const XMAS_TREE: Pt = { x: ROOM_W - 16, y: ROOM_H - 3 };
export const GIFTS: Pt = { x: ROOM_W - 14, y: ROOM_H - 2 };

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

export type Box = { x0: number; y0: number; x1: number; y1: number };
/** Solid for the Football's feet: the Couch itself, hugging its drawing. The Stand spots beside it are open floor. */
export const COUCH_BLOCK: Box = { x0: COUCH.x - 1, y0: COUCH.y + 2, x1: COUCH.x + COUCH.w + 1, y1: COUCH.feet + 1 };
/** The floor the Football rolls on: wall to wall, below an invisible wall at the Desks' feet (`desksBottom`, legs included). */
export const footballFloor = (desksBottom: number): Box => ({
  x0: FLOOR_EDGE.side, y0: Math.min(desksBottom + FLOOR_EDGE.underDesks, COUCH_BLOCK.y0), x1: ROOM_W - FLOOR_EDGE.side, y1: ROOM_H - FLOOR_EDGE.bottom,
});
/** The Football floor's insets: from each side wall, below the Desks' legs, and from the bottom. Tunable. */
export const FLOOR_EDGE = { side: 1, underDesks: -2, bottom: 2 };
/** How far a kick can send the Football, before bounces. Half the first version's reach. Tunable. */
export const KICK = { x: 65, y: 32 };
/** A random kick from `from`: where the Football would roll with nothing in the way. */
export const kickTarget = (from: Pt, rand = Math.random): Pt => ({ x: from.x + (rand() * 2 - 1) * KICK.x, y: from.y + (rand() * 2 - 1) * KICK.y });

/**
 * The Football's roll from `from` toward `to`, bouncing off the floor's edges and the Couch block,
 * at most `maxBounces` times (then it stops where it hits). Returns the bounce points, then the resting spot.
 */
export function roll(from: Pt, to: Pt, floor: Box, maxBounces = 2): Pt[] {
  const out: Pt[] = [];
  let p = { ...from }, q = { ...to };
  for (let bounce = 0; ; bounce++) {
    const d = { x: q.x - p.x, y: q.y - p.y };
    let hit: { t: number; axis: "x" | "y"; at: number } | undefined;
    const consider = (t: number, axis: "x" | "y", at: number) => {
      // t == 0 counts: a Football resting against a wall and kicked into it bounces straight off.
      if (t > -1e-9 && t <= 1 && (!hit || t < hit.t)) hit = { t, axis, at };
    };
    // Leaving the floor.
    if (q.x < floor.x0 && p.x >= floor.x0) consider((floor.x0 - p.x) / d.x, "x", floor.x0);
    if (q.x > floor.x1 && p.x <= floor.x1) consider((floor.x1 - p.x) / d.x, "x", floor.x1);
    if (q.y < floor.y0 && p.y >= floor.y0) consider((floor.y0 - p.y) / d.y, "y", floor.y0);
    if (q.y > floor.y1 && p.y <= floor.y1) consider((floor.y1 - p.y) / d.y, "y", floor.y1);
    // Entering the Couch block from outside (slab test).
    const b = COUCH_BLOCK, outside = p.x <= b.x0 || p.x >= b.x1 || p.y <= b.y0 || p.y >= b.y1;
    if (outside) {
      const slab = (p0: number, dd: number, lo: number, hi: number) =>
        dd === 0 ? (p0 > lo && p0 < hi ? [-Infinity, Infinity] : [Infinity, -Infinity]) : [Math.min((lo - p0) / dd, (hi - p0) / dd), Math.max((lo - p0) / dd, (hi - p0) / dd)];
      const [ax, bx] = slab(p.x, d.x, b.x0, b.x1), [ay, by] = slab(p.y, d.y, b.y0, b.y1);
      const enter = Math.max(ax, ay);
      if (enter < Math.min(bx, by)) consider(enter, ax > ay ? "x" : "y", ax > ay ? (d.x > 0 ? b.x0 : b.x1) : d.y > 0 ? b.y0 : b.y1);
    }
    if (!hit) break;
    const h = { x: p.x + d.x * hit.t, y: p.y + d.y * hit.t };
    h[hit.axis] = hit.at;
    if (bounce >= maxBounces) {
      q = h;
      break;
    }
    out.push(h);
    q = { ...q, [hit.axis]: 2 * hit.at - q[hit.axis] };
    p = h;
  }
  out.push({ x: clamp(q.x, floor.x0, floor.x1), y: clamp(q.y, floor.y0, floor.y1) });
  return out.map((pt) => ({ x: Math.round(pt.x), y: Math.round(pt.y) }));
}

/** A Character's painted pixels inside its 16x16 box (every Base fits): what a walk keeps off everything else. */
export const BODY: Box = { x0: 1, y0: 2, x1: 15, y1: 16 };
export const bodyAt = (p: Pt): Box => ({ x0: p.x + BODY.x0, y0: p.y + BODY.y0, x1: p.x + BODY.x1, y1: p.y + BODY.y1 });
/** The z-index of something standing on the floor, by its feet's y: lower on screen draws in front. The 8 keeps seated Characters over their Desks and chairs. */
export const floorZ = (feetY: number) => feetY + 8;
/** A Character's z-index, from its top-left. */
export const characterZ = (at: Pt) => floorZ(at.y + BODY.y1);
/**
 * The Football's z-index, its feet at `ball`. The Couch keeps its own feet's y, so that sitters draw over it; a Football
 * further back that touches its drawing therefore goes just under that.
 */
export const footballZ = (ball: Pt) => {
  const behindCouch = ball.y < COUCH.feet && ball.x + 4 > COUCH.x && ball.x - 3 < COUCH.x + COUCH.w;
  return behindCouch ? Math.min(floorZ(ball.y), COUCH.feet - 1) : floorZ(ball.y);
};

/** The left-hand Desk drawing's solid pixels, Desk-local, as deskRows draws them: the top, its side under it, and the legs. */
const deskSolid: Pt[] = (() => {
  const L = DESK_L, W = DESK_SHORT, out = new Set<string>();
  const top = (x: number, y: number) => {
    const u = y + (x - W) / 2, v = y - (x - W) / 2;
    return u >= 0 && u <= L && v >= 0 && v <= W;
  };
  for (let y = 0; y < DESK_H; y++)
    for (let x = 0; x < DESK_W; x++) if (top(x, y) || [1, 2, 3].some((t) => top(x, y - t))) out.add(`${x},${y}`);
  for (const [u, v] of [[0, W], [L, W], [L, 0], [1, 1]]) {
    const p = iso(u, v);
    for (let t = 1; t < 9; t++) out.add(`${Math.round(p.x)},${Math.round(p.y) + t}`);
  }
  return [...out].map((k) => ({ x: +k.split(",")[0], y: +k.split(",")[1] }));
})();

/** Counts the solid floor pixels inside a box: the Desks' drawings, pixel for pixel, and `boxes` (Characters, Couch, machines, plants). */
export function solidCounter(desks: DeskSpot[], boxes: Box[]) {
  const W = ROOM_W, H = ROOM_H, g = new Uint8Array(W * H);
  const mark = (x: number, y: number) => x >= 0 && x < W && y >= 0 && y < H && (g[Math.floor(y) * W + Math.floor(x)] = 1);
  for (const d of desks) for (const p of deskSolid) mark(d.desk.x + (d.mirror ? DESK_W - 1 - p.x : p.x), d.desk.y + p.y);
  for (const b of boxes) for (let y = Math.floor(b.y0); y < b.y1; y++) for (let x = Math.floor(b.x0); x < b.x1; x++) mark(x, y);
  // A summed-area table, so any box counts in O(1).
  const S = new Int32Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) S[(y + 1) * (W + 1) + x + 1] = g[y * W + x] + S[y * (W + 1) + x + 1] + S[(y + 1) * (W + 1) + x] - S[y * (W + 1) + x];
  return (b: Box) => {
    const x0 = clamp(Math.floor(b.x0), 0, W), x1 = clamp(Math.ceil(b.x1), 0, W), y0 = clamp(Math.floor(b.y0), 0, H), y1 = clamp(Math.ceil(b.y1), 0, H);
    if (x1 <= x0 || y1 <= y0) return 0;
    return S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0];
  };
}

/** The box a Character's body sweeps walking straight from `a` to `b`. */
export const sweep = (a: Pt, b: Pt): Box => ({
  x0: Math.min(a.x, b.x) + BODY.x0, y0: Math.min(a.y, b.y) + BODY.y0, x1: Math.max(a.x, b.x) + BODY.x1, y1: Math.max(a.y, b.y) + BODY.y1,
});

/**
 * The row a low walk crosses the Room on: feet on the Couch's top line. Where the Desks reach further down (three or
 * four Desks), the first clear row below it, walking behind the Couch's back, never under the Couch.
 */
export const LOW_Y = COUCH.y - 16;

/**
 * A walk that goes low: from `from` a step aside to a clear column, down to the crossing row, across, up a clear
 * column and a step aside into `to`. The row is LOW_Y, or the first one below it the walk crosses clear. The Couch is not
 * in `hits`: it draws in front of a Character behind it. Each column is
 * the nearest one whose legs touch the fewest solid pixels. The up, across and down legs count everything (`hits`);
 * the steps aside count `stepFrom` and `stepTo`, which leave out the Desk the Character sits at there, since standing
 * up from it or sitting down at it crosses it.
 */
export function lowRoute(from: Pt, to: Pt, hits: (b: Box) => number, stepFrom = hits, stepTo = hits): Pt[] {
  const column = (p: Pt, y: number, step: (b: Box) => number) => {
    let best = p.x, score = Infinity;
    for (let dx = 0; dx <= ROOM_W; dx++)
      for (const x of dx ? [p.x - dx, p.x + dx] : [p.x]) {
        if (x < 0 || x > ROOM_W - 16) continue;
        const s = (step(sweep(p, { x, y: p.y })) + hits(sweep({ x, y: p.y }, { x, y }))) * 1000 + dx;
        if (s < score) [best, score] = [x, s];
      }
    return [best, Math.floor(score / 1000)] as const;
  };
  let pts: Pt[] = [];
  for (let y = LOW_Y; y <= COUCH.feet - 16; y++) {
    const [a, missA] = column(from, y, stepFrom), [b, missB] = column(to, y, stepTo);
    // Same column at both ends (a machine on my side): straight there, no dip and back.
    if (a === b && !hits(sweep({ x: a, y: from.y }, { x: a, y: to.y }))) return dedupe([from, { x: a, y: from.y }, { x: a, y: to.y }, to]);
    pts = [from, { x: a, y: from.y }, { x: a, y }, { x: b, y }, { x: b, y: to.y }, to];
    if (!missA && !missB && !hits(sweep({ x: a, y }, { x: b, y }))) break;
  }
  return dedupe(pts);
}
const dedupe = (pts: Pt[]) => pts.filter((q, i) => !i || q.x !== pts[i - 1].x || q.y !== pts[i - 1].y);

/** Where to stand at a machine: its spot, or the nearest one further toward the wall where the body touches nothing (the X of four Desks). */
export function machineSpot(spot: Pt, hits: (b: Box) => number): Pt {
  const toWall = spot.x < ROOM_W / 2 ? -1 : 1;
  for (let d = 0; d <= 8; d++) if (!hits(bodyAt({ x: spot.x + toWall * d, y: spot.y }))) return { x: spot.x + toWall * d, y: spot.y };
  return spot;
}

/**
 * Where a fill's giver stands beside the receiver's chair (`seat`): on the wall side, 14 px over, or a little further
 * or on the other side, wherever the body touches nothing but the receiver's Desk (`hits` leaves that Desk out).
 */
export function besideSpot(seat: Pt, hits: (b: Box) => number): Pt {
  const wall = seat.x + 8 < ROOM_W / 2 ? -1 : 1;
  for (const side of [wall, -wall]) for (let d = 14; d <= 22; d++) {
    const p = { x: seat.x + side * d, y: seat.y };
    if (p.x >= 0 && p.x <= ROOM_W - 16 && !hits(bodyAt(p))) return p;
  }
  return { x: seat.x + wall * 14, y: seat.y };
}

// What the Layout Editor (`?edit`) can move. In copy-block order.
if (import.meta.env.DEV) {
  const file = "src/desk-layout.ts";
  for (const k of Object.keys(propPlaces) as (keyof typeof propPlaces)[])
    register<[number, number]>({
      type: "desk", name: k, file, group: "propPlaces",
      get: () => propPlaces[k],
      set: (v) => void Object.assign(propPlaces[k], v),
      code: (v) => `  ${k}: [${v.join(", ")}],`,
    });
  register<number>({ type: "number", name: "SIT_IN", file, min: 0, max: 36, step: 1, get: getSitIn, set: setSitIn, code: (v) => `let SIT_IN = ${v};` });
  register<typeof COUCH>({
    type: "point", name: "COUCH", file, anchor: "topleft", layer: "furniture", el: "couch", also: "[data-rug]",
    get: () => COUCH,
    // Its feet and the Football's Couch block go with it, as they would in the code.
    set({ x, y }) {
      const dx = x - COUCH.x, dy = y - COUCH.y;
      Object.assign(COUCH, { x, y, feet: COUCH.feet + dy });
      Object.assign(COUCH_BLOCK, { x0: COUCH_BLOCK.x0 + dx, y0: COUCH_BLOCK.y0 + dy, x1: COUCH_BLOCK.x1 + dx, y1: COUCH_BLOCK.y1 + dy });
    },
    code: (c) => `export const COUCH = { x: ${signed("(ROOM_W - 66) / 2", c.x - (ROOM_W - 66) / 2)}, y: ${c.y}, w: ${c.w}, h: ${c.h}, feet: ${c.feet} };`,
  });
  register<Box>({
    type: "box", name: "COUCH_BLOCK", file, color: "#f66",
    get: () => COUCH_BLOCK,
    set: (v) => void Object.assign(COUCH_BLOCK, v),
    box: () => COUCH_BLOCK,
    setEdge: (edge, v) => void (COUCH_BLOCK[edge] = v),
    rel: (b, read) => {
      const c = read<typeof COUCH>("COUCH");
      return [b.x0 - c.x, b.y0 - c.y, b.x1 - c.x - c.w, b.y1 - c.feet];
    },
    code: (c) =>
      `export const COUCH_BLOCK: Box = { x0: ${signed("COUCH.x", c.x0 - COUCH.x)}, y0: ${signed("COUCH.y", c.y0 - COUCH.y)}, ` +
      `x1: ${signed("COUCH.x + COUCH.w", c.x1 - COUCH.x - COUCH.w)}, y1: ${signed("COUCH.feet", c.y1 - COUCH.feet)} };`,
  });
  register<typeof FLOOR_EDGE>({
    type: "box", name: "FLOOR_EDGE", file, color: "#6f6",
    get: () => FLOOR_EDGE,
    set: (v) => void Object.assign(FLOOR_EDGE, v),
    box: (c) => footballFloor(c.desksBottom),
    setEdge(edge, v, c) {
      if (edge === "x0") FLOOR_EDGE.side = Math.max(0, v);
      else if (edge === "x1") FLOOR_EDGE.side = Math.max(0, ROOM_W - v);
      else if (edge === "y0") FLOOR_EDGE.underDesks = v - c.desksBottom;
      else FLOOR_EDGE.bottom = Math.max(0, ROOM_H - v);
    },
    code: (f) => `export const FLOOR_EDGE = { side: ${f.side}, underDesks: ${f.underDesks}, bottom: ${f.bottom} };`,
  });
  register<typeof KICK>({
    type: "box", name: "KICK", file, color: "#c8f",
    get: () => KICK,
    set: (v) => void Object.assign(KICK, v),
    box: ({ ball }) => ({ x0: ball.x - KICK.x, y0: ball.y - KICK.y, x1: ball.x + KICK.x, y1: ball.y + KICK.y }),
    setEdge(edge, v, { ball }) {
      const axis = edge[0] as "x" | "y";
      KICK[axis] = Math.max(0, Math.round(edge[1] === "0" ? ball[axis] - v : v - ball[axis]));
    },
    code: (k) => `export const KICK = { x: ${k.x}, y: ${k.y} };`,
  });

  const pt = (decl: string) => (v: Pt) => `export const ${decl} = { x: ${v.x}, y: ${v.y} };`;
  registerPoint("DESK_SIGN", DESK_SIGN, { anchor: "feet", el: "desk sign", size: [20, 7], origin: (c) => c.desk, code: pt("DESK_SIGN: Pt") });
  registerPoint("RADIO", RADIO, { anchor: "feet", el: "radio", code: pt("RADIO: Pt") });
  registerPoint("ARCADE", ARCADE, { anchor: "feet", el: "arcade", code: pt("ARCADE: Pt") });
  registerPoint("BOOK", BOOK, { anchor: "feet", el: "book", code: pt("BOOK: Pt") });
  registerPoint("REFILL_MACHINE", REFILL_MACHINE, { anchor: "feet", el: "refill machine" });
  registerPoint("WATER_STATION", WATER_STATION, { anchor: "feet", el: "water station" });
  const corner = (name: string, v: Pt, el: string, x: (n: number) => string) =>
    registerPoint(name, v, { anchor: "feet", el, code: (p) => `export const ${name}: Pt = { x: ${x(p.x)}, y: ${signed("ROOM_H", p.y - ROOM_H)} };` });
  corner("TALL_PLANT_LEFT", TALL_PLANT_LEFT, "tall plant (left)", String);
  corner("TALL_PLANT_RIGHT", TALL_PLANT_RIGHT, "tall plant (right)", (x) => signed("ROOM_W", x - ROOM_W));
  corner("XMAS_TREE", XMAS_TREE, "christmas tree", (x) => signed("ROOM_W", x - ROOM_W));
  corner("GIFTS", GIFTS, "gifts", (x) => signed("ROOM_W", x - ROOM_W));

  // Standing spots, seats and cups: Character or drink top-lefts, shown as boxes on the overlay.
  const spot = (name: string, v: Pt, o: { origin?: () => Pt; size?: [number, number] } = {}) =>
    registerPoint(name, v, { anchor: "topleft", layer: "spots", size: [16, 16], code: pt(`${name}: Pt`), ...o });
  spot("REFILL_SPOT", REFILL_SPOT);
  spot("BOOK_SPOT", BOOK_SPOT);
  spot("WATER_SPOT", WATER_SPOT);
  spot("REFILL_CUP", REFILL_CUP, { size: [6, 7] });
  spot("WATER_CUP", WATER_CUP, { size: [5, 9] });
  spot("COUCH_SEAT", COUCH_SEAT, { origin: () => COUCH });
  spot("STAND_LEFT", STAND_LEFT, { origin: () => COUCH });
  spot("STAND_RIGHT", STAND_RIGHT, { origin: () => ({ x: COUCH.x + COUCH.w, y: COUCH.y }) });
  spot("ARCADE_QUEUE", ARCADE_QUEUE, { origin: () => ARCADE });
}
