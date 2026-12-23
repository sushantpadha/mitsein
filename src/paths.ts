// Pathfinding over a scene's solid map: where a Character's top-left can stand (its BODY touches nothing), the nearest
// such point to any other, and a straightened walk between two points. `behind` furniture can be walked past, hidden
// by it, when there is no good way round, but not stood in. Pure: the same map and input give the same answer.
import { bodyAt, ROOM_H, ROOM_W, solidCounter, WALL, type Box, type DeskSpot } from "./desk-layout";

type Pt = { x: number; y: number };

/** The highest a floor walk goes (a Character's top-left): its upper body overlaps the back wall, its feet don't. */
export const TOP = WALL - 10;
const W = ROOM_W - 16 + 1;
const H = ROOM_H - 16 - TOP + 1;
const N = W * H;

export interface Floor {
  /** Solid pixels under a Character standing at each cell. */
  solid: Uint16Array;
  /** 1 for the cells a walk can cross: the largest connected area clear of everything solid. */
  reach: Uint8Array;
  /** 1 for the cells of it where a walk can end: clear of `behind` furniture too. */
  main: Uint8Array;
}

const cell = (p: Pt) => Math.min(H - 1, Math.max(0, Math.round(p.y) - TOP)) * W + Math.min(W - 1, Math.max(0, Math.round(p.x)));
const point = (i: number): Pt => ({ x: i % W, y: ((i / W) | 0) + TOP });
/** The four straight neighbours of a cell, then the diagonals. */
const around = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const;

const floors = new Map<string, Floor>();
/** The floor between `desks`, the `boxes` of everything else solid and what can be walked `behind`. Cached by what's in it. */
export function floor(desks: DeskSpot[], boxes: Box[], behind: Box[] = []): Floor {
  const key = JSON.stringify([desks, boxes, behind]);
  let f = floors.get(key);
  if (f) return f;
  const hits = solidCounter(desks, boxes);
  const solid = new Uint16Array(N);
  for (let i = 0; i < N; i++) solid[i] = hits(bodyAt(point(i)));
  const main = new Uint8Array(N);
  const seen = new Uint8Array(N);
  let best: number[] = [];
  for (let s = 0; s < N; s++) {
    if (seen[s] || solid[s]) continue;
    const area = [s];
    seen[s] = 1;
    for (let k = 0; k < area.length; k++) {
      const x = area[k] % W, y = (area[k] / W) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = x + around[d][0], ny = y + around[d][1], j = ny * W + nx;
        if (nx >= 0 && nx < W && ny >= 0 && ny < H && !seen[j] && !solid[j]) (seen[j] = 1), area.push(j);
      }
    }
    if (area.length > best.length) best = area;
  }
  const reach = new Uint8Array(N), soft = solidCounter([], behind);
  for (const i of best) (reach[i] = 1), (main[i] = soft(bodyAt(point(i))) ? 0 : 1);
  // ponytail: a handful of layouts exist; the Layout Editor's drags make more, so drop them all now and then.
  if (floors.size > 16) floors.clear();
  floors.set(key, (f = { solid, reach, main }));
  return f;
}

/** Whether a walk can end at `p`; with `behind`, or cross it behind furniture. */
export const standable = (f: Floor, p: Pt, behind = false) =>
  p.x >= 0 && p.x < W && p.y >= TOP && p.y < TOP + H && !!(behind ? f.reach : f.main)[cell(p)];

/**
 * The walkable point nearest `p` that also passes `ok`. `tall` above 1 counts a step up or down that many times,
 * so the answer is rather beside `p` than above or below it.
 */
export function nearest(f: Floor, p: Pt, ok: (q: Pt) => boolean = () => true, tall = 1): Pt {
  let best = p, score = Infinity;
  for (let i = 0; i < N; i++) {
    if (!f.main[i]) continue;
    const q = point(i), dx = q.x - p.x, dy = (q.y - p.y) * tall, s = dx * dx + dy * dy;
    if (s < score && ok(q)) [best, score] = [q, s];
  }
  return best;
}

/** Dijkstra from `from` until `done`, with small integer costs (0 is a wall). Returns the cells walked, `from` first. */
function search(from: number, done: (i: number) => boolean, cost: (i: number, j: number) => number): number[] {
  const dist = new Int32Array(N).fill(2 ** 30), prev = new Int32Array(N).fill(-1);
  // A ring of buckets, one per distance: every step costs less than its size.
  const ring: number[][] = Array.from({ length: 64 }, () => []);
  dist[from] = 0;
  ring[0].push(from);
  for (let d = 0, left = 1; left > 0; d++) {
    const bucket = ring[d % 64];
    for (let k = 0; k < bucket.length; k++) {
      const i = bucket[k];
      left--;
      if (dist[i] !== d) continue;
      if (done(i)) {
        const out = [i];
        while (prev[out[0]] >= 0) out.unshift(prev[out[0]]);
        return out;
      }
      const x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of around) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        const j = ny * W + nx, c = cost(i, j);
        if (!c || d + c >= dist[j]) continue;
        dist[j] = d + c;
        prev[j] = i;
        ring[(d + c) % 64].push(j);
        left++;
      }
    }
    bucket.length = 0;
  }
  return [from];
}
const stepCost = (i: number, j: number) => (i % W === j % W || ((i / W) | 0) === ((j / W) | 0) ? 5 : 7);

/** `p` if a walk can cross it, else where a Character at `p` (sitting at a Desk or on the Couch) gets onto the floor. */
function onto(f: Floor, p: Pt): number {
  const from = cell(p);
  if (f.reach[from]) return from;
  // Out the way that crosses the least.
  const out = search(from, (i) => !!f.reach[i], (i, j) => stepCost(i, j) + Math.min(28, f.solid[j] >> 2));
  return out[out.length - 1];
}

/** Whether every point on the straight line between two cells is walkable, with at most `hidden` of them behind furniture. */
function clear(f: Floor, a: number, b: number, hidden: number) {
  const p = point(a), q = point(b), n = Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y));
  for (let k = 1; k < n; k++) {
    const i = cell({ x: p.x + ((q.x - p.x) * k) / n, y: p.y + ((q.y - p.y) * k) / n });
    if (!f.reach[i] || (!f.main[i] && --hidden < 0)) return false;
  }
  return true;
}

/**
 * The walk from `from` to `to` as waypoints, both included. Either end may be a seat inside something solid: the walk
 * steps off it, or onto it, in a straight line. For an end that must be on the floor, pass it through `nearest` first.
 */
export function findPath(f: Floor, from: Pt, to: Pt): Pt[] {
  const a = onto(f, from), b = onto(f, to);
  const cells = search(a, (i) => i === b, (i, j) => {
    // No cutting a corner: a diagonal step needs both cells beside it free.
    const side = (i % W) + ((j / W) | 0) * W, other = (j % W) + ((i / W) | 0) * W;
    // Going behind furniture costs more, so a walk goes round where it can.
    return f.reach[j] && f.reach[side] && f.reach[other] ? stepCost(i, j) * (f.main[j] ? 1 : 3) : 0;
  });
  // String-pulling: keep only the corners that can't be seen past. A shortcut goes behind no more than the path did.
  const corners = [cells[0]];
  for (let k = 2, hidden = 0, from = 0; k < cells.length; k++) {
    for (; from < k; from++) if (!f.main[cells[from + 1]]) hidden++;
    if (!clear(f, corners[corners.length - 1], cells[k], hidden)) corners.push(cells[k - 1]), (hidden = f.main[cells[k]] ? 0 : 1);
  }
  corners.push(cells[cells.length - 1]);
  const out = [from, ...corners.map(point), to];
  return out.filter((q, i) => !i || q.x !== out[i - 1].x || q.y !== out[i - 1].y);
}
