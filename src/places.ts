// Places: where a Member sent their Character. Pure: the type and its bounds, the Room's solid map, and where each
// Member's Character is right now, so every client draws the same thing.
import { furniture, gifts, spriteSize, xmasTree } from "./assets";
import {
  arcadeSpot, ARCADE, bodyAt, COUCH_BLOCK, couchSpot, deskLayout, footballSpot, GAMES_TABLE, GIFTS, RADIO, REFILL_MACHINE, ROOM_H, ROOM_W,
  standSpot, TALL_PLANT_LEFT, TALL_PLANT_RIGHT, WATER_STATION, XMAS_TREE, type Box,
} from "./desk-layout";
import { spotFrom } from "./garden/fishing-client";
import { farmFloor } from "./farm/layout";
import { CAMPFIRE_FACES, CAMPFIRE_SPOTS, FISHING_FACES, FISHING_SPOTS, gardenFloor } from "./garden/layout";
import type { SceneId } from "./layout-registry";
import { floor, nearest, type Floor } from "./paths";
import type { RoomTheme } from "./room-client";
import { atArcade } from "./timers";
import type { MemberView, RoomView } from "./view-model";

type Pt = { x: number; y: number };

/** Stored at `rooms/$room/places/$uid`: a Character's top-left in a scene, and when it was sent there (server time). */
export interface Place {
  scene: SceneId;
  x: number;
  y: number;
  at: number;
}
/** The rules hold a Place to these, in whole px. */
export const PLACE_MAX = { x: ROOM_W - 16, y: ROOM_H - 16 };
/** A Member unused for this long is Away. */
export const AWAY_AFTER = 5 * 60_000;

/** Where a Member's Character is and how: at its Desk, on a Break spot, or at its Place. */
export interface Where {
  scene: SceneId;
  at: Pt;
  pose: "desk" | "couch" | "stand" | "play" | "fish" | "cook";
  face: "left" | "right" | "front";
  /** Standing at its own Place rather than one of the usual spots. */
  placed: boolean;
}

/** The lower half of a floor prop's drawing, by its feet: what a Character walks around. */
const footing = (markup: string, feet: Pt): Box => {
  const { w, h } = spriteSize(markup);
  return { x0: Math.ceil(feet.x - w / 2) + 1, y0: feet.y - Math.ceil(h / 2), x1: Math.floor(feet.x + w / 2) - 1, y1: feet.y };
};

/**
 * The Room's solid map for `count` Desks: the Desks and their seats, the floor props of `theme`, and the Couch, which can
 * be passed behind. The Collection's tome is left out, so it moves no walk: a Character passes in front of it or behind.
 */
export function roomFloor(count: number, theme: RoomTheme): Floor {
  const desks = deskLayout(count);
  const corners =
    theme === "christmas"
      ? [footing(xmasTree, XMAS_TREE), footing(gifts, GIFTS)]
      : [footing(furniture.tallPlant, TALL_PLANT_LEFT), footing(furniture.tallPlant, TALL_PLANT_RIGHT)];
  const boxes = [
    ...desks.map((d) => bodyAt(d.atDesk)),
    footing(furniture.refillMachine, REFILL_MACHINE),
    footing(furniture.waterStation, WATER_STATION),
    footing(furniture.arcade, ARCADE),
    footing(furniture.radio, RADIO),
    ...corners,
  ];
  // The Games table stands in the only way past four Desks, so like the Couch it can be passed behind.
  return floor(desks, boxes, [{ ...COUCH_BLOCK }, footing(furniture.gamesTable, GAMES_TABLE)]);
}

/** The solid map of any scene; `count` Desks and `theme` are the Room's. */
export const sceneFloor = (scene: SceneId, count: number, theme: RoomTheme) => (scene === "garden" ? gardenFloor() : scene === "farm" ? farmFloor() : roomFloor(count, theme));

/** Two Characters this close hide each other. */
export const overlaps = (a: Pt, b: Pt) => Math.abs(a.x - b.x) < 14 && Math.abs(a.y - b.y) < 10;
/** The nearest walkable point to `p` clear of `held`, rather beside them than above or below. */
function freeSpot(f: Floor, p: Pt, held: Pt[]): Pt {
  const spot = nearest(f, p);
  return held.some((o) => overlaps(o, spot)) ? nearest(f, p, (q) => !held.some((o) => overlaps(o, q)), 2.5) : spot;
}

/** On a Break, or still at a table it ran out at. */
const onBreak = (m: MemberView) => m.timer.phase === "break" || m.heldAtTable;

/** Where `m` is when its Place doesn't count: at its Desk, or a spot for its Break Activity. */
function usual(m: MemberView, members: MemberView[], football: Pt, placed: Set<MemberView>): Where {
  const { atDesk, facing } = m.spot;
  const at = (at: Pt, pose: Where["pose"], face: Where["face"]): Where => ({ scene: "room", at, pose, face, placed: false });
  if (!onBreak(m) || m.activity === "desk") return at(atDesk, "desk", facing);
  // Anglers stand round the Pond and cooks round the Campfire, out in the Garden: at the spot they chose, or the next if
  // two chose one at once. One with no stored spot (their connection dropped) fills in after, so never moves one who has
  // a spot.
  if (m.activity === "fish" || m.activity === "cook") {
    const [spots, faces] = m.activity === "fish" ? [FISHING_SPOTS, FISHING_FACES] : [CAMPFIRE_SPOTS, CAMPFIRE_FACES];
    const stored = (o: MemberView) => (m.activity === "fish" ? o.fishing : o.cooking);
    const there = members.filter((o) => o.timer.phase === "break" && o.activity === m.activity && !placed.has(o));
    const taken: number[] = [];
    for (const o of [...there.filter((o) => stored(o)), ...there.filter((o) => !stored(o))]) {
      const i = spotFrom(stored(o)?.spot ?? 0, taken, spots.length);
      if (o === m) return { scene: "garden", at: spots[i], pose: m.activity, face: faces[i], placed: false };
      taken.push(i);
    }
  }
  // Radio listeners sit on the Couch with the couch sitters. An Activity this build doesn't know stands.
  const seat = (a: string) => (a === "couch" || a === "radio" ? "couch" : a === "football" || a === "desk" || atArcade(a as never) ? a : "stand");
  const same = members.filter((o) => onBreak(o) && !placed.has(o) && seat(o.activity) === seat(m.activity));
  const k = same.indexOf(m);
  if (m.activity === "football") {
    const { face, ...spot } = footballSpot(football, k);
    return at(spot, "play", face);
  }
  // Off playing a game: standing by the arcade cabinet, in one queue for both games.
  if (atArcade(m.activity)) {
    const gamers = members.filter((o) => onBreak(o) && atArcade(o.activity));
    return at(arcadeSpot(gamers.indexOf(m)), "stand", "left");
  }
  if (seat(m.activity) === "stand") return at(standSpot(k), "stand", "front");
  return at(couchSpot(k, same.length), "couch", "front");
}

/**
 * Where each of `members` is, in order. A Place (`m.place`, set only while newer than the timer) holds while its Member
 * is Online and not focusing; on a Break only the "stand" Activity uses it. Where two want one spot, the earlier Place
 * keeps it (then the lower uid) and the other stands beside.
 */
export function whereAll(members: MemberView[], football: Pt, theme: RoomTheme): Where[] {
  const counts = (m: MemberView) =>
    !!m.place && m.presence === "online" && (m.timer.phase === "none" || (m.timer.phase === "break" && m.activity === "stand"));
  const placed = new Set(members.filter(counts));
  const out = new Map<MemberView, Where>(members.filter((m) => !placed.has(m)).map((m) => [m, usual(m, members, football, placed)]));
  for (const scene of ["room", "garden", "farm"] as const) {
    const here = [...placed].filter((m) => m.place!.scene === scene);
    if (!here.length) continue;
    const f = sceneFloor(scene, members.length, theme);
    const held = [...out.values()].filter((w) => w.scene === scene && w.pose !== "play").map((w) => w.at);
    for (const m of here.sort((a, b) => a.place!.at - b.place!.at || (a.uid < b.uid ? -1 : 1))) {
      const at = freeSpot(f, m.place!, held);
      held.push(at);
      out.set(m, { scene, at, pose: "stand", face: "front", placed: true });
    }
  }
  return members.map((m) => out.get(m)!);
}

/** The nearest reachable spot clear of `held` for a Character with its feet at `tap` (Room px). */
export const spotAt = (f: Floor, tap: Pt, held: Pt[]): Pt => freeSpot(f, { x: tap.x - 8, y: tap.y - 15 }, held);

/**
 * Where a tap on the floor of `shown` (the scene on screen) would send my Character (see `spotAt`). Null when I can't
 * walk: on a Focus, or appearing Away.
 */
export function landing(view: RoomView, tap: Pt, shown?: SceneId): (Pt & { scene: SceneId }) | null {
  const me = view.members.find((m) => m.isMe);
  if (!me || me.timer.phase === "focus" || me.manualAway) return null;
  const scene = shown ?? me.where.scene;
  const held = view.members.filter((m) => !m.isMe && m.where.scene === scene && m.where.pose !== "play").map((m) => m.where.at);
  return { scene, ...spotAt(sceneFloor(scene, view.members.length, view.theme), tap, held) };
}
