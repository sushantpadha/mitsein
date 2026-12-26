// One player's Desk Hop rules: hopping, the Leap, riding floats, getting knocked,
// going down and the Roomba. Pure: the caller feeds in world time `t` (seconds).
import { COLS, EASY_HITBOX, HITBOX, ROOMBA_KILL, gateIndexOf, hitAt, isGateRow, isBlocked, itemUnder, laneAt, objectsAt, pickupAt, roombaFront, scoreOf, type PickupKind } from "./world";

export const HOP_S = 0.12;
export const LEAP_S = 0.24;
export const LEAP_COOLDOWN_S = 4;
export const DOWN_S = 5;
export const REVIVE_INVULN_S = 1;
export const BUBBLE_INVULN_S = 1;
/** After a Leap lands you can't be knocked by chairs or planes for a moment. */
export const LANDING_GRACE_S = 0.3;
/** A teammate this close on the same row revives a downed player. */
export const REVIVE_REACH = 0.9;

export type Dir = "up" | "down" | "left" | "right";
export type Cause = "chair" | "plane" | "water" | "edge" | "roomba" | "time" | "left";
export type PlayState = "play" | "down" | "out";

export interface Hop {
  fromRow: number;
  fromCx: number;
  toRow: number;
  toCx: number;
  t0: number;
  dur: number;
  leap: boolean;
}

export interface Sim {
  seed: number;
  /** World time I joined: the Roomba's clock starts here. */
  t0: number;
  row: number;
  /** Centre column in tiles: col + 0.5 on carpet, any value on a float. */
  cx: number;
  furthest: number;
  marsh: number;
  bubble: boolean;
  state: PlayState;
  hop: Hop | null;
  buffered: { dir: Dir; leap: boolean } | null;
  ride: { id: number; off: number } | null;
  invulnUntil: number;
  leapReadyAt: number;
  downAt: number;
  collected: Set<string>;
  /** How many Gates my Chain has opened. Gate `i` is shut to me while `i >= gates`. */
  gates: number;
  /** The furthest row the rope lets me hop to (set by the caller from my Chain mates). */
  ropeMax: number;
  cause?: Cause;
  /** Half my hitbox's width. Only I check my knocks, so it can differ from other screens'. */
  hitbox: number;
}

export type SimEvent =
  | { type: "hop"; leap: boolean }
  | { type: "land" }
  | { type: "pickup"; kind: PickupKind }
  | { type: "bubble" }
  | { type: "knock"; cause: Cause }
  | { type: "down" }
  | { type: "revive" }
  | { type: "out"; cause: Cause };

export function newSim(seed: number, t: number, col = 5, easy = false): Sim {
  return { seed, t0: t, row: 0, cx: col + 0.5, furthest: 0, marsh: 0, bubble: false, state: "play", hop: null, buffered: null, ride: null, invulnUntil: 0, leapReadyAt: 0, downAt: 0, collected: new Set(), gates: 0, ropeMax: Infinity, hitbox: easy ? EASY_HITBOX : HITBOX };
}

export const scoreNow = (s: Sim) => scoreOf(s.furthest, s.marsh, s.gates);
/** 1 when the Leap is ready, else how far the cooldown has got. */
export const leapMeter = (s: Sim, t: number) => (t >= s.leapReadyAt ? 1 : 1 - (s.leapReadyAt - t) / LEAP_COOLDOWN_S);
const nearestCol = (cx: number) => Math.min(COLS - 1, Math.max(0, Math.round(cx - 0.5)));

/** Where a hop in `dir` would land, or null when it can't happen (a plant in the way, off the edge, behind the camera). */
export function hopTarget(s: Sim, dir: Dir, leap: boolean): { row: number; cx: number } | null {
  let row = s.row;
  let cx = s.cx;
  if (leap) row += 2;
  else if (dir === "up") row += 1;
  else if (dir === "down") row -= 1;
  else cx += dir === "left" ? -1 : 1;
  if (row < Math.max(0, s.furthest - 2)) return null;
  const lane = laneAt(s.seed, row);
  if (lane.kind === "spill") {
    if (cx < 0 || cx > COLS) return null;
    return { row, cx };
  }
  const col = nearestCol(cx);
  if (isBlocked(s.seed, row, col)) return null;
  return { row, cx: col + 0.5 };
}

/** Why a hop up the room can't happen: a shut Gate in the way, or the rope at its limit. Null when neither. */
export function hopBlocker(s: Sim, dir: Dir, leap: boolean): "gate" | "rope" | null {
  const to = leap ? s.row + 2 : dir === "up" ? s.row + 1 : null;
  if (to === null) return null;
  for (let r = s.row + 1; r <= to; r++) if (isGateRow(r) && gateIndexOf(r) >= s.gates) return "gate";
  return to > s.ropeMax ? "rope" : null;
}

function begin(s: Sim, t: number, dir: Dir, leap: boolean): SimEvent[] {
  if (hopBlocker(s, dir, leap)) return [];
  const to = hopTarget(s, dir, leap);
  if (!to) return [];
  s.hop = { fromRow: s.row, fromCx: s.cx, toRow: to.row, toCx: to.cx, t0: t, dur: leap ? LEAP_S : HOP_S, leap };
  s.ride = null;
  if (leap) s.leapReadyAt = t + LEAP_COOLDOWN_S;
  return [{ type: "hop", leap }];
}

/** A direction input. While hopping it is kept (one deep) for the landing. Returns false if nothing will happen. */
export function tryMove(s: Sim, t: number, dir: Dir): SimEvent[] | false {
  if (s.state !== "play") return false;
  if (s.hop) {
    s.buffered = { dir, leap: false };
    return [];
  }
  const ev = begin(s, t, dir, false);
  return ev.length ? ev : false;
}

export function tryLeap(s: Sim, t: number): SimEvent[] | false {
  if (s.state !== "play" || t < s.leapReadyAt) return false;
  if (s.hop) {
    s.buffered = { dir: "up", leap: true };
    return [];
  }
  const ev = begin(s, t, "up", true);
  return ev.length ? ev : false;
}

/** Puts me on the float nearest to me, for a bubble or a revive over the spill. */
function attachNearest(s: Sim, t: number) {
  const lane = laneAt(s.seed, s.row);
  if (lane.kind !== "spill") return;
  let best: { id: number; x: number; w: number } | null = null;
  let bestD = Infinity;
  for (const o of objectsAt(lane, t)) {
    if (o.x + o.w < 0.2 || o.x > COLS - 0.2) continue;
    const d = Math.abs(o.x + o.w / 2 - s.cx);
    if (d < bestD) (best = o), (bestD = d);
  }
  if (!best) return;
  const cx = Math.min(best.x + best.w, Math.max(best.x, s.cx));
  s.ride = { id: best.id, off: cx - best.x };
  s.cx = cx;
}

function knock(s: Sim, t: number, cause: Cause, hasMate: boolean, ev: SimEvent[]) {
  if (cause !== "roomba" && s.bubble) {
    s.bubble = false;
    s.invulnUntil = t + BUBBLE_INVULN_S;
    s.ride = null;
    attachNearest(s, t);
    ev.push({ type: "bubble" });
    return;
  }
  ev.push({ type: "knock", cause });
  s.ride = null;
  s.hop = null;
  s.buffered = null;
  s.cx = Math.min(COLS - 0.5, Math.max(0.5, s.cx));
  if (hasMate && cause !== "roomba") {
    s.state = "down";
    s.downAt = t;
    ev.push({ type: "down" });
  } else {
    s.state = "out";
    s.cause = cause;
    ev.push({ type: "out", cause });
  }
}

export function leaveRun(s: Sim): SimEvent[] {
  if (s.state === "out") return [];
  s.state = "out";
  s.hop = null;
  s.cause = "left";
  return [{ type: "out", cause: "left" }];
}

export function revive(s: Sim, t: number): SimEvent[] {
  if (s.state !== "down") return [];
  s.state = "play";
  s.invulnUntil = t + REVIVE_INVULN_S;
  attachNearest(s, t);
  return [{ type: "revive" }];
}

function land(s: Sim, t: number, hasMate: boolean, ev: SimEvent[]) {
  const hop = s.hop!;
  s.hop = null;
  s.row = hop.toRow;
  s.cx = hop.toCx;
  s.furthest = Math.max(s.furthest, s.row);
  ev.push({ type: "land" });
  if (hop.leap) s.invulnUntil = Math.max(s.invulnUntil, t + LANDING_GRACE_S);
  const lane = laneAt(s.seed, s.row);
  if (lane.kind === "carpet") {
    const col = Math.floor(s.cx);
    const key = `${s.row},${col}`;
    const kind = pickupAt(s.seed, s.row, col);
    if (kind && !s.collected.has(key) && !(kind === "bubble" && s.bubble)) {
      s.collected.add(key);
      if (kind === "marshmallow") s.marsh++;
      else s.bubble = true;
      ev.push({ type: "pickup", kind });
    }
  } else if (lane.kind === "spill") {
    const it = itemUnder(lane, t, s.cx);
    if (it) s.ride = { id: it.id, off: s.cx - it.x };
    else knock(s, t, "water", hasMate, ev);
  }
}

/**
 * Moves me forward in time to `t`. `hasMate` says another player is still playing: a knock then puts me down
 * to be revived instead of out. Returns what happened, for sounds and for the sync.
 */
export function step(s: Sim, t: number, hasMate: boolean): SimEvent[] {
  const ev: SimEvent[] = [];
  if (s.state === "out") return ev;
  // Landings, and a buffered hop starting from where the last one ended. A hidden tab can owe several.
  for (let guard = 0; guard < 8 && s.hop && t >= s.hop.t0 + s.hop.dur && s.state === "play"; guard++) {
    const end = s.hop.t0 + s.hop.dur;
    land(s, end, hasMate, ev);
    const b = s.buffered;
    s.buffered = null;
    if (b && s.state === "play") ev.push(...(b.leap ? (end >= s.leapReadyAt ? begin(s, end, "up", true) : []) : begin(s, end, b.dir, false)));
  }
  // The Roomba gets anyone, hopping or not.
  const rowEff = s.hop ? Math.max(s.hop.fromRow, s.hop.toRow) : s.row;
  if (roombaFront(t - s.t0) >= rowEff + ROOMBA_KILL) {
    s.state = "out";
    s.hop = null;
    s.ride = null;
    s.cause = "roomba";
    ev.push({ type: "knock", cause: "roomba" }, { type: "out", cause: "roomba" });
    return ev;
  }
  if (s.state === "down") {
    if (t - s.downAt >= DOWN_S || !hasMate) {
      s.state = "out";
      s.cause = "time";
      ev.push({ type: "out", cause: "time" });
    }
    return ev;
  }
  if (s.hop) return ev; // in the air
  const lane = laneAt(s.seed, s.row);
  if (lane.kind === "spill") {
    // Still safe after a revive or a popped bubble: keep looking for a float to catch instead of sinking at once.
    if (!s.ride && t < s.invulnUntil) attachNearest(s, t);
    const obj = s.ride ? objectsAt(lane, t).find((o) => o.id === s.ride!.id) : undefined;
    if (!s.ride || !obj) {
      if (t >= s.invulnUntil) knock(s, t, "water", hasMate, ev);
    }
    else {
      s.cx = obj.x + s.ride.off;
      if (s.cx < -0.15 || s.cx > COLS + 0.15) knock(s, t, "edge", hasMate, ev);
    }
  } else if (t >= s.invulnUntil) {
    const hit = hitAt(lane, t, s.cx, s.hitbox);
    if (hit) knock(s, t, hit, hasMate, ev);
  }
  return ev;
}

/** Where to draw me at `t`: tiles, with `lift` in tiles for the hop's arc. */
export function posOf(s: Sim, t: number): { row: number; cx: number; lift: number } {
  const h = s.hop;
  if (!h) return { row: s.row, cx: s.cx, lift: 0 };
  const u = Math.min(1, Math.max(0, (t - h.t0) / h.dur));
  return { row: h.fromRow + (h.toRow - h.fromRow) * u, cx: h.fromCx + (h.toCx - h.fromCx) * u, lift: Math.sin(Math.PI * u) * (h.leap ? 1.1 : 0.4) };
}
