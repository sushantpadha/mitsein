// The pool table's physics: a fixed time step, no randomness, no clock. Pure.
// The shooter's screen rolls a shot with `roll` and stores the aim, the power, the first ball hit and where every ball
// ended up; every other screen replays the same roll only to animate it, then snaps to the stored positions, so a float
// that differs between devices can't split the screens. Positions are in table px, from the playfield's top-left corner
// (cushions inside). Every number the human tunes by playing is in `TUNING`.

export const TUNING = {
  /** The playfield, in px. Positions are stored in tenths of a px (`database.rules.json` allows 0..2400 by 0..1200): change them together. */
  table: { w: 240, h: 120 },
  /** A ball's radius. */
  ball: 3,
  /** A ball whose centre comes within this of a pocket's centre is potted. Smaller is harder. */
  pocket: { corner: 5.9, side: 5.5 },
  /** Where the cue ball starts the match. */
  cue: { x: 60, y: 60 },
  /** The tip of the triangle of fifteen: where the first ball sits. The rest rack behind it. */
  rackAt: { x: 160, y: 60 },
  /** The roll: a fixed step (s), the fastest a shot goes (px/s, at power 100) and the slowest (power 1). */
  step: 1 / 120,
  maxSpeed: 420,
  minSpeed: 30,
  /** A rolling ball slows by `roll` px/s every second, and by `drag` of its speed every second. Lower rolls on longer. */
  roll: 30,
  drag: 0.35,
  /** Under this speed (px/s) a ball stops. */
  rest: 2,
  /** How much speed a ball keeps off a cushion, and off another ball along the line between them. 1 would lose none. */
  cushion: 0.78,
  clack: 0.96,
  /** A roll lasts at most this many steps, whatever is still moving. */
  maxSteps: 3600,
  /** The aim line: a short fixed length from the cue ball (px), whatever is in the way. It says nothing about contact. */
  aimLen: 22,
  /** The aim line's length on Easy mode, on my screen only. */
  easyAimLen: 55,
  /** The pointer must be this far (px) from the cue ball to aim at it. */
  aimMin: 5,
  /**
   * The strength slider: how long its first sweep takes at the starting speed (ms; smaller is harder), how much of that
   * speed it gains every second it is held, and the most it gets to.
   */
  sweepMs: 760,
  sweepGain: 0.08,
  sweepTop: 1.75,
  /** The arrow keys: turn (tenths of a degree) and move the cue ball in hand (px) per press. */
  keys: { turn: 10, move: 1 },
  /** How long a turn waits for the shot before the Member is skipped, in ms. `database.rules.json` has the same 45000. */
  turnMs: 45_000,
  /** The longest a rolled shot plays out on every screen before the next turn can be taken, in ms. */
  revealMs: 9000,
  /** A match with this many shots is called off (the rules allow shots 0..299). A safety net: a real one ends sooner. */
  maxShots: 300,
};

export interface Ball {
  /** 0 is the cue ball; 1..15 are the rest (1..7 solid, 8 black, 9..15 striped). */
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
  /** The first ball the cue ball hit, or undefined when it hit none. */
  first?: number;
  /** What a replay animates: every `frameEvery` steps, each ball's x, y (in the order of `ids`), and -1, -1 for one potted. */
  ids: number[];
  frames: number[][];
  /** How many steps it took to settle. */
  steps: number;
  /** What a replay makes sound: at which frame (`frames[at]`), a ball hit a ball, a cushion or fell, and how hard (px/s). */
  events: { at: number; kind: "clack" | "cushion" | "pot"; v: number }[];
}

export type Group = "solid" | "stripe";
export const OBJECTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
/** The group a ball belongs to: 1..7 are solid, 9..15 striped, and the 8 and the cue ball are neither. */
export const groupOf = (id: number): Group | null => (id >= 1 && id <= 7 ? "solid" : id >= 9 && id <= 15 ? "stripe" : null);
export const ballsOf = (g: Group) => (g === "solid" ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15]);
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
/** The aim line's dots from the cue ball, stopping at the cushion. */
export function aimDots(cue: { x: number; y: number }, ang: number, easy = false): { x: number; y: number }[] {
  const d = dirOf(ang), dots: { x: number; y: number }[] = [];
  for (let i = 0; i < (easy ? TUNING.easyAimLen : TUNING.aimLen); i += 2) {
    const x = cue.x + d.x * (5 + i), y = cue.y + d.y * (5 + i);
    if (x < 0 || y < 0 || x > TUNING.table.w || y > TUNING.table.h) break;
    dots.push({ x, y });
  }
  return dots;
}

/** The aim from the cue ball at `from` toward the point `to`, or null when `to` is too near to say. */
export function aimToward(from: { x: number; y: number }, to: { x: number; y: number }): number | null {
  const dx = to.x - from.x, dy = to.y - from.y;
  if (Math.hypot(dx, dy) < TUNING.aimMin) return null;
  const turns = Math.atan2(dy, dx) / (2 * Math.PI);
  return Math.round((((turns % 1) + 1) % 1) * 3600) % 3600;
}
/** The strength after the slider has run for `ms`: it sweeps 1 to 100 and back, a little faster the longer it runs. */
export function sweepPower(ms: number): number {
  const t = Math.max(0, ms), gain = TUNING.sweepGain / 1000;
  const speeding = Math.min(t, (TUNING.sweepTop - 1) / gain);
  const phase = ((speeding + (gain * speeding ** 2) / 2 + (t - speeding) * TUNING.sweepTop) / TUNING.sweepMs) % 2;
  return Math.round(1 + 99 * (phase <= 1 ? phase : 2 - phase));
}

/** The fifteen in a triangle, rows from the tip back: the 8 in the middle, a solid and a stripe in the two back corners. */
const TRIANGLE = [[1], [2, 9], [3, 8, 10], [11, 4, 5, 12], [7, 13, 6, 14, 15]];
const rackSpot = (id: number) => {
  const gap = 2 * R + 0.2;
  const col = gap * Math.cos(Math.PI / 6);
  const row = TRIANGLE.findIndex((r) => r.includes(id));
  const i = TRIANGLE[row].indexOf(id);
  return { x: round1(TUNING.rackAt.x + row * col), y: round1(TUNING.rackAt.y + (i - row / 2) * gap) };
};
/** A fresh table: the cue ball at its start and the fifteen in a triangle, the tip at `rackAt`. */
export function rack(): Ball[] {
  return [{ id: 0, ...TUNING.cue }, ...OBJECTS.map((id) => ({ id, ...rackSpot(id) }))];
}

const clear = (others: Ball[], x: number, y: number) => others.every((b) => Math.hypot(b.x - x, b.y - y) >= 2 * R + 0.5);
/** The cue ball's start, or the nearest free spot toward the rack's end if a ball sits there, so it never lands on one. */
export function respot(others: Ball[]): { x: number; y: number } {
  const free = (x: number) => clear(others, x, TUNING.cue.y);
  for (let x = TUNING.cue.x; x >= R + 1; x -= 2 * R) if (free(x)) return { x, y: TUNING.cue.y };
  for (let x = TUNING.cue.x + 2 * R; x <= T.w - R - 1; x += 2 * R) if (free(x)) return { x, y: TUNING.cue.y };
  return { ...TUNING.cue };
}
/** The 8 ball back on its spot in the rack, or the nearest free spot along the row of the rack if a ball sits there. */
export function respotEight(others: Ball[]): { x: number; y: number } {
  const home = rackSpot(8);
  for (let i = 0; i < 40; i++) {
    for (const x of i ? [home.x + i * 2 * R, home.x - i * 2 * R] : [home.x]) if (x >= R + 1 && x <= T.w - R - 1 && clear(others, x, home.y)) return { x: round1(x), y: home.y };
  }
  return home;
}

/** Whether a ball could sit at (x, y): on the cloth, clear of every other ball and out of the pockets. */
export const isFree = (others: Ball[], x: number, y: number) =>
  x >= R && x <= T.w - R && y >= R && y <= T.h - R && others.every((b) => b.id === 0 || Math.hypot(b.x - x, b.y - y) >= 2 * R + 0.2) && POCKETS.every((p) => Math.hypot(p.x - x, p.y - y) >= p.r + R);
/**
 * Where the cue ball in hand lands when it is dropped at `want`: the nearest free spot, found by pushing it off the
 * cushions, the pockets and the balls. Null if none was found (then the ball stays where it was).
 */
export function placeCue(balls: Ball[], want: { x: number; y: number }): { x: number; y: number } | null {
  let x = Math.min(T.w - R, Math.max(R, want.x)), y = Math.min(T.h - R, Math.max(R, want.y));
  for (let pass = 0; pass < 12; pass++) {
    if (isFree(balls, x, y)) return { x: round1(x), y: round1(y) };
    const hits: { x: number; y: number; d: number }[] = [
      ...balls.filter((b) => b.id !== 0).map((b) => ({ x: b.x, y: b.y, d: 2 * R + 0.3 })),
      ...POCKETS.map((p) => ({ x: p.x, y: p.y, d: p.r + R + 0.3 })),
    ];
    for (const o of hits) {
      const dx = x - o.x, dy = y - o.y, d = Math.hypot(dx, dy);
      if (d < o.d) {
        const nx = d ? dx / d : 1, ny = d ? dy / d : 0;
        x = o.x + nx * o.d;
        y = o.y + ny * o.d;
      }
    }
    x = Math.min(T.w - R, Math.max(R, x));
    y = Math.min(T.h - R, Math.max(R, y));
  }
  return isFree(balls, x, y) ? { x: round1(x), y: round1(y) } : null;
}

/** Whether no ball but the cue ball is left. */
export const cleared = (balls: Ball[]) => !balls.some((b) => b.id !== 0);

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
  let first: number | undefined;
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
            if (first === undefined && (a.id === 0 || b.id === 0)) first = a.id === 0 ? b.id : a.id;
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
  return { balls: [{ id: 0, ...back }, ...left].sort((a, b) => a.id - b.id), potted, ...(first === undefined ? {} : { first }), ids, frames, steps, events };
}

/** The balls as stored: whole tenths of a px, keyed by id. */
export const toStored = (balls: Ball[]): Record<string, { x: number; y: number }> => Object.fromEntries(balls.map((b) => [b.id, { x: Math.round(b.x * 10), y: Math.round(b.y * 10) }]));
export const fromStored = (pos: Record<string, { x: number; y: number }> | undefined): Ball[] =>
  Object.entries(pos ?? {})
    .filter(([, p]) => p)
    .map(([id, p]) => ({ id: Number(id), x: p.x / 10, y: p.y / 10 }))
    .sort((a, b) => a.id - b.id);
