// Desk Hop's picture: one 176x144 logical stage of DOM sprites. A world container is moved
// for the camera; rows are made as they scroll into view and their chairs, planes and floats
// are pooled elements moved with `transform` each frame.
import { h, svg } from "../dom";
import type { Character } from "../room-client";
import { characterSprite } from "../room-scene";
import { art, plateArt, tiles } from "./art";
import { CHAIN_COLORS, gateIndexOf, isGateRow, laneAt, objectsAt, planeWarn, platesOf, TILE, VISIBLE_ROWS, type Lane } from "./world";
import type { PlayState } from "./sim";

export interface ActorFrame {
  uid: string;
  name: string;
  character?: Character;
  row: number;
  cx: number;
  /** Hop arc height, in tiles. */
  lift: number;
  state: PlayState;
  me: boolean;
  /** Flickering: can't be knocked right now. */
  inv: boolean;
  shield: boolean;
  /** My Chain colour, when there is a Chain to be in. */
  color?: string;
}

/** A rope between two Chain members, in actor tiles. */
export interface RopeFrame {
  color: string;
  a: { row: number; cx: number };
  b: { row: number; cx: number };
  /** Stretched to the limit. */
  taut: boolean;
}

export interface Frame {
  seed: number;
  /** World time, seconds. */
  t: number;
  /** Row at the bottom edge of the screen. */
  cam: number;
  /** The Roomba's front edge, in rows. */
  roomba: number;
  actors: ActorFrame[];
  /** Pickups I already took, as "row,col". */
  collected: Set<string>;
  /** The run's Chains (uids), for the plates. */
  chains: string[][];
  /** Which Chain is mine, so I see my Gates open. -1 when none. */
  mine: number;
  /** How many Gates my Chain has opened. */
  gates: number;
  /** Plates someone stands on, as "row,col". */
  lit: Set<string>;
  ropes: RopeFrame[];
}

type ObjKind = "chair" | "plane" | "coaster" | "book";
const objArt: Record<ObjKind, string> = { chair: art.chair, plane: art.plane, coaster: art.coaster, book: art.book };
/** A sprite's top inside its row, so a short one sits in the middle. */
const objTop: Record<ObjKind, number> = { chair: 0, plane: 2, coaster: 0, book: 0 };

interface RowView {
  el: HTMLElement;
  lane: Lane;
  objs: { el: HTMLElement; kind: ObjKind }[];
  picks: { el: HTMLElement; key: string }[];
  /** A Gate row: the barrier, shown shut or open. */
  gate?: { el: HTMLElement; index: number };
  /** A plate row: each plate with its key. */
  plates: { el: HTMLElement; key: string; color: string; lit: boolean }[];
}
interface ActorView {
  el: HTMLElement;
  lift: HTMLElement;
  name: HTMLElement;
  seen: number;
}

export function createHopView() {
  const world = h("div", { class: "hop-world" });
  const actorsEl = h("div", { class: "hop-actors" });
  const roombaEl = h("div", { class: "hop-roomba" }, h("span", { class: "face" }));
  roombaEl.style.backgroundImage = tiles.roomba;
  roombaEl.querySelector(".face")!.append(svg(art.roombaFace));
  const stage = h("div", { class: "hop-stage" }, world, actorsEl);
  world.append(roombaEl);
  const rows = new Map<number, RowView>();
  const pool: Record<ObjKind, HTMLElement[]> = { chair: [], plane: [], coaster: [], book: [] };
  const rowPool: HTMLElement[] = [];
  const actors = new Map<string, ActorView>();
  let frameNo = 0;
  let seed = -1;
  let chainKey = "";
  let chains: string[][] = [];
  const ropeEls: HTMLElement[] = [];

  const acquire = (kind: ObjKind) => {
    const el = pool[kind].pop() ?? h("div", { class: "hop-obj" }, svg(objArt[kind]));
    el.hidden = false;
    return el;
  };
  const release = (r: RowView) => {
    for (const o of r.objs) {
      o.el.remove();
      o.el.classList.remove("flip");
      pool[o.kind].push(o.el);
    }
    r.el.replaceChildren();
    r.el.remove();
    rowPool.push(r.el);
  };

  function makeRow(row: number): RowView {
    const lane = laneAt(seed, row);
    const el = rowPool.pop() ?? h("div", { class: "hop-row" });
    el.className = `hop-row ${lane.kind}${row % 2 ? " odd" : ""}`;
    el.style.top = `${-(row + 1) * TILE}px`;
    el.style.backgroundImage = lane.kind === "carpet" ? tiles.carpet : lane.kind === "chairs" ? tiles.chairs : lane.kind === "planes" ? tiles.planes : tiles.spill;
    const rv: RowView = { el, lane, objs: [], picks: [], plates: [] };
    for (const b of lane.blocked) {
      const s = h("div", { class: "hop-static" }, svg(b.art === "plant" ? art.plant : art.box));
      s.style.left = `${b.col * TILE}px`;
      el.append(s);
    }
    for (const p of lane.pickups) {
      const s = h("div", { class: "hop-static hop-pick" }, svg(p.kind === "marshmallow" ? art.marshmallow : art.bubble));
      s.style.left = `${p.col * TILE}px`;
      el.append(s);
      rv.picks.push({ el: s, key: `${row},${p.col}` });
    }
    if (isGateRow(row)) {
      const g = h("div", { class: "hop-gate", "aria-hidden": "true" });
      g.style.backgroundImage = tiles.gate;
      el.append(g);
      rv.gate = { el: g, index: gateIndexOf(row) };
    }
    if (isGateRow(row + 1)) {
      platesOf(chains.map((c) => c.length)).forEach((cols, ci) => {
        const color = CHAIN_COLORS[ci % CHAIN_COLORS.length];
        for (const col of cols) {
          const s = h("div", { class: "hop-plate" }, svg(plateArt(color, false)));
          s.style.left = `${col * TILE}px`;
          el.append(s);
          rv.plates.push({ el: s, key: `${row},${col}`, color, lit: false });
        }
      });
    }
    const kinds: ObjKind[] = lane.kind === "chairs" ? Array(lane.count).fill("chair") : lane.kind === "planes" ? ["plane"] : lane.kind === "spill" ? lane.widths.map((w): ObjKind => (w === 2 ? "book" : "coaster")) : [];
    for (const kind of kinds) {
      const o = acquire(kind);
      if (lane.dir < 0 && kind === "plane") o.classList.add("flip");
      el.append(o);
      rv.objs.push({ el: o, kind });
    }
    world.insertBefore(el, roombaEl);
    return rv;
  }

  function actorView(a: ActorFrame): ActorView {
    let v = actors.get(a.uid);
    if (v) return v;
    const lift = h("div", { class: "hop-lift" }, h("div", { class: "hop-tilt" }, characterSprite(a.character)));
    const name = h("span", { class: "hop-name" }, a.name);
    const el = h("div", { class: "hop-actor" }, h("span", { class: "hop-shadow" }), lift, h("span", { class: "hop-bubble" }, svg(art.bubble)), h("span", { class: "hop-stars" }, svg(art.star)), name);
    actorsEl.append(el);
    v = { el, lift, name, seen: 0 };
    actors.set(a.uid, v);
    return v;
  }

  function render(f: Frame) {
    frameNo++;
    const key = JSON.stringify(f.chains);
    if (f.seed !== seed || key !== chainKey) {
      for (const r of rows.values()) release(r);
      rows.clear();
      seed = f.seed;
      chainKey = key;
      chains = f.chains;
    }
    const lo = Math.floor(f.cam) - 1;
    const hi = Math.ceil(f.cam + VISIBLE_ROWS) + 1;
    for (const [row, r] of rows)
      if (row < lo || row > hi) {
        release(r);
        rows.delete(row);
      }
    for (let row = lo; row <= hi; row++) if (!rows.has(row)) rows.set(row, makeRow(row));
    world.style.transform = `translateY(${Math.round((f.cam + VISIBLE_ROWS) * TILE)}px)`;
    actorsEl.style.transform = world.style.transform;
    for (const r of rows.values()) {
      const lane = r.lane;
      if (lane.kind === "planes") r.el.classList.toggle("warn", planeWarn(lane, f.t));
      const objs = objectsAt(lane, f.t);
      r.objs.forEach((o, i) => {
        const ob = lane.kind === "planes" ? objs[0] : objs[i];
        o.el.hidden = !ob;
        if (ob) o.el.style.transform = `translate(${Math.round(ob.x * TILE)}px, ${objTop[o.kind]}px)`;
      });
      for (const p of r.picks) p.el.hidden = f.collected.has(p.key);
      if (r.gate) r.gate.el.classList.toggle("open", r.gate.index < f.gates);
      for (const p of r.plates) {
        const lit = f.lit.has(p.key);
        if (lit !== p.lit) {
          p.lit = lit;
          p.el.classList.toggle("lit", lit);
          p.el.replaceChildren(svg(plateArt(p.color, lit)));
        }
      }
    }
    while (ropeEls.length < f.ropes.length) {
      const e = h("div", { class: "hop-rope" });
      actorsEl.append(e);
      ropeEls.push(e);
    }
    ropeEls.forEach((e, i) => {
      const r = f.ropes[i];
      e.hidden = !r;
      if (!r) return;
      const ax = r.a.cx * TILE;
      const ay = -(r.a.row + 1) * TILE + 9;
      const bx = r.b.cx * TILE;
      const by = -(r.b.row + 1) * TILE + 9;
      e.style.width = `${Math.round(Math.hypot(bx - ax, by - ay))}px`;
      e.style.transform = `translate(${Math.round(ax)}px, ${Math.round(ay)}px) rotate(${Math.atan2(by - ay, bx - ax)}rad)`;
      e.style.background = r.color;
      e.classList.toggle("taut", r.taut);
    });
    roombaEl.style.top = `${-Math.round(f.roomba * TILE)}px`;
    for (const a of f.actors) {
      const v = actorView(a);
      v.seen = frameNo;
      v.el.hidden = a.state === "out";
      v.el.style.transform = `translate(${Math.round((a.cx - 0.5) * TILE)}px, ${-Math.round((a.row + 1) * TILE)}px)`;
      v.el.style.zIndex = String(1000 - Math.round(a.row * 10));
      v.lift.style.transform = a.lift ? `translateY(${-Math.round(a.lift * TILE)}px)` : "";
      v.el.className = `hop-actor${a.me ? " me" : " mate"}${a.state === "down" ? " down" : ""}${a.inv ? " inv" : ""}${a.shield ? " shield" : ""}`;
      v.el.style.setProperty("--chain", a.color ?? "transparent");
      v.name.hidden = a.me;
      v.name.textContent = a.name;
    }
    for (const [uid, v] of actors)
      if (v.seen !== frameNo) {
        v.el.remove();
        actors.delete(uid);
      }
  }

  return {
    el: stage,
    render,
    /** A short jolt, for a knock. */
    shake() {
      stage.classList.remove("hop-shake");
      void stage.offsetWidth;
      stage.classList.add("hop-shake");
    },
    destroy() {
      rows.clear();
      stage.remove();
    },
  };
}
