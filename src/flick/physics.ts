// Football's physics: a fixed time step, no randomness, no clock. Pure.
// The flicker's screen rolls a flick with `roll` and stores the aim and where everything ended up; every other screen
// replays the same roll only to animate it, then snaps to the stored positions, so a float that differs between devices
// can't split the screens. Positions are in pitch px from the playfield's top-left corner. Every number the human tunes
// by playing is in `TUNING`.
//
// The pitch is a rectangle with its four corners cut off and a bulge pushing in from the middle of each long side, so a
// ball can be banked off them but seldom straight in. A goal sits
// in the middle of each short side (left is Red's, right is Blue's) with a net behind it. Players can't enter a goal; the
// ball can. Ids: 0 is the ball, 1 to 3 Red's players, 4 to 6 Blue's.
import type { Team } from "../team-match";

export const TUNING = {
  /** The playfield, in px. Positions are stored in tenths of a px: `database.rules.json` has matching limits. */
  pitch: { w: 240, h: 136 },
  /**
   * How far each corner is cut, along the long side (x) and the short one (y). Steeper than 45 degrees on purpose: a ball
   * driven along the side comes back up the pitch, where a 45 degree corner would drop it across the goal's mouth.
   */
  cut: { x: 24, y: 42 },
  /**
   * The bulge in the middle of each long side: how far it reaches in, and half its width at the side and at its tip. It
   * stands in the way of a ball banked toward the far goal from a team's own half.
   */
  bulge: { depth: 34, base: 20, tip: 9 },
  /** The goal's mouth, and how deep its net is behind the line (px). */
  goal: { w: 32, depth: 12 },
  /** The net slopes down toward its back (px/s^2), so a ball over the line but not yet fully in rolls in rather than hanging on the line. */
  netSlope: 90,
  /** A player's radius and weight, and the smaller, lighter ball's. */
  player: { r: 6, mass: 1 },
  ball: { r: 3.5, mass: 0.35 },
  /** Red's kick-off layout (Blue's is the mirror image): the player near its goal, two further up, and the ball in the centre. */
  kickoff: { back: { x: 24, y: 68 }, wings: [{ x: 76, y: 34 }, { x: 76, y: 102 }], ball: { x: 120, y: 68 } },
  /** The roll: a fixed step (s). A flick at strength 100 sends a player at `maxSpeed` px/s, strength 1 at `minSpeed`. */
  step: 1 / 240,
  maxSpeed: 300,
  minSpeed: 40,
  /** Everything slows by `roll` px/s every second and by `drag` of its speed every second. The ball rolls a little farther than a player. */
  roll: { player: 70, ball: 45 },
  drag: { player: 1.5, ball: 1.3 },
  /** Under this speed (px/s) a body stops. */
  rest: 3,
  /** How much speed a body keeps off a wall: the ball bounces well, a player less. */
  wallBounce: { player: 0.5, ball: 0.88 },
  /** How much of the closing speed comes back when two bodies meet. */
  hitBounce: { players: 0.6, ballPlayer: 0.85 },
  /** A roll lasts at most this many steps, whatever is still moving. */
  maxSteps: 240 * 14,
  /** Pulling back: farther than `cancel` from the player (px) is a flick, `max` is the hardest. Letting go nearer than `cancel` cancels. */
  pull: { max: 36, cancel: 6 },
  /** The direction line shown while aiming: a short fixed length from the player's edge (px). It says nothing about contact. */
  aimLen: 22,
  /** Keyboard: tenths of a degree per press, and strength per press. */
  keys: { turn: 40, power: 6 },
  /** How long a turn waits for the flick before the Member is skipped, in ms. `database.rules.json` has the same 45000. */
  turnMs: 45_000,
  /** The longest a rolled flick plays out on every screen before the next turn can be taken, in ms. */
  revealMs: 9000,
  /** How long the goal celebration lasts, in ms. */
  goalMs: 1700,
  /** First to this many goals wins. */
  firstTo: 3,
  /** After this many flicks the team ahead wins; if level, the next goal wins. */
  softCap: 120,
  /** A match with this many flicks is called off (the rules allow flicks 0..199). */
  maxFlicks: 200,
};

export interface Body {
  /** 0 is the ball; 1 to 3 are Red's players, 4 to 6 Blue's. */
  id: number;
  x: number;
  y: number;
}
/** A flick: the aim in tenths of a degree (0..3599, 0 is right, 900 is down), the strength (1..100). Whole numbers, so they are stored exactly. */
export interface Aim {
  ang: number;
  pw: number;
}
export interface Rolled {
  /** Where each body ended, in id order, to 0.1 px. After a goal the ball is where it crossed into the net. */
  bodies: Body[];
  /** The team that scored, if the ball went fully over a goal line (own goals count for the other team). */
  goal?: Team;
  /** What a replay animates: every `FRAME_EVERY` steps, each body's x, y (in the order of `ids`). */
  ids: number[];
  frames: number[][];
  steps: number;
  /** What a replay makes sound: at which frame (`frames[at]`) something happened, and how hard (px/s). */
  events: { at: number; kind: "hit" | "wall" | "goal"; v: number }[];
}

export const FRAME_EVERY = 4;
export const BALL = 0;
export const PLAYERS: Record<Team, number[]> = { red: [1, 2, 3], blue: [4, 5, 6] };
export const teamOfId = (id: number): Team | null => (id >= 1 && id <= 3 ? "red" : id >= 4 && id <= 6 ? "blue" : null);
/** The number a player wears, 1 to 3. */
export const numberOf = (id: number) => ((id - 1) % 3) + 1;
export const radiusOf = (id: number) => (id === BALL ? TUNING.ball.r : TUNING.player.r);

const { pitch: P, cut: C, bulge: U, goal: G } = TUNING;
/** The goal's mouth on the goal line: from `GY0` to `GY1`. */
export const GY0 = (P.h - G.w) / 2;
export const GY1 = (P.h + G.w) / 2;

interface Seg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}
const seg = (ax: number, ay: number, bx: number, by: number): Seg => ({ ax, ay, bx, by });
/** The outline as a polygon, clockwise from the top left. The goal mouths are part of its two short sides. */
export const OUTLINE: [number, number][] = [
  [C.x, 0], [P.w / 2 - U.base, 0], [P.w / 2 - U.tip, U.depth], [P.w / 2 + U.tip, U.depth], [P.w / 2 + U.base, 0], [P.w - C.x, 0],
  [P.w, C.y], [P.w, P.h - C.y],
  [P.w - C.x, P.h], [P.w / 2 + U.base, P.h], [P.w / 2 + U.tip, P.h - U.depth], [P.w / 2 - U.tip, P.h - U.depth], [P.w / 2 - U.base, P.h], [C.x, P.h],
  [0, P.h - C.y], [0, C.y],
];
const SIDES: Seg[] = OUTLINE.map(([x, y], i) => seg(x, y, ...OUTLINE[(i + 1) % OUTLINE.length]));
/** How far a point is inside the outline (px); negative outside it. */
export function inside(x: number, y: number): number {
  let near = Infinity, within = false;
  for (const s of SIDES) {
    const dx = s.bx - s.ax, dy = s.by - s.ay;
    const t = Math.min(1, Math.max(0, ((x - s.ax) * dx + (y - s.ay) * dy) / (dx * dx + dy * dy)));
    near = Math.min(near, Math.hypot(x - s.ax - dx * t, y - s.ay - dy * t));
    if (s.ay > y !== s.by > y && x < s.ax + (dx * (y - s.ay)) / dy) within = !within;
  }
  return within ? near : -near;
}
/** The outline, but for the goal mouths: every body bounces off these. */
const WALLS: Seg[] = [
  ...SIDES.filter((s) => s.ax !== s.bx),
  seg(P.w, C.y, P.w, GY0),
  seg(P.w, GY1, P.w, P.h - C.y),
  seg(0, P.h - C.y, 0, GY1),
  seg(0, GY0, 0, C.y),
];
/** The goal lines: they stop a player but not the ball. */
const MOUTHS: Seg[] = [seg(0, GY0, 0, GY1), seg(P.w, GY0, P.w, GY1)];
/** The nets: the ball stops at their sides and back. A player never gets this far. */
const NETS: Seg[] = [
  seg(0, GY0, -G.depth, GY0),
  seg(-G.depth, GY0, -G.depth, GY1),
  seg(-G.depth, GY1, 0, GY1),
  seg(P.w, GY0, P.w + G.depth, GY0),
  seg(P.w + G.depth, GY0, P.w + G.depth, GY1),
  seg(P.w + G.depth, GY1, P.w, GY1),
];
export const wallsFor = (id: number): Seg[] => (id === BALL ? [...WALLS, ...NETS] : [...WALLS, ...MOUTHS]);

const round1 = (n: number) => Math.round(n * 10) / 10;
export const angleOf = (ang: number) => (ang / 3600) * 2 * Math.PI;
/** The aim as a unit vector. */
export const dirOf = (ang: number) => ({ x: Math.cos(angleOf(ang)), y: Math.sin(angleOf(ang)) });
const clampPw = (pw: number) => Math.min(100, Math.max(1, pw));
export const speedOf = (pw: number) => TUNING.minSpeed + ((TUNING.maxSpeed - TUNING.minSpeed) * (clampPw(pw) - 1)) / 99;
/** The tenths of a degree from `from` toward `to`, or null when `to` is too near to say. */
export function aimToward(from: { x: number; y: number }, to: { x: number; y: number }, min = 0.5): number | null {
  const dx = to.x - from.x, dy = to.y - from.y;
  if (Math.sqrt(dx * dx + dy * dy) < min) return null;
  const turns = Math.atan2(dy, dx) / (2 * Math.PI);
  return Math.round((((turns % 1) + 1) % 1) * 3600) % 3600;
}
/** How far back (px) a pull of strength `pw` reaches, and the strength a pull of `len` px means (null: too short, cancelled). */
export const pullLength = (pw: number) => TUNING.pull.cancel + ((TUNING.pull.max - TUNING.pull.cancel) * (clampPw(pw) - 1)) / 99;
export function strengthOfPull(len: number): number | null {
  if (len < TUNING.pull.cancel) return null;
  return Math.round(clampPw(1 + (99 * (len - TUNING.pull.cancel)) / (TUNING.pull.max - TUNING.pull.cancel)));
}

const mirror = (p: { x: number; y: number }) => ({ x: P.w - p.x, y: p.y });
/** The kick-off layout: the ball in the centre, each team's back player near its goal and two further up, mirrored. */
export function kickoff(): Body[] {
  const k = TUNING.kickoff;
  const red = [k.back, ...k.wings];
  return [
    { id: BALL, ...k.ball },
    ...red.map((p, i) => ({ id: PLAYERS.red[i], ...p })),
    ...red.map((p, i) => ({ id: PLAYERS.blue[i], ...mirror(p) })),
  ];
}

interface Live {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  m: number;
}

/**
 * Rolls one flick from `start` and returns where everything ended. Same input, same output, always: nothing here reads a
 * clock or a random number. Player `pid` is sent along the aim at the strength's speed. The roll stops the moment the
 * ball is fully over a goal line.
 */
export function roll(start: Body[], flick: Aim & { pid: number }): Rolled {
  const live: Live[] = start.map((b) => ({ id: b.id, x: b.x, y: b.y, vx: 0, vy: 0, r: radiusOf(b.id), m: b.id === BALL ? TUNING.ball.mass : TUNING.player.mass }));
  const ids = live.map((b) => b.id);
  const frames: number[][] = [];
  const events: Rolled["events"] = [];
  const at = () => frames.length;
  const snap = () => frames.push(live.flatMap((b) => [b.x, b.y]));
  const mover = live.find((b) => b.id === flick.pid);
  if (mover) {
    const d = dirOf(flick.ang), v = speedOf(flick.pw);
    mover.vx = d.x * v;
    mover.vy = d.y * v;
  }
  const ball = live.find((b) => b.id === BALL);
  let goal: Team | undefined;
  snap();
  const dt = TUNING.step;
  let steps = 0;
  for (let s = 1; s <= TUNING.maxSteps; s++) {
    steps = s;
    let moving = false;
    for (const b of live) {
      const kind = b.id === BALL ? "ball" : "player";
      const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      if (v > 0) {
        const keep = Math.max(0, v - TUNING.roll[kind] * dt) * (1 - TUNING.drag[kind] * dt);
        if (keep < TUNING.rest) b.vx = b.vy = 0;
        else {
          b.vx *= keep / v;
          b.vy *= keep / v;
          moving = true;
        }
      }
      if (b.id === BALL && (b.x < 0 || b.x > P.w)) {
        b.vx += (b.x < 0 ? -1 : 1) * TUNING.netSlope * dt;
        moving = true;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    // Walls turn a body back, losing some speed. Twice, so a body in a corner is pushed out of both walls.
    for (let pass = 0; pass < 2; pass++) {
      for (const b of live) {
        const e = b.id === BALL ? TUNING.wallBounce.ball : TUNING.wallBounce.player;
        for (const w of wallsFor(b.id)) {
          const vn = bounceOff(b, w, e);
          if (vn !== null && pass === 0) events.push({ at: at(), kind: "wall", v: Math.round(vn) });
        }
      }
    }
    // Bodies that meet swap speed along the line between them, by weight. Fixed order.
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < live.length; i++) {
        for (let j = i + 1; j < live.length; j++) {
          const a = live[i], b = live[j];
          const dx = b.x - a.x, dy = b.y - a.y;
          const d2 = dx * dx + dy * dy, reach = a.r + b.r;
          if (d2 >= reach * reach) continue;
          const d = Math.sqrt(d2) || 1e-6;
          const nx = dx / d, ny = dy / d;
          const push = reach - d;
          const wa = b.m / (a.m + b.m), wb = a.m / (a.m + b.m);
          a.x -= nx * push * wa;
          a.y -= ny * push * wa;
          b.x += nx * push * wb;
          b.y += ny * push * wb;
          const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (closing > 0) {
            const e = a.id === BALL || b.id === BALL ? TUNING.hitBounce.ballPlayer : TUNING.hitBounce.players;
            const j2 = ((1 + e) * closing) / (1 / a.m + 1 / b.m);
            a.vx -= (j2 / a.m) * nx;
            a.vy -= (j2 / a.m) * ny;
            b.vx += (j2 / b.m) * nx;
            b.vy += (j2 / b.m) * ny;
            events.push({ at: at(), kind: "hit", v: Math.round(closing) });
            moving = true;
          }
        }
      }
    }
    // The ball fully over a goal line is a goal for the team attacking that goal.
    if (ball && (ball.x < -ball.r || ball.x > P.w + ball.r)) {
      goal = ball.x < 0 ? "blue" : "red";
      events.push({ at: at(), kind: "goal", v: Math.round(Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy)) });
      break;
    }
    if (s % FRAME_EVERY === 0) snap();
    if (!moving && live.every((b) => b.vx === 0 && b.vy === 0)) break;
  }
  snap();
  const bodies = live.map((b) => ({ id: b.id, x: round1(b.x), y: round1(b.y) })).sort((a, b) => a.id - b.id);
  return { bodies, ...(goal ? { goal } : {}), ids, frames, steps, events };
}

/** Pushes a body out of a wall and turns its speed if it is going in. Returns the speed it hit with, or null if it hit nothing. */
function bounceOff(b: Live, w: Seg, e: number): number | null {
  const abx = w.bx - w.ax, aby = w.by - w.ay;
  const len2 = abx * abx + aby * aby;
  const t = Math.min(1, Math.max(0, ((b.x - w.ax) * abx + (b.y - w.ay) * aby) / len2));
  const dx = b.x - (w.ax + abx * t), dy = b.y - (w.ay + aby * t);
  const d2 = dx * dx + dy * dy;
  if (d2 >= b.r * b.r) return null;
  const d = Math.sqrt(d2);
  const len = Math.sqrt(len2);
  // Dead on the wall: use its own normal, pointing into the pitch (the walls run clockwise).
  const nx = d > 1e-9 ? dx / d : -aby / len, ny = d > 1e-9 ? dy / d : abx / len;
  b.x += nx * (b.r - d);
  b.y += ny * (b.r - d);
  const vn = b.vx * nx + b.vy * ny;
  if (vn >= 0) return null;
  b.vx -= (1 + e) * vn * nx;
  b.vy -= (1 + e) * vn * ny;
  return -vn;
}

/** The bodies as stored: whole tenths of a px, keyed by id. */
export const toStored = (bodies: Body[]): Record<string, { x: number; y: number }> => Object.fromEntries(bodies.map((b) => [b.id, { x: Math.round(b.x * 10), y: Math.round(b.y * 10) }]));
export const fromStored = (pos: Record<string, { x: number; y: number }> | undefined): Body[] =>
  Object.entries(pos ?? {})
    .filter(([, p]) => p)
    .map(([id, p]) => ({ id: Number(id), x: p.x / 10, y: p.y / 10 }))
    .sort((a, b) => a.id - b.id);
