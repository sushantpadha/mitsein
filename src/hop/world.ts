// Desk Hop's world. Pure and deterministic: every lane, obstacle and pickup is a
// function of (seed, row, t), so every client in a run agrees without talking.
// Units: columns and rows are tiles (16 px), t is seconds of world time.

export const COLS = 11;
export const TILE = 16;
export const VISIBLE_ROWS = 9;
/** Rows 0..2 are plain carpet, so a run starts calm. */
export const SAFE_ROWS = 3;
export const MARSHMALLOW_POINTS = 3;
/** Where a looping lane's objects live: a ring a little wider than the room, so they wrap off-screen. */
export const RING_CHAIR = COLS + 4;
export const RING_SPILL = COLS + 6;
/** How long a lane blinks before a paper plane flies through. */
export const PLANE_WARN_S = 0.8;
/** Half the width of a Character's hitbox, in tiles. Forgiving: the sprite is a full tile. */
export const HITBOX = 0.3;
/** The same on Easy mode, for my own Character only. Tunable. */
export const EASY_HITBOX = 0.18;

export type LaneKind = "carpet" | "chairs" | "planes" | "spill";
export type PickupKind = "marshmallow" | "bubble";
export type BlockArt = "plant" | "box";

export interface Lane {
  row: number;
  kind: LaneKind;
  /** Carpet: tiles you can't enter. */
  blocked: { col: number; art: BlockArt }[];
  /** Carpet: things to pick up. */
  pickups: { col: number; kind: PickupKind }[];
  /** Which way things move (1 right, -1 left). */
  dir: 1 | -1;
  /** Tiles per second: chairs, planes, and the drift of the spill's floats. */
  speed: number;
  /** Chairs and spill floats: how many share the ring. */
  count: number;
  /** Starting offset in tiles (chairs, spill) or seconds (planes). */
  phase: number;
  /** Spill floats: each one's width in tiles (1 coaster, 2 book). */
  widths: number[];
  /** Planes: seconds between planes. */
  period: number;
}

export interface WorldObject {
  id: number;
  /** Left edge, in tiles. */
  x: number;
  /** Width in tiles. */
  w: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const mod = (a: number, n: number) => ((a % n) + n) % n;

export function mulberry32(a: number) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A generator for one row (and one purpose, `salt`) of one seed. */
export function rowRng(seed: number, row: number, salt = 0) {
  let h = (seed ^ Math.imul(row + 1013, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return mulberry32((h ^ (h >>> 16)) >>> 0);
}

/** 0 on the first rows, 1 from row 84 on. */
export const difficulty = (row: number) => clamp((row - 4) / 80, 0, 1);

function rawKind(seed: number, row: number): LaneKind {
  if (row < SAFE_ROWS) return "carpet";
  const u = rowRng(seed, row, 1)();
  const d = difficulty(row);
  const chairs = 0.32 + 0.04 * d;
  const planes = row >= 14 ? 0.04 + 0.14 * d : 0;
  const spill = row >= 10 ? 0.05 + 0.13 * d : 0;
  if (u < chairs) return "chairs";
  if (u < chairs + planes) return "planes";
  if (u < chairs + planes + spill) return "spill";
  return "carpet";
}

/** The lane kind of a row. Never four hazard rows in a row. A Gate's row and the plate row before it are always carpet. */
export function kindOf(seed: number, row: number): LaneKind {
  if (isGateRow(row) || isGateRow(row + 1)) return "carpet";
  const k = rawKind(seed, row);
  if (k === "carpet") return k;
  if (rawKind(seed, row - 1) !== "carpet" && rawKind(seed, row - 2) !== "carpet" && rawKind(seed, row - 3) !== "carpet") return "carpet";
  return k;
}

const cache = new Map<string, Lane>();

export function laneAt(seed: number, row: number): Lane {
  const key = `${seed}:${row}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const lane = makeLane(seed, row);
  if (cache.size > 600) cache.clear();
  cache.set(key, lane);
  return lane;
}

export function makeLane(seed: number, row: number): Lane {
  const kind = kindOf(seed, row);
  const d = difficulty(row);
  const lane: Lane = { row, kind, blocked: [], pickups: [], dir: 1, speed: 0, count: 0, phase: 0, widths: [], period: 0 };
  if (kind === "carpet") {
    const r = rowRng(seed, row, 2);
    // Plants and boxes sit at least 3 columns apart and never on an edge column, so there is always a way round.
    // After a spill the carpet is bare, so you can't be left on a float with nowhere to step.
    const max = row < 1 || kindOf(seed, row - 1) === "spill" || isGateRow(row) || isGateRow(row + 1) ? 0 : row < 6 ? 1 : d < 0.3 ? 2 : d < 0.7 ? 3 : 4;
    const want = Math.floor(r() * (max + 1));
    for (let i = 0; i < want; i++) {
      const col = 1 + Math.floor(r() * (COLS - 2));
      const art: BlockArt = r() < 0.6 ? "plant" : "box";
      if (lane.blocked.every((b) => Math.abs(b.col - col) >= 3)) lane.blocked.push({ col, art });
    }
    const free = () => {
      for (let tries = 0; tries < 12; tries++) {
        const col = Math.floor(r() * COLS);
        if (!lane.blocked.some((b) => b.col === col) && !lane.pickups.some((p) => p.col === col)) return col;
      }
      return -1;
    };
    const rp = rowRng(seed, row, 3);
    const pick = (kind: PickupKind) => {
      const col = free();
      if (col >= 0) lane.pickups.push({ col, kind });
    };
    if (row >= 1 && !isGateRow(row) && !isGateRow(row + 1)) {
      if (rp() < 0.3) pick("marshmallow");
      if (rp() < 0.07) pick("marshmallow");
      if (row >= 6 && rp() < 0.05) pick("bubble");
    }
  } else if (kind === "chairs") {
    const r = rowRng(seed, row, 4);
    lane.dir = r() < 0.5 ? 1 : -1;
    lane.speed = 0.9 + 1.7 * d + r() * 0.6;
    const extra = r() < 0.5 ? 1 : 0;
    lane.count = d < 0.25 ? 2 : d < 0.6 ? 3 : 3 + extra;
    lane.phase = r() * RING_CHAIR;
  } else if (kind === "planes") {
    const r = rowRng(seed, row, 5);
    lane.dir = r() < 0.5 ? 1 : -1;
    lane.speed = 10 + 6 * d + r() * 1.5;
    lane.period = Math.max(2.6, 4.8 - 2 * d + r() * 0.8);
    lane.phase = r() * lane.period;
  } else {
    const r = rowRng(seed, row, 6);
    lane.dir = r() < 0.5 ? 1 : -1;
    lane.speed = 0.7 + 1.0 * d + r() * 0.5;
    lane.count = d < 0.3 ? 6 : d < 0.65 ? 5 : 4;
    lane.phase = r() * RING_SPILL;
    for (let i = 0; i < lane.count; i++) lane.widths.push(r() < 0.45 ? 2 : 1);
  }
  return lane;
}

export function isBlocked(seed: number, row: number, col: number): boolean {
  return laneAt(seed, row).blocked.some((b) => b.col === col);
}

export function pickupAt(seed: number, row: number, col: number): PickupKind | null {
  return laneAt(seed, row).pickups.find((p) => p.col === col)?.kind ?? null;
}

/** Chairs, planes or spill floats of a lane at time `t`. Carpet has none. */
export function objectsAt(lane: Lane, t: number): WorldObject[] {
  if (lane.kind === "chairs") {
    const out: WorldObject[] = [];
    for (let i = 0; i < lane.count; i++) out.push({ id: i, x: mod(lane.phase + (i * RING_CHAIR) / lane.count + lane.dir * lane.speed * t, RING_CHAIR) - 2, w: 1 });
    return out;
  }
  if (lane.kind === "spill") {
    const out: WorldObject[] = [];
    const slot = RING_SPILL / lane.count;
    for (let i = 0; i < lane.count; i++) out.push({ id: i, x: mod(lane.phase + i * slot + lane.dir * lane.speed * t, RING_SPILL) - 3, w: lane.widths[i] });
    return out;
  }
  if (lane.kind === "planes") {
    const k = Math.floor((t - lane.phase) / lane.period);
    const u = t - lane.phase - k * lane.period;
    const x = lane.dir > 0 ? -2 + lane.speed * u : COLS + 0.5 - lane.speed * u;
    return x >= -2 && x <= COLS + 1 ? [{ id: 0, x, w: 1.5 }] : [];
  }
  return [];
}

/** A paper plane is about to come through this lane. */
export function planeWarn(lane: Lane, t: number): boolean {
  if (lane.kind !== "planes") return false;
  const k = Math.floor((t - lane.phase) / lane.period);
  const toNext = lane.phase + (k + 1) * lane.period - t;
  return toNext <= PLANE_WARN_S;
}

/** Tiles per second a floating thing drifts; 0 off a spill. */
export const driftOf = (lane: Lane) => (lane.kind === "spill" ? lane.dir * lane.speed : 0);

export type Hit = "chair" | "plane";

/** What knocks a Character standing at centre `cx` in this lane at `t`, if anything. Chairs and planes only; the spill is `itemUnder`. */
export function hitAt(lane: Lane, t: number, cx: number, half = HITBOX): Hit | null {
  if (lane.kind !== "chairs" && lane.kind !== "planes") return null;
  for (const o of objectsAt(lane, t)) {
    // Trim the sprites a little: chairs 0.7 wide, planes 1.1.
    const [a, b] = lane.kind === "chairs" ? [o.x + 0.15, o.x + 0.85] : [o.x + 0.2, o.x + 1.3];
    if (cx + half > a && cx - half < b) return lane.kind === "chairs" ? "chair" : "plane";
  }
  return null;
}

/** The float a Character at centre `cx` would land on, with a quarter tile of slack each side. */
export function itemUnder(lane: Lane, t: number, cx: number): WorldObject | null {
  if (lane.kind !== "spill") return null;
  return objectsAt(lane, t).find((o) => cx >= o.x - 0.25 && cx <= o.x + o.w + 0.25) ?? null;
}

export const scoreOf = (furthest: number, marshmallows: number, gates = 0) => furthest + MARSHMALLOW_POINTS * marshmallows + GATE_BONUS * gates;

// ---- Chains and Gates

/** The first Gate's row, and the rows between Gates. */
export const GATE_FIRST = 10;
export const GATE_EVERY = 12;
/** Points each member of a Chain gets when its Gate opens. */
export const GATE_BONUS = 10;
/** How many rows ahead of the rearmost standing member of your Chain you can hop. */
export const ROPE_MAX = 4;
/** One colour per Chain, in order. */
export const CHAIN_COLORS = ["#ff7a8a", "#5ec8ff", "#ffd34d", "#7be08f", "#c79bff", "#ff9f5a"];

/** A Gate spans this row. The plates are on the row before. */
export const isGateRow = (row: number) => row >= GATE_FIRST && (row - GATE_FIRST) % GATE_EVERY === 0;
/** Which Gate (0, 1, ...) a row holds. */
export const gateIndexOf = (row: number) => (row - GATE_FIRST) / GATE_EVERY;
export const gateRowOf = (index: number) => GATE_FIRST + GATE_EVERY * index;

/**
 * Groups a run's players into Chains: sorted by uid, 1 to 3 players make one Chain, 4 or more make
 * floor(n / 2) Chains of near-equal size (4 is 2+2, 5 is 3+2). Pure, so every client agrees.
 */
export function chainsOf(uids: readonly string[]): string[][] {
  const sorted = [...new Set(uids)].sort();
  const n = sorted.length;
  if (n === 0) return [];
  const k = n <= 3 ? 1 : Math.floor(n / 2);
  const out: string[][] = [];
  let at = 0;
  for (let i = 0; i < k; i++) {
    const size = Math.floor(n / k) + (i < n % k ? 1 : 0);
    out.push(sorted.slice(at, at + size));
    at += size;
  }
  return out;
}

/** The plate columns on a Gate's plate row, one per member, in Chain order (Chain 0 leftmost). Chains are the sizes. */
/**
 * A run's Chains and each Chain's plate columns. Players there by the countdown's end (`late` false) form Chains
 * with chainsOf; anyone who joins later plays as a Chain of one with the middle plate, so a joiner never
 * reshuffles the Chains, their plates or their ropes.
 */
export function runChains(players: readonly { uid: string; late?: boolean }[]): { chains: string[][]; plates: number[][] } {
  const founders = chainsOf(players.filter((p) => !p.late).map((p) => p.uid));
  const taken = new Set(founders.flat());
  const lates = [...new Set(players.filter((p) => p.late && !taken.has(p.uid)).map((p) => p.uid))].sort();
  return {
    chains: [...founders, ...lates.map((u) => [u])],
    plates: [...platesOf(founders.map((c) => c.length)), ...lates.map(() => platesOf([1])[0])],
  };
}

export function platesOf(sizes: readonly number[]): number[][] {
  const total = sizes.reduce((a, b) => a + b, 0);
  const cols = (i: number) => (total <= 1 ? Math.floor(COLS / 2) : Math.round(1 + (i * (COLS - 3)) / (total - 1)));
  let i = 0;
  return sizes.map((n) => Array.from({ length: n }, () => cols(i++)));
}

/** The most rows ahead a member can hop: ROPE_MAX past the rearmost standing mate. Infinity with no mate. */
export const ropeLimit = (mateRows: readonly number[]) => (mateRows.length ? Math.min(...mateRows) + ROPE_MAX : Infinity);

/**
 * A Gate opens when every standing member is on a plate of their Chain, each on a plate of their own, on the plate row.
 * `standing` are the positions (row, col) of the Chain's `play` and `down` members.
 */
export function gateOpens(plateCols: readonly number[], plateRow: number, standing: readonly { row: number; col: number }[]): boolean {
  if (!standing.length) return false;
  const used = new Set<number>();
  for (const m of standing) {
    if (m.row !== plateRow || !plateCols.includes(m.col)) return false;
    used.add(m.col);
  }
  return used.size === standing.length;
}

/** Roomba front edge (in rows) after `tau` seconds since I joined. Starts 3.2 rows behind row 0, speeds up, tops out at 1.1 rows/s. */
export function roombaFront(tau: number): number {
  const T = Math.max(0, tau);
  const a = 0.2;
  const g = 0.0045;
  const cap = 1.1;
  const tc = (cap - a) / g;
  const dist = T <= tc ? a * T + 0.5 * g * T * T : a * tc + 0.5 * g * tc * tc + cap * (T - tc);
  return -3.2 + dist;
}
/** The Roomba is on a tile once its front is this far into it. */
export const ROOMBA_KILL = 0.35;
