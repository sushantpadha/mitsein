// The pool table's physics: a fixed time step, no randomness, no clock. Pure.
// The shooter's screen rolls a shot with `roll` and stores the aim, the power and where every ball ended up; every other
// screen replays the same roll only to animate it, then snaps to the stored positions, so a float that differs between
// devices can't split the screens. Positions are in table px, from the playfield's top-left corner (cushions inside).
// Every number the human tunes by playing is in `TUNING`. It starts on the easy side: big pockets, a guide line.

export const TUNING = {
  /** The playfield, in px. Positions are stored in tenths of a px (`database.rules.json` allows 0..1600 by 0..800): change them together. */
  table: { w: 160, h: 80 },
  /** A ball's radius. */
  ball: 3,
  /** A ball whose centre comes within this of a pocket's centre is potted. Bigger is easier. */
  pocket: { corner: 7.5, side: 7 },
  /** Where the cue ball starts, and goes back to when potted. */
  cue: { x: 38, y: 40 },
  /** The tip of the triangle of six: where the first ball sits. The rest rack behind it. */
  rackAt: { x: 104, y: 40 },
  /** The roll: a fixed step (s), the fastest a shot goes (px/s, at power 100) and the slowest (power 1). */
  step: 1 / 120,
  maxSpeed: 250,
  minSpeed: 30,
  /** A rolling ball slows by `roll` px/s every second, and by `drag` of its speed every second. Lower rolls on longer. */
  roll: 26,
  drag: 0.35,
  /** Under this speed (px/s) a ball stops. */
  rest: 2,
  /** How much speed a ball keeps off a cushion, and off another ball along the line between them. 1 would lose none. */
  cushion: 0.78,
  clack: 0.96,
  /** A roll lasts at most this many steps, whatever is still moving. */
  maxSteps: 2400,
  /** The aim guide: how far the line runs from the cue ball (px), the first thing it touches shown if within. 0 turns it off. */
  guideLen: 70,
  /** Dragging from the cue ball: under `pull.min` px is no shot, `pull.max` and over is full power. */
  pull: { min: 6, max: 56 },
  /** The arrow keys: turn (tenths of a degree) and power (out of 100) per press. */
  keys: { turn: 20, power: 5 },
  /** How long a turn waits for the shot before the Member is skipped, in ms. `database.rules.json` has the same 45000. */
  turnMs: 45_000,
  /** The longest a rolled shot plays out on every screen before the next turn can be taken, in ms. */
  revealMs: 9000,
  /** Shots each team takes in a round (`team-match.ts` counts them). */
  shotsPerRound: 5,
};

export interface Ball {
  /** 0 is the cue ball; 1..6 are the rest. */
  id: number;
  x: number;
  y: number;
}
/** A shot: the aim in tenths of a degree (0..3599, 0 is right, 900 is down) and the power (1..100). Whole numbers, so they are stored exactly. */
export interface Aim {
  ang: number;
  pw: number;
}
export interface Rolled {
  /** Where each ball ended, in id order, to 0.1 px; the potted ones are gone, and a potted cue ball is back at its start. */
  balls: Ball[];
  /** Ids potted, in the order they fell. 0 is the cue ball. */
  potted: number[];
  /** What a replay animates: every `frameEvery` steps, each ball's x, y (in the order of `ids`), and -1, -1 for one potted. */
  ids: number[];
  frames: number[][];
  /** How many steps it took to settle. */
  steps: number;
  /** What a replay makes sound: at which frame (`frames[at]`), a ball hit a ball, a cushion or fell, and how hard (px/s). */
  events: { at: number; kind: "clack" | "cushion" | "pot"; v: number }[];
}

export const OBJECTS = [1, 2, 3, 4, 5, 6];
export const FRAME_EVERY = 2;
const { table: T, ball: R } = TUNING;
export const POCKETS = [
  { x: 0, y: 0, r: TUNING.pocket.corner },
  { x: T.w / 2, y: 0, r: TUNING.pocket.side },
  { x: T.w, y: 0, r: TUNING.pocket.corner },
  { x: 0, y: T.h, r: TUNING.pocket.corner },
  { x: T.w / 2, y: T.h, r: TUNING.pocket.side },
  { x: T.w, y: T.h, r: TUNING.pocket.corner },
];

const round1 = (n: number) => Math.round(n * 10) / 10;
export const angleOf = (ang: number) => (ang / 3600) * 2 * Math.PI;
/** The aim as a unit vector. */
export const dirOf = (ang: number) => ({ x: Math.cos(angleOf(ang)), y: Math.sin(angleOf(ang)) });
export const speedOf = (pw: number) => TUNING.minSpeed + ((TUNING.maxSpeed - TUNING.minSpeed) * (Math.min(100, Math.max(1, pw)) - 1)) / 99;
/** The aim and power for a drag from the cue ball at `from` to `to` (the shot goes toward `to`), or null when it is too short to be a shot. */
export function aimFromPull(from: { x: number; y: number }, to: { x: number; y: number }): Aim | null {
  const dx = to.x - from.x, dy = to.y - from.y;
  const d = Math.hypot(dx, dy);
  if (d < TUNING.pull.min) return null;
  const turns = Math.atan2(dy, dx) / (2 * Math.PI);
  return { ang: Math.round(((turns % 1) + 1) % 1 * 3600) % 3600, pw: Math.round(1 + (99 * Math.min(1, (d - TUNING.pull.min) / (TUNING.pull.max - TUNING.pull.min)))) };
}
/** How far a drag of this power runs from the cue ball. */
export const pullLength = (pw: number) => TUNING.pull.min + ((TUNING.pull.max - TUNING.pull.min) * (pw - 1)) / 99;

/** A fresh table: the cue ball at its start and the six in a triangle, the first at `rackAt`, the rest behind it. */
export function rack(): Ball[] {
  const gap = 2 * R + 0.2;
  const col = gap * Math.cos(Math.PI / 6);
  const at = TUNING.rackAt;
  const spots = [[0, 0], [1, -0.5], [1, 0.5], [2, -1], [2, 0], [2, 1]];
  return [{ id: 0, ...TUNING.cue }, ...spots.map(([c, r], i) => ({ id: i + 1, x: round1(at.x + c * col), y: round1(at.y + r * gap) }))];
}

/** The cue ball's start, or the nearest free spot toward the rack's end if a ball sits there, so it never lands on one. */
export function respot(others: Ball[]): { x: number; y: number } {
  const free = (x: number) => others.every((b) => Math.hypot(b.x - x, b.y - TUNING.cue.y) >= 2 * R + 0.5);
  for (let x = TUNING.cue.x; x >= R + 1; x -= 2 * R) if (free(x)) return { x, y: TUNING.cue.y };
  for (let x = TUNING.cue.x + 2 * R; x <= T.w - R - 1; x += 2 * R) if (free(x)) return { x, y: TUNING.cue.y };
  return { ...TUNING.cue };
}

/** Whether no ball but the cue ball is left. */
export const cleared = (balls: Ball[]) => !balls.some((b) => b.id !== 0);

/** What the aim line first touches: the distance along it from the cue ball, and what. Pure geometry on the table as it stands. */
export function firstContact(balls: Ball[], ang: number): { dist: number; hit: "ball" | "cushion"; id?: number } {
  const cue = balls.find((b) => b.id === 0);
  if (!cue) return { dist: 0, hit: "cushion" };
  const d = dirOf(ang);
  let best = { dist: Infinity, hit: "cushion" as "ball" | "cushion", id: undefined as number | undefined };
  for (const b of balls) {
    if (b.id === 0) continue;
    const ox = b.x - cue.x, oy = b.y - cue.y;
    const along = ox * d.x + oy * d.y;
    if (along <= 0) continue;
    const off2 = ox * ox + oy * oy - along * along;
    if (off2 >= 4 * R * R) continue;
    const dist = along - Math.sqrt(4 * R * R - off2);
    if (dist < best.dist) best = { dist: Math.max(0, dist), hit: "ball", id: b.id };
  }
  const wall = (lo: number, hi: number, p: number, v: number) => (v > 1e-9 ? (hi - p) / v : v < -1e-9 ? (lo - p) / v : Infinity);
  const cushion = Math.min(wall(R, T.w - R, cue.x, d.x), wall(R, T.h - R, cue.y, d.y));
  if (cushion < best.dist) best = { dist: Math.max(0, cushion), hit: "cushion", id: undefined };
  return best.id === undefined ? { dist: best.dist, hit: best.hit } : { dist: best.dist, hit: best.hit, id: best.id };
}

interface Live {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gone: boolean;
}

/**
 * Rolls one shot from `start` and returns where everything ended. Same input, same output, always: nothing here reads a
 * clock or a random number. The cue ball is struck along the aim at the power's speed. `probe` (for tests) sees every
 * ball's speed after each step.
 */
export function roll(start: Ball[], aim: Aim, probe?: (speeds: number[]) => void): Rolled {
  const live: Live[] = start.map((b) => ({ id: b.id, x: b.x, y: b.y, vx: 0, vy: 0, gone: false }));
  const ids = live.map((b) => b.id);
  const cue = live.find((b) => b.id === 0);
  const potted: number[] = [];
  const frames: number[][] = [];
  const events: Rolled["events"] = [];
  /** The frame the next `snap` will be. */
  const at = () => frames.length;
  const snap = () => frames.push(live.flatMap((b) => (b.gone ? [-1, -1] : [b.x, b.y])));
  if (cue) {
    const d = dirOf(aim.ang), v = speedOf(aim.pw);
    cue.vx = d.x * v;
    cue.vy = d.y * v;
  }
  snap();
  const dt = TUNING.step;
  let steps = 0;
  for (let s = 1; s <= TUNING.maxSteps; s++) {
    steps = s;
    let moving = false;
    for (const b of live) {
      if (b.gone) continue;
      // Slow down: a steady pull plus a share of the speed, and stop under `rest`.
      let v = Math.hypot(b.vx, b.vy);
      if (v > 0) {
        const keep = Math.max(0, v - TUNING.roll * dt) * (1 - TUNING.drag * dt);
        if (keep < TUNING.rest) b.vx = b.vy = 0;
        else {
          b.vx *= keep / v;
          b.vy *= keep / v;
          moving = true;
        }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      // A pocket takes the ball whose centre comes close enough.
      if (POCKETS.some((p) => Math.hypot(b.x - p.x, b.y - p.y) < p.r)) {
        b.gone = true;
        potted.push(b.id);
        events.push({ at: at(), kind: "pot", v: Math.round(Math.hypot(b.vx, b.vy)) });
        continue;
      }
      // A cushion turns it back, losing some speed.
      if (b.x < R || b.x > T.w - R) {
        if ((b.x < R && b.vx < 0) || (b.x > T.w - R && b.vx > 0)) {
          events.push({ at: at(), kind: "cushion", v: Math.round(Math.abs(b.vx)) });
          b.vx = -b.vx * TUNING.cushion;
        }
        b.x = Math.min(T.w - R, Math.max(R, b.x));
      }
      if (b.y < R || b.y > T.h - R) {
        if ((b.y < R && b.vy < 0) || (b.y > T.h - R && b.vy > 0)) {
          events.push({ at: at(), kind: "cushion", v: Math.round(Math.abs(b.vy)) });
          b.vy = -b.vy * TUNING.cushion;
        }
        b.y = Math.min(T.h - R, Math.max(R, b.y));
      }
    }
    // Balls that meet swap the speed along the line between them (equal weights), keeping `clack` of it. Fixed order.
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < live.length; i++) {
        for (let j = i + 1; j < live.length; j++) {
          const a = live[i], b = live[j];
          if (a.gone || b.gone) continue;
          const dx = b.x - a.x, dy = b.y - a.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= 4 * R * R) continue;
          const d = Math.sqrt(d2) || 1e-6;
          const nx = dx / d, ny = dy / d;
          const push = (2 * R - d) / 2;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (closing > 0) {
            events.push({ at: at(), kind: "clack", v: Math.round(closing) });
            const j2 = ((1 + TUNING.clack) / 2) * closing;
            a.vx -= j2 * nx;
            a.vy -= j2 * ny;
            b.vx += j2 * nx;
            b.vy += j2 * ny;
            moving = true;
          }
        }
      }
    }
    for (const b of live) {
      if (b.gone) continue;
      b.x = Math.min(T.w - R, Math.max(R, b.x));
      b.y = Math.min(T.h - R, Math.max(R, b.y));
    }
    probe?.(live.map((b) => (b.gone ? 0 : Math.hypot(b.vx, b.vy))));
    if (s % FRAME_EVERY === 0) snap();
    if (!moving && live.every((b) => b.gone || (b.vx === 0 && b.vy === 0))) break;
  }
  snap();
  const left = live.filter((b) => !b.gone && b.id !== 0).map((b) => ({ id: b.id, x: round1(b.x), y: round1(b.y) }));
  const cueBall = live.find((b) => b.id === 0 && !b.gone);
  const back = cueBall ? { x: round1(cueBall.x), y: round1(cueBall.y) } : respot(left);
  return { balls: [{ id: 0, ...back }, ...left].sort((a, b) => a.id - b.id), potted, ids, frames, steps, events };
}

/** The balls as stored: whole tenths of a px, keyed by id. */
export const toStored = (balls: Ball[]): Record<string, { x: number; y: number }> => Object.fromEntries(balls.map((b) => [b.id, { x: Math.round(b.x * 10), y: Math.round(b.y * 10) }]));
export const fromStored = (pos: Record<string, { x: number; y: number }> | undefined): Ball[] =>
  Object.entries(pos ?? {})
    .map(([id, p]) => ({ id: Number(id), x: p.x / 10, y: p.y / 10 }))
    .sort((a, b) => a.id - b.id);
