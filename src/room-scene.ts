// Draws the Room from the view model: the Lofi-night backdrop, fixed
// furniture, Desks with their props, chairs, Characters, Mugs, Water Bottles,
// the Football and name tags, as absolutely positioned DOM in a 176x144
// logical area scaled by a whole number. Elements are kept per Member and
// updated in place, so animations survive the once-a-second refresh.
// Stacking: what stands on the floor gets z-index from its feet's y (floorZ).
import { cookSounds } from "./garden/chores";
import type { SoundId } from "./sound-policy";
import { deskParty } from "./birthday-view";
import { onCouch } from "./couch";
import { cuddleEls } from "./couch-art";
import { deskDish, foodColor, plate } from "./dish-view";
import { accessoryArt, actionArt, bases, blushSprite, deskProps, furniture, gifts, icons, motionArt, profileArt, profiles, sideAccessoryArt, spriteSize, gameBadges, xmasTree, type AccessoryPlace } from "./assets";
import { machinePlan, motions, nextMotion, startsNow, TOP_UP_MS, WALK_STEP, type MachinePlan, type Motion } from "./motion";
import { afterWalk, walkEnded } from "./walk-end";
import {
  besideSpot, type Box, COUCH, DESK_H, DESK_W, footballFloor, iso, kickTarget, propPlaces, REFILL_CUP, REFILL_MACHINE, REFILL_SPOT, ROOM_H, ROOM_W, roll, route, ARCADE,
  WALL, WATER_CUP, WATER_SPOT, WATER_STATION, characterZ, floorZ, footballZ, GAMES_TABLE, lowRoute, machineSpot, sweep, DESK_SIGN, RADIO, BOOK, GIFTS, TALL_PLANT_LEFT, TALL_PLANT_RIGHT, XMAS_TREE,
} from "./desk-layout";
import { signText } from "./working-on";
import { glowCopies } from "./glow-copy";
import { glowOn, glows, onGlow, vivid } from "./things-look";
import { h, svg } from "./dom";
import { atArcade } from "./timers";
import { tableMark } from "./table/mark";
import { radioFor, trackLabel } from "./radio";
import { lightPhase } from "./lighting";
import { rooftop, rooftopVisits } from "./rooftop";
import { applyLighting, memberColor, memberStyle } from "./theme";
import { paintWeather, weatherSlot } from "./weather-view";
import { drinkInfo, drinkOf, type DrinkKind } from "./drinks";
import { across, chosen, fillLegs, floorOf, footfall, frames, gestureCut, gestureReturn, gestureWalk, pace, walkUpMs, type From, type Leg, type Surface } from "./physical-walk";
import { hearable } from "./farm/calls";
import { FARM_GATE, GARDEN_GATE } from "./farm/layout";
import { GARDEN_DOOR, ROOM_DOOR } from "./garden/layout";
import type { SceneId } from "./layout-registry";
import { roomFloor, type Where } from "./places";
import { allThings, canUse, type ThingId } from "./things";
import { crossings, sceneNames, wayOut } from "./ways";
import { incursion, RITUAL_TURNS } from "./incursion";
import { eclipseBackdrop, orrery, telescope } from "./eclipse-room";
import { court, gild, throne, visor } from "./iron-court";
import { BOTTLE_FULL, MUG_FULL, type Character, type RoomTheme, type Vessel } from "./room-client";
import type { EventView, MemberView, RoomView } from "./view-model";

export { ROOM_H, ROOM_W };

type Pt = { x: number; y: number };

export function characterSprite(c: Character | undefined, mask?: "iron" | "gold") {
  const el = h("span", { class: "sprite character", style: { color: c?.tint ?? "#f2c48d" } });
  const base = c?.base && Object.hasOwn(bases, c.base) ? c.base : "cat";
  // One body group: the Base, blush and Accessories share every motion (see style.css `.body`).
  const body = h("span", { class: "body" });
  el.append(body);
  body.append(svg(bases[base]));
  const layer = (cls: string, markup: string) => {
    const o = svg(markup);
    o.classList.add(cls);
    body.append(o);
  };
  // Hidden until a Kiss or Hug shows them (see style.css): the front blush and the giver's profile, under the Accessories.
  layer("blush", blushSprite(base, "#ff7a9c"));
  layer("profile", profiles[base]);
  layer("side-eye", profileArt.eyeClosed);
  layer("side-blush", profileArt.blush);
  const places = ["neck", "face", "head"] as AccessoryPlace[];
  const wear = (item: { svg: string; at: [number, number] } | undefined, cls?: string) => {
    if (!item) return;
    const o = svg(item.svg);
    if (cls) o.classList.add(cls);
    if (item.at[0] || item.at[1]) (o as SVGElement).style.translate = `${item.at[0]}px ${item.at[1]}px`;
    body.append(o);
  };
  if (mask) layer("visor", mask === "gold" ? gild(visor(base)) : visor(base));
  else for (const place of places) wear(c && accessoryArt(place, c[place], base));
  // The same Accessories side-on, shown only on the giver's profile (see style.css).
  if (mask) layer("side-acc", mask === "gold" ? gild(visor(base, true)) : visor(base, true));
  else for (const place of places) wear(c && sideAccessoryArt(place, c[place], base), "side-acc");
  // The giver's lips and paws reach over the receiver, so they go on top.
  layer("lips", profileArt.lips);
  layer("hug-paws", profileArt.hugPaws);
  return el;
}

export function mugSprite() {
  const el = h("span", { class: "mug-sprite" }, h("span", { class: "mug-fill" }));
  el.append(svg(icons.mug));
  return el;
}

export function setMug(el: HTMLElement, mug: MemberView["mug"]) {
  el.style.setProperty("--level", String(mug.level));
  el.style.setProperty("--drink", drinkInfo[mug.drink].color);
  el.classList.toggle("cooled", mug.cooled);
}

export function bottleSprite() {
  const el = h("span", { class: "bottle-sprite" }, h("span", { class: "bottle-fill" }));
  el.append(svg(icons.bottle));
  return el;
}

export function setBottle(el: HTMLElement, bottle: MemberView["bottle"]) {
  el.style.setProperty("--level", String(bottle.level));
}

export const presenceLabel = (m: MemberView, now: number) =>
  m.presence === "online" ? "Online" : m.presence === "away" ? "Away" : m.lastSeen ? `Offline, last here ${ago(now - m.lastSeen)}` : "Offline";

export function ago(ms: number) {
  const min = Math.round(ms / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  return hr < 48 ? `${hr}h ago` : `${Math.round(hr / 24)}d ago`;
}

/** At most how long a fill holds the receiver's drink at its old level on screen, should its walk never finish. */
const FILL_HOLD_MAX = 120_000;
/** How long I wait at the machine after choosing a Fill Mug's Drink for its event (queued offline, say) before walking home. */
const FILL_WAIT_MS = 15_000;
/** How long a Kiss or Hug walk-up takes, from its event's `at`. A client later than this skips it. */
export const WALKUP_MS = 8500;

export interface SceneHandlers {
  onSelect(uid: string): void;
  /** Tapped another Member's Character (`from`): the send menu opens on it, and no walk starts. Absent, it is `onSelect`. */
  onCharacter?(uid: string, from: HTMLElement): void;
  /** Tapped my own Mug or Water Bottle: take a sip. */
  onDrink(vessel: Vessel | "dish"): void;
  /** Starts the Incursion's music and effects, so many ms in; returns what stops them. */
  ritualAudio?(elapsed: number): () => void;
  /** Tapped a thing itself (a tap near one comes through the floor, see floor-tap.ts), or activated it from the keyboard. */
  onUse?(id: ThingId): void;
  /** A lantern in the Garden was pressed. */
  onLantern?(uid: string): void;
  /** Pressed a Decoration. */
  onDecor?(place: string): void;
  /** A kick of the Football while my Break Activity is Football (see `kick`): its roll, bounce points then resting spot (Room px, its feet). */
  onKick?(path: Pt[]): void;
  /** My Character's working motion took a sip from my Mug or Water Bottle, or a bite of my Dish. */
  onSip?(drink: Vessel | "dish"): void;
  /** Someone's Dish is set down on `to`'s Desk. */
  onServed?(by: string, to: string): void;
  /** Someone's drink starts to fill at the machine. */
  onPour?(by: string, drink: Vessel): void;
  /** A Kiss or Hug has just ended, not cut short; the giver has yet to walk back. */
  onGestureEnd?(by: string, kind: "kiss" | "hug"): void;
  /** The tome's show was cut short: its sound should stop too. */
  onPartyEnd?(): void;
  /** A visitor on the Rooftop (a pigeon, a plane) comes by: its clip, and returns how to stop it. */
  onAmbience?(name: string): (() => void) | undefined;
  /** Something in the scene on screen to be heard, as I see it happen. */
  onHear?(sound: SoundId, by: string, pitch?: number): void;
  /** My Character's foot comes down, mid walk. */
  onStep?(surface: Surface): void;
  /** Another scene came on screen. */
  onView?(scene: SceneId): void;
  /** My Character stopped at the coffee machine and needs the Drink choice; `cancel` sends it home. */
  onChoose?(cancel: () => void): void;
}

/** The Desk prop each working motion reaches for. */
const motionProp: Record<Motion, keyof typeof propPlaces> = {
  typing: "keyboard", still: "keyboard", notebook: "notebook", mug: "mug", bottle: "bottle", plant: "plant", dish: "dish",
};
/**
 * How far a seated Character reaches toward its Desk, from its top-left on the left-hand Desk (mirrored on the right):
 * paws stay inside this box, held drinks rise to its mouth, on the Desk side. Tunable.
 */
const REACH = { x0: 2, x1: 30, y0: 14, y1: 14, mouth: { x: 14, y: 7 } };
/** How far the typing paws pull in from the keyboard toward the body's centre, as a fraction. Tunable. */
const TYPING_IN = 0.15;
/** The two paws' box (see .paws in style.css), as a sprite-sized stand-in for `near`. */
const PAWS_BOX = '<svg width="5" height="4"></svg>';
/** Paws move in short bursts: every PAW_SLOT_MS each Character's paws either bob or rest, bobbing with chance PAW_BURST. Tunable. */
const PAW_SLOT_MS = 500;
const PAW_BURST = 0.25;

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** An Action or Reaction icon, drawn at its 16x16 size; CSS doubles it on the Send buttons and halves it in the Room. */
export function actionIcon(kind: string) {
  const el = h("span", { class: "icon", "aria-hidden": "true" });
  const markup = actionArt[kind]?.icon;
  if (markup) el.append(svg(markup));
  else el.textContent = "?";
  return el;
}

const place = (el: HTMLElement, x: number, y: number, z?: number) =>
  Object.assign(el.style, { left: `${x}px`, top: `${y}px` }, z === undefined ? {} : { zIndex: String(Math.round(z)) });
const sprite = (markup: string, cls = "prop") => {
  const s = h("span", { class: cls });
  s.append(svg(markup));
  return s;
};
/** A floor-standing sprite with its feet (bottom-centre) at x, y. */
const stand = (markup: string, x: number, y: number, cls?: string) => {
  const s = sprite(markup, cls), { w, h: hh } = spriteSize(markup);
  place(s, Math.round(x - w / 2), y - hh, floorZ(y));
  return s;
};
/** Puts a Desk sprite at its (u, v) place inside the Desk box. */
export const onDesk = (el: HTMLElement, markup: string, [u, v]: readonly [number, number]) => {
  const p = iso(u, v), { w, h: hh } = spriteSize(markup);
  place(el, Math.round(p.x - w / 2), Math.round(p.y - hh + 2), 10 + v);
  return el;
};

/** Tags an item for the dev Layout Editor's notes; a Desk prop also by its `propPlaces` key. */
/** Makes a scene sprite tappable and reachable by keyboard. */
const tappable = (el: HTMLElement, label: string, fn: () => void) => {
  el.classList.add("tappable");
  el.setAttribute("role", "button");
  el.tabIndex = 0;
  el.setAttribute("aria-label", label);
  el.onclick = fn;
  // In braces: an `on…` handler that returns false would cancel every other key, Tab included.
  el.onkeydown = (e) => {
    if (e.key === "Enter" || e.key === " ") (e.preventDefault(), fn());
  };
  return el;
};
/** A thing that can be used (see things.ts). */
const usable = (el: HTMLElement, id: ThingId, label: string, use: (() => void) | undefined) => {
  el.dataset.thing = id;
  return tappable(el, label, () => use?.());
};
const named = (el: HTMLElement, name: string, prop = false) => {
  el.dataset.name = name;
  if (prop) el.dataset.prop = name;
  return el;
};

const bg = (style: Record<string, string>) => h("div", { class: "bg", style });
/** A rug under the Couch; marked so the Layout Editor moves it with the Couch. */
const rug = (style: Record<string, string>) => {
  const el = bg(style);
  el.dataset.rug = "";
  return el;
};
const WIN = { x: 52, y: 4, w: 72, h: 28 };
const OFFICE_WIN = { x: 38, y: 7, w: 12, h: 22 };
/** The ledge along the foot of a window, over its frame. */
const sillOf = (w: typeof WIN) => ({ x: w.x, y: w.y + w.h - 2, w: w.w, h: 4 });
/** Theme A, Lofi night: planks, wall, a night window with moon and skyline, string lights, rug. */
function backdrop() {
  const buildings: [number, number, number][] = [[0, 9, 12], [8, 7, 18], [14, 10, 9], [23, 6, 21], [28, 9, 14], [36, 7, 11], [42, 8, 19], [49, 6, 8], [54, 9, 16], [62, 10, 12]]; // x, width, height
  return [
    bg({ inset: "0", background: "repeating-linear-gradient(90deg,#5b3d33 0 15px,#4f342c 15px 16px)" }),
    bg({ left: "0", top: "0", width: `${ROOM_W}px`, height: `${WALL}px`, background: "#3a2f4f", borderBottom: "2px solid #2a2238" }),
    bg({ left: `${WIN.x}px`, top: `${WIN.y}px`, width: `${WIN.w}px`, height: `${WIN.h}px`, background: "linear-gradient(#141a40,#3b3170 65%,#b0607a)" }),
    bg({ left: "104px", top: "6px", width: "6px", height: "6px", borderRadius: "50%", background: "#fff3c4", boxShadow: "0 0 6px #fff3c4" }),
    weatherSlot("sky", WIN, "lofi"),
    ...buildings.flatMap(([x, w, hh], i) => [
      bg({ left: `${WIN.x + x}px`, top: `${WIN.y + WIN.h - hh}px`, width: `${w}px`, height: `${hh}px`, background: i % 2 ? "#1b1733" : "#221d3d" }),
      bg({
        left: `${WIN.x + x + 1}px`, top: `${WIN.y + WIN.h - hh + 2}px`, width: `${w - 2}px`, height: `${hh - 3}px`,
        background: `repeating-conic-gradient(${i % 3 ? "#f5c66a" : "#ffe3a0"} 0 25%,transparent 0 100%) ${i % 2}px ${i % 3}px/2px 3px`,
        opacity: String(0.35 + (i % 3) * 0.15), maskImage: `linear-gradient(${90 + i * 37}deg,#000 30%,transparent 55%,#000 80%)`,
      }),
    ]),
    weatherSlot("air", WIN, "lofi"),
    bg({ left: `${WIN.x - 2}px`, top: `${WIN.y - 2}px`, width: `${WIN.w + 4}px`, height: `${WIN.h + 4}px`, border: "2px solid #c9a27a" }),
    bg({ left: `${WIN.x + WIN.w / 2 - 1}px`, top: `${WIN.y}px`, width: "2px", height: `${WIN.h}px`, background: "#c9a27a" }),
    weatherSlot("sill", sillOf(WIN), "lofi"),
    weatherSlot("label", WIN, "lofi"),
    bg({ left: "4px", top: "1px", width: "168px", height: "2px", background: "repeating-linear-gradient(90deg,#ffd34d 0 1px,transparent 1px 9px,#f58fa8 9px 10px,transparent 10px 18px)" }),
    // The rug centres on the Couch's feet, not its drawing.
    rug({ left: `${COUCH.x - 10}px`, top: `${COUCH.feet - 13}px`, width: `${COUCH.w + 20}px`, height: "26px", borderRadius: "50%", background: "#7a4b6b", boxShadow: "inset 0 0 0 2px #9b6589" }),
  ];
}
const glow = () =>
  bg({ inset: "0", background: "radial-gradient(circle at 50% 55%,rgba(255,190,120,.22),transparent 60%), radial-gradient(circle at 50% 0%,rgba(140,120,255,.18),transparent 45%)", mixBlendMode: "screen", zIndex: "999", pointerEvents: "none" });

/** Theme B, the Punder Meowfflin office: carpet tiles, beige wall, company sign, window with blinds, whiteboard, clock, break mat. */
function office() {
  return [
    bg({ inset: "0", background: "repeating-conic-gradient(#5f6c78 0 25%,#58646f 0 50%) 0 0/16px 16px" }),
    bg({ left: "0", top: "0", width: `${ROOM_W}px`, height: `${WALL}px`, background: "linear-gradient(#ddd5c1 70%,#cfc6b0 70%)", borderBottom: "2px solid #7d6c52" }),
    // The company sign, centred on the wall where Lofi night has its window.
    bg({ left: `${WIN.x}px`, top: "5px", width: `${WIN.w}px`, height: "15px", background: "#2f4a6b", boxShadow: "inset 0 0 0 1px #1f3550, 0 1px 0 #a99c80" }),
    h("div", { class: "bg office-sign", style: { left: `${WIN.x}px`, top: "6px", width: `${WIN.w}px` } }, h("b", {}, "PUNDER MEOWFFLIN"), h("span", {}, "paper co. · est. purr")),
    // Window with its blinds drawn halfway up, left of the sign.
    bg({ left: `${OFFICE_WIN.x}px`, top: `${OFFICE_WIN.y}px`, width: `${OFFICE_WIN.w}px`, height: `${OFFICE_WIN.h}px`, background: "linear-gradient(#9cc9ea,#d6ebf7)" }),
    weatherSlot("sky", OFFICE_WIN, "office"),
    weatherSlot("air", OFFICE_WIN, "office"),
    bg({ left: `${OFFICE_WIN.x}px`, top: `${OFFICE_WIN.y}px`, width: `${OFFICE_WIN.w}px`, height: "6px", background: "repeating-linear-gradient(#eee8da 0 2px,#c9c1ae 2px 3px)" }),
    bg({ left: `${OFFICE_WIN.x - 1}px`, top: `${OFFICE_WIN.y - 1}px`, width: `${OFFICE_WIN.w + 2}px`, height: `${OFFICE_WIN.h + 2}px`, border: "1px solid #8d96a0" }),
    weatherSlot("sill", sillOf(OFFICE_WIN), "office"),
    weatherSlot("label", OFFICE_WIN, "office"),
    // Wall clock under the sign.
    bg({ left: `${WIN.x + WIN.w / 2 - 4}px`, top: "23px", width: "8px", height: "8px", borderRadius: "50%", background: "#fbfaf5", boxShadow: "inset 0 0 0 1px #333", backgroundImage: "linear-gradient(#333,#333),linear-gradient(#333,#333)", backgroundSize: "1px 3px,3px 1px", backgroundPosition: "3.5px 1px,3.5px 3.5px", backgroundRepeat: "no-repeat" }),
    // Break-area mat under the Couch.
    rug({ left: `${COUCH.x - 8}px`, top: `${COUCH.feet - 12}px`, width: `${COUCH.w + 16}px`, height: "22px", background: "#6f7f5f", boxShadow: "inset 0 0 0 1px #8a9a78" }),
    // Flat fluorescent light from above.
    bg({ inset: "0", background: "radial-gradient(ellipse at 50% 0%,rgba(230,245,255,.18),transparent 65%)", mixBlendMode: "screen", zIndex: "999", pointerEvents: "none" }),
  ];
}
/** Theme C, Cold Christmas: snowy mountain window with garland and bow, baubles along the wall, red rug. */
function christmas() {
  const win = (style: Record<string, string>) => h("div", { class: "bg", style: { left: `${WIN.x}px`, top: `${WIN.y}px`, width: `${WIN.w}px`, height: `${WIN.h}px`, ...style } });
  return [
    bg({ inset: "0", background: "repeating-linear-gradient(90deg,#6e6470 0 15px,#625963 15px 16px)" }),
    bg({ left: "0", top: "0", width: `${ROOM_W}px`, height: `${WALL}px`, background: "repeating-linear-gradient(90deg,#4f6585 0 7px,#475b79 7px 8px)", borderBottom: "2px solid #2c3850" }),
    win({ background: "linear-gradient(#1b2a4e,#4d6a99 70%,#9cb6d8)" }),
    weatherSlot("sky", WIN, "christmas"),
    win({ background: "#7f93b8", clipPath: "polygon(0 70%,18% 30%,30% 52%,46% 14%,62% 48%,74% 26%,100% 66%,100% 100%,0 100%)" }),
    win({ background: "#f4f8ff", clipPath: "polygon(14% 38%,18% 30%,22% 38%,20% 36%,18% 40%,16% 36%,41% 24%,46% 14%,51% 24%,48% 22%,46% 27%,43% 22%,71% 32%,74% 26%,78% 32%,76% 31%,74% 34%,72% 31%)" }),
    win({ background: "#e9f0fb", clipPath: "polygon(0 82%,25% 74%,55% 80%,80% 72%,100% 78%,100% 100%,0 100%)" }),
    weatherSlot("air", WIN, "christmas"),
    bg({ left: `${WIN.x - 2}px`, top: `${WIN.y - 2}px`, width: `${WIN.w + 4}px`, height: `${WIN.h + 4}px`, border: "2px solid #e8e2d6" }),
    bg({ left: `${WIN.x + WIN.w / 2 - 1}px`, top: `${WIN.y}px`, width: "2px", height: `${WIN.h}px`, background: "#e8e2d6" }),
    weatherSlot("sill", sillOf(WIN), "christmas"),
    weatherSlot("label", WIN, "christmas"),
    bg({ left: `${WIN.x - 4}px`, top: `${WIN.y - 4}px`, width: `${WIN.w + 8}px`, height: `${WIN.h + 8}px`, border: "2px dotted #2f7a46", outline: "1px dotted #ffd34d", outlineOffset: "-1px" }),
    bg({ left: "85px", top: "0px", width: "6px", height: "4px", background: "radial-gradient(circle at 25% 50%,#e5484d 1.4px,transparent 1.6px),radial-gradient(circle at 75% 50%,#e5484d 1.4px,transparent 1.6px)" }),
    bg({ left: "0", top: "0", width: `${ROOM_W}px`, height: "3px", background: "repeating-linear-gradient(90deg,#2f7a46 0 4px,#3d9156 4px 8px)" }),
    bg({ left: "2px", top: "3px", width: "172px", height: "3px", background: "radial-gradient(circle,#e5484d 1px,transparent 1.2px) 0 0/12px 3px,radial-gradient(circle,#ffd34d 1px,transparent 1.2px) 6px 0/12px 3px" }),
    rug({ left: `${COUCH.x - 10}px`, top: `${COUCH.feet - 13}px`, width: `${COUCH.w + 20}px`, height: "26px", borderRadius: "50%", background: "#9b3a3a", boxShadow: "inset 0 0 0 2px #2f7a46, inset 0 0 0 3px #e8e2d6" }),
    bg({ inset: "0", background: "radial-gradient(circle at 50% 10%,rgba(160,200,255,.16),transparent 55%), radial-gradient(circle at 12% 85%,rgba(255,210,120,.18),transparent 35%)", mixBlendMode: "screen", zIndex: "999", pointerEvents: "none" }),
  ];
}
/** A plank hut round the Door, so that it doesn't stand in the Beach's sea. Moves with the Door in the Layout Editor. */
function hut() {
  const part = (x: number, y: number, w: number, hh: number, style: Record<string, string>) => {
    const el = bg({ left: `${ROOM_DOOR.x + x}px`, top: `${ROOM_DOOR.y + y}px`, width: `${w}px`, height: `${hh}px`, ...style });
    el.dataset.hut = "";
    return el;
  };
  return [
    part(-10, -25, 20, 26, { background: "repeating-linear-gradient(90deg,#c99a68 0 3px,#b4855a 3px 4px)" }),
    part(-12, -31, 24, 7, { background: "repeating-linear-gradient(90deg,#d9b45c 0 2px,#b8913f 2px 3px)", clipPath: "polygon(25% 0,75% 0,100% 100%,0 100%)" }),
  ];
}
/** Theme D, Beach: sand, sunset sky, sea with rolling waves, striped towel under the Couch. */
function beach() {
  return [
    bg({ inset: "0", background: "#efd59f" }),
    bg({ inset: "0", background: "repeating-conic-gradient(#e3c68b 0 25%,transparent 0 100%) 0 0/9px 7px, repeating-conic-gradient(#f6e2b6 0 25%,transparent 0 100%) 4px 3px/11px 9px", opacity: "0.6" }),
    bg({ left: "0", top: "0", width: `${ROOM_W}px`, height: "14px", background: "linear-gradient(#f7b58a,#ffd9a8)" }),
    bg({ left: "80px", top: "8px", width: "16px", height: "8px", borderRadius: "8px 8px 0 0", background: "#ffe08a" }),
    weatherSlot("sky", { x: 0, y: 0, w: ROOM_W, h: 14 }, "beach"),
    bg({ left: "0", top: "14px", width: `${ROOM_W}px`, height: "24px", background: "linear-gradient(#3b93bf,#5fbfd2 80%,#8fd8de)" }),
    weatherSlot("veil", { x: 0, y: 14, w: ROOM_W, h: 24 }, "beach"),
    bg({ left: "0", top: "17px", width: `${ROOM_W}px`, height: "1px", background: "repeating-linear-gradient(90deg,transparent 0 10px,#cdeff5 10px 14px,transparent 14px 23px)", opacity: "0.6" }),
    bg({ left: "0", top: "37px", width: `${ROOM_W}px`, height: "2px", background: "#f4fbfb" }),
    h("div", { class: "bg wave", style: { left: "0", top: "35px", width: `${ROOM_W}px`, height: "3px" } }),
    h("div", { class: "bg wave", style: { left: "0", top: "35px", width: `${ROOM_W}px`, height: "3px", animationDelay: "3.7s", backgroundPosition: "7px 0" } }),
    bg({ left: "0", top: "39px", width: `${ROOM_W}px`, height: "3px", background: "linear-gradient(#d7bb83,transparent)" }),
    weatherSlot("air", { x: 0, y: 0, w: ROOM_W, h: 38 }, "beach"),
    weatherSlot("sill", { x: 0, y: 38, w: ROOM_W, h: 5 }, "beach"),
    weatherSlot("label", { x: 0, y: 0, w: ROOM_W, h: 38 }, "beach"),
    ...hut(),
    rug({ left: `${COUCH.x - 10}px`, top: `${COUCH.feet - 13}px`, width: `${COUCH.w + 20}px`, height: "26px", borderRadius: "2px", background: "repeating-linear-gradient(90deg,#e5484d 0 6px,#fbf5ef 6px 12px)" }),
    bg({ inset: "0", background: "radial-gradient(circle at 50% 0%,rgba(255,200,140,.3),transparent 60%)", mixBlendMode: "screen", zIndex: "999", pointerEvents: "none" }),
  ];
}
const plants = () => [
  named(stand(furniture.tallPlant, TALL_PLANT_LEFT.x, TALL_PLANT_LEFT.y), "tall plant (left)"),
  named(stand(furniture.tallPlant, TALL_PLANT_RIGHT.x, TALL_PLANT_RIGHT.y, "prop mirror"), "tall plant (right)"),
];
/** Each theme's backdrop, its corner props included, so a theme change swaps them all. */
const backdrops: Record<RoomTheme, () => HTMLElement[]> = {
  court: () => [bg({ inset: "0" })],
  lofi: () => [...backdrop(), glow(), ...plants()],
  office: () => [...office(), ...plants()],
  christmas: () => [
    ...christmas(),
    named(stand(xmasTree, XMAS_TREE.x, XMAS_TREE.y), "christmas tree"),
    named(stand(gifts, GIFTS.x, GIFTS.y), "gifts"),
  ],
  rooftop: () => [rooftop(), ...plants()],
  beach: () => [...beach(), ...plants()],
  eclipse: () => [
    ...eclipseBackdrop(),
    named(stand(orrery, TALL_PLANT_LEFT.x, TALL_PLANT_LEFT.y), "orrery"),
    named(stand(telescope, TALL_PLANT_RIGHT.x, TALL_PLANT_RIGHT.y), "telescope"),
  ],
};

/** A small still picture of `theme`'s Room, for picking one in Settings. */
export function themePicture(theme: RoomTheme) {
  const els = backdrops[theme]();
  if (theme === "court") els[0].append(svg(court(false)));
  const art = h("span", { class: "theme-art" }, ...els, stand(theme === "court" ? throne : furniture.couch, COUCH.x + COUCH.w / 2, COUCH.feet));
  // Nothing in the picture may pass for the thing in the Room (the Layout Editor and the checks go by these).
  for (const el of art.querySelectorAll<HTMLElement>("[data-name], [data-prop], [data-rug], [data-hut]"))
    for (const k of ["name", "prop", "rug", "hut"]) delete el.dataset[k];
  return h("span", { class: "theme-pic", "aria-hidden": "true" }, art);
}

/** One stop at the Refill Machine or Water Station (see visit). */
interface Visit {
  uid: string;
  drink: Vessel;
  spot: Pt;
  /** The drink's level in the paw on arrival. */
  level: number;
  plan: MachinePlan;
  /** Runs `f` `ms` after arriving. */
  at: (ms: number, f: () => void) => void;
  hits: (b: Box) => number;
  /** The Drink's colour once poured; unset keeps the old one. */
  newColor?: string;
}

type Pose = "desk" | "couch" | "stand" | "play" | "fish" | "cook";
interface Parts {
  uid: string;
  desk: HTMLElement;
  /** The "Working on" sign above the Desk; not inside `desk`, which mirrors. */
  sign: HTMLElement;
  party: ReturnType<typeof deskParty>;
  deskTop: HTMLButtonElement;
  chair: HTMLElement;
  character: HTMLButtonElement;
  sprite: HTMLElement;
  tag: HTMLElement;
  /** The game icon over a Character off playing Tower or Desk Hop. */
  badge: HTMLElement;
  badgeKey: string;
  mug: HTMLButtonElement;
  bottle: HTMLElement;
  marshmallow: HTMLElement;
  deskKey: string;
  spriteKey: string;
  /** Where the Character is heading, as a key; undefined until first sight. */
  goal?: string;
  /** Where its Member is now. */
  where?: Where;
  /** What they last chose (see `chosen`). */
  chose?: string;
  /** At a Place, or on the way to or from one: the next walk finds its way round the furniture. */
  free?: boolean;
  /** Walking to someone for a Kiss, Hug or Fill: a new destination waits until the trip home. */
  giving?: boolean;
  pose: Pose;
  face: "left" | "right" | "front";
  /** Classes from presence, me and selection. */
  state: string;
  /** Classes from a Kiss or Hug in progress, or from standing side-on at a machine. */
  act: string;
  /** The drink in the Character's paw on a trip to the machine. */
  carry: HTMLElement;
  /** The colour of the drink in the paw on a trip: the old one until it is poured at the machine. */
  tripColor?: string;
  /** At the machine, waiting for the Drink choice: called with the refill's time and Drink once it is made. */
  choose?: (seed: number, drink: DrinkKind) => void;
  /** On the way to the Desk for this drink: until it is picked up, the Desk shows it as it was. */
  fetching?: Vessel;
  /** Cancels my own refill trip under way. */
  trip?: () => void;
  /** My Fill Mug ask for `to`, carrying their Mug at `level`; `held` once the Drink is chosen, until the Fill's walk takes over. `home` takes the Mug back. */
  ask?: { to: string; level: number; held?: boolean; timer?: number; home: () => void };
  /** Giving or getting a Kiss or Hug. */
  phys: boolean;
  /** Side-on at the Desk, writing in the notebook. */
  writing?: boolean;
  pos: Pt;
  /** A running walk interval or trip pause timeout. */
  walk?: number;
  walking: boolean;
  /** Frames walked without stopping, for the footsteps. */
  stride: number;
  fading: boolean;
  mugAt?: number;
  bottleAt?: number;
  seen: boolean;
  /** The working-motion overlay on the Desk: paws, and a prop frame (lifted drink, page, watering can). */
  paws: HTMLElement;
  held: HTMLElement;
  /** The working motion playing; undefined while busy (away from the Desk, walking, asleep). */
  motion?: Motion;
  motionTimer?: number;
  /** Time since Typing last ended. */
  awayMs: number;
  /** A motion to play next, if it can (a received "drink water"). */
  queued?: Motion;
  /** The scene it shows in; while crossing by the Door, not yet where its Member is. */
  scene: SceneId;
  /** Its place at its Desk; a walk from there stands up and a walk back sits down. */
  atDesk?: Pt;
  /** Sips last seen, to play a drink when someone else's level drops. */
  sips?: { mug: number; bottle: number };
  /** The Dish on the Desk, its bites last seen and its colour. */
  dish: ReturnType<typeof deskDish>;
  bites?: number;
  /** The Dish on the Desk as last seen, before a bite now being taken. */
  meal?: { kind: string; bites: number };
  /** An angler's rod and catch, or a cook's spoon, drawn by the Garden. */
  rod: HTMLElement;
}
const fishingWords = { idle: "fishing", wait: "fishing, waiting for a bite", bite: "fishing, a bite", catch: "holding up a catch" };

export function createScene(handlers: SceneHandlers) {
  const el = h("div", { class: `scene${vivid() ? " vivid" : ""}${glowOn() ? " glow" : ""}`, role: "group" });
  // The switch in Settings (also in the Pop out window) works at once.
  const copies = glowCopies(el);
  const showGlow = () => (el.classList.toggle("glow", glowOn()), copies.sync(glowOn()));
  const stopGlow = onGlow(showGlow);
  const parts = new Map<string, Parts>();
  let last: RoomView | undefined;
  /** Each Kiss, Hug or Fill under way: ends early if the view no longer allows it. */
  const gestures = new Set<(view: RoomView) => void>();
  /** Fills whose drink shows full: put down, or never walked (Away receiver, too late, someone busy). */
  const shownFull = new Set<string>();

  const use = (id: ThingId) => () => handlers.onUse?.(id);
  const ball = h("button", { class: "football", "data-name": "football", "data-thing": "football", "aria-label": "Football", onclick: use("football") });
  ball.append(svg(furniture.football));
  let ballKey = "";
  /** What those on the Couch do together, as drawn; redrawn when it or who is there changes. */
  let cuddled: HTMLElement[] = [];
  let cuddleKey = "";
  function drawCuddle() {
    const view = last;
    if (!view) return;
    const sitters = onCouch(view.members);
    // Not until everyone has sat down.
    const walking = sitters.find((m) => parts.get(m.uid)?.walk !== undefined);
    const kind = walking ? null : view.cuddle;
    const drawn = sitters.map((m) => ({ at: m.where.at, tint: m.character?.tint ?? "#f2c48d" }));
    for (const p of parts.values()) {
      const i = sitters.findIndex((m) => m.uid === p.uid);
      // Each leans toward the middle of the Couch.
      if (kind === "lean" && i >= 0) p.character.dataset.lean = i < sitters.length / 2 ? "r" : "l";
      else delete p.character.dataset.lean;
    }
    const key = JSON.stringify([kind, kind && drawn]);
    if (key !== cuddleKey) {
      cuddleKey = key;
      cuddled.forEach((e) => e.remove());
      cuddled = kind ? cuddleEls(kind, drawn) : [];
      el.append(...cuddled);
    }
    if (walking && view.cuddle) arrived(walking.uid, () => drawCuddle());
  }
  let ballAt: Pt = { x: 0, y: 0 };
  // The arcade cabinet: where Members off playing a game stand. Tapping it opens my game.
  const radio = named(usable(stand(furniture.radio, RADIO.x, RADIO.y), "radio", "Radio", use("radio")), "radio");
  // The Collection's tome: it floats over a rune circle with a few sparks; a new find lights it (see update).
  const tomeFx = (art: string, cls: string) => h("i", { class: cls, "aria-hidden": "true" }, svg(art));
  let ritual: ReturnType<typeof incursion> | undefined;
  const book = named(usable(h("span", { class: "tome" }), "book", "Collection", use("book")), "book");
  book.append(
    h("i", { class: "tome-glow", "aria-hidden": "true" }),
    tomeFx(furniture.tomeRunes, "tome-runes"),
    tomeFx(furniture.tomeRunesNew, "tome-runes tome-runes-new"),
    h("span", { class: "tome-book" }, svg(furniture.book)),
    ...[1, 2, 3, 4, 5, 6].map((n) => tomeFx(n % 2 ? furniture.tomeSpark : furniture.tomeSparkDot, `tome-spark s${n}`)),
  );
  place(book, BOOK.x - 11, BOOK.y - 24, floorZ(BOOK.y));
  const arcade = named(usable(stand(furniture.arcade, ARCADE.x, ARCADE.y), "arcade", "Arcade", use("arcade")), "arcade");
  const table = named(usable(stand(furniture.gamesTable, GAMES_TABLE.x, GAMES_TABLE.y), "table", "Games table", use("table")), "games table");
  // Day and night: one tint over the whole stage from my own clock, swapped only when the phase changes.
  const light = h("div", { class: "light", "data-in": "both", "aria-hidden": "true" });
  // The Door: on the Room's back wall, with who is outside over it, and in the Garden's house wall.
  const door = named(usable(stand(furniture.door, ROOM_DOOR.x, ROOM_DOOR.y), "door", "Door to the Garden", use("door")), "door");
  const doorOut = named(usable(stand(furniture.door, GARDEN_DOOR.x, GARDEN_DOOR.y), "garden-door", "Door to the Room", use("garden-door")), "garden door");
  // The Gate: in the Garden's back fence, with who is at the Farm over it, and in the Farm's front fence.
  const gateOut = named(usable(stand(furniture.gate, GARDEN_GATE.x, GARDEN_GATE.y), "farm-gate", "Gate to the Farm", use("farm-gate")), "garden gate");
  const gateBack = named(usable(stand(furniture.gate, FARM_GATE.x, FARM_GATE.y), "garden-gate", "Gate to the Garden", use("garden-gate")), "farm gate");
  for (const way of [door, doorOut, gateOut, gateBack]) way.style.zIndex = "1";
  doorOut.dataset.in = gateOut.dataset.in = "garden";
  gateBack.dataset.in = "farm";
  const sign = (scene?: SceneId) => h("div", { class: "door-sign", "data-in": scene, "aria-hidden": "true" });
  const doorSign = sign(), gateSign = sign("garden");
  const signKeys = new Map<HTMLElement, string>();
  /** Names `who` over a Door or Gate, and in its label after `label`: "Outside: Bob". */
  function post(sign: HTMLElement, way: HTMLElement, label: string, word: string, who: MemberView[], members: MemberView[], more = "") {
    const key = JSON.stringify([more, who.map((m) => [m.name, m.desk, m.isMe])]);
    if (signKeys.get(sign) === key) return;
    signKeys.set(sign, key);
    sign.replaceChildren(...who.map((m) => h("span", { style: memberStyle(members, m.uid) }, m.name)));
    const names = new Intl.ListFormat("en-GB").format(who.map((m) => (m.isMe ? "you" : m.name)));
    way.setAttribute("aria-label", `${label}${names ? `. ${word}: ${names}` : ""}${more}`);
  }
  el.dataset.view = "room";
  const couch = named(usable(sprite(furniture.couch), "couch", "Couch", use("couch")), "couch");
  place(couch, COUCH.x, COUCH.y, COUCH.feet);
  let theme: RoomTheme = "lofi";
  /** Ends the tome's show, if one is on. */
  let endParty = () => handlers.onPartyEnd?.();
  /** Who is in the Room now, with what the show draws them from: their element, where it stands, name and Character. */
  const partyCast = () =>
    [...parts.values()]
      .filter((p) => p.scene === "room")
      .map((p) => {
        const m = last?.members.find((q) => q.uid === p.uid);
        return { uid: p.uid, name: m?.name ?? "", character: m?.character, el: p.character, x: p.pos.x, y: p.pos.y };
      });
  /** Who the show running now was made for: someone leaving or joining the Room ends it. */
  let partyKey = "";
  let golden = false;
  let stopVisits: (() => void) | undefined;
  let bgEls = backdrops[theme]();
  el.append(
    ...bgEls,
    named(usable(stand(furniture.refillMachine, REFILL_MACHINE.x, REFILL_MACHINE.y), "refill", "Refill my Mug", use("refill")), "refill machine"),
    named(usable(stand(furniture.waterStation, WATER_STATION.x, WATER_STATION.y), "water", "Refill my Water Bottle", use("water")), "water station"),
    couch,
    ball,
    arcade,
    radio,
    table,
    book,
    door,
    doorSign,
    doorOut,
    gateOut,
    gateSign,
    gateBack,
    light,
  );
  // The Garden's drawing is its own chunk, fetched when first needed. Until it arrives (or if it can't), the lawn is plain.
  let garden: import("./garden/scene").Garden | undefined;
  let fetching = false;
  function loadGarden() {
    if (garden || fetching) return;
    fetching = true;
    import("./garden/scene").then(
      (m) => {
        garden = m.gardenScene({ use: (id) => handlers.onUse?.(id), chore, lantern: (uid) => handlers.onLantern?.(uid) });
        el.prepend(...garden.els);
        if (last) (garden.update(last), paintWeather(el, last));
      },
      (e) => (console.warn("The Garden didn't load:", e), setTimeout(() => (fetching = false), 10_000)),
    );
  }
  // And the Farm's, fetched once I am a scene away from it.
  let farm: import("./farm/scene").Farm | undefined;
  let farmAsked = false;
  function loadFarm() {
    if (farmAsked) return;
    farmAsked = true;
    import("./farm/scene").then(
      (m) => {
        farm = m.farmScene({ use: (id) => handlers.onUse?.(id), chore, hear: hearFarm });
        el.prepend(...farm.els);
        if (last) (farm.update(last), paintWeather(el, last));
      },
      (e) => (console.warn("The Farm didn't load:", e), setTimeout(() => (farmAsked = false), 10_000)),
    );
  }
  /** Fetches the drawing of `scene`, and of the Farm from the Garden, as it is next door. */
  const load = (scene: SceneId) => (scene !== "room" && loadGarden(), scene !== "room" && loadFarm());
  // The Decorations' drawing is a chunk too, fetched once the Room shows one.
  let decor: import("./decor-scene").DecorScene | undefined;
  let decorAsked = false;
  function loadDecor() {
    if (decorAsked) return;
    decorAsked = true;
    import("./decor-scene").then(
      (m) => {
        decor = m.decorScene((place) => handlers.onDecor?.(place));
        el.append(...decor.els);
        if (last) drawDecor(last);
      },
      (e) => (console.warn("The Decorations didn't load:", e), setTimeout(() => (decorAsked = false), 10_000)),
    );
  }
  // So is the Room's dressing for a festival, fetched the first weekend it is seen.
  let dressing: import("./festival-room").FestivalRoom | undefined;
  let dressingAsked = false;
  function dress(view: RoomView) {
    const on = view.festival;
    door.title = on ? `${on.name} is on in the Garden` : "";
    dressing?.update(view);
    if (!on || dressingAsked) return;
    dressingAsked = true;
    import("./festival-room").then(
      (m) => {
        dressing = m.festivalRoom();
        el.append(...dressing.els);
        if (last) dressing.update(last);
      },
      (e) => (console.warn("The festival didn't load:", e), setTimeout(() => (dressingAsked = false), 10_000)),
    );
  }
  function drawDecor(view: RoomView) {
    decor?.update(view);
    for (const m of view.members) {
      const p = parts.get(m.uid);
      if (!p) continue;
      const name = decor?.desk(p.deskTop, view.deskDecor[m.uid]);
      p.deskTop.setAttribute("aria-label", `${m.isMe ? "Your Desk" : `${m.name}'s Desk, select ${m.name}`}${name ? `, with: ${name}` : ""}`);
    }
  }
  /** Calls `then` once `uid`'s Character, if there is one, has stopped walking. */
  function arrived(uid: string | undefined, then: (p: Parts | undefined) => void) {
    // After this update has set them walking, and as the walk ends.
    afterWalk(uid ?? "", () => !!uid && parts.get(uid)?.walk !== undefined, () => then(uid ? parts.get(uid) : undefined));
  }
  /** When each Farm sound was last heard, by whom. */
  const heardAt: Record<string, number> = {};
  /**
   * A working motion at a Plot or an animal, `x` across `scene`: once `uid`'s Character has walked there, it turns to it and
   * stoops (unless `stoop` is off); then `then`, and `sound` (at `pitch`) for whoever is looking at that scene. At the Farm the same sound is not repeated at once.
   */
  function chore(uid: string | undefined, scene: SceneId, x: number, then: () => void, sound?: SoundId, pitch?: number, stoop = true) {
    arrived(uid, (p) => {
      // Only while that scene is on screen: a class left on a hidden Character would play when I next came out.
      if (p && p.scene === scene && shown() === scene) {
        const dx = x - (p.pos.x + 8);
        p.face = Math.abs(dx) < 4 ? "front" : dx < 0 ? "left" : "right";
        paint(p);
        if (stoop) replay(p.sprite, "stooping");
      }
      then();
      if (sound && shown() === scene && (scene !== "farm" || hearable(heardAt, uid ?? "", sound, Date.now()))) handlers.onHear?.(sound, uid ?? "", pitch);
    });
  }
  /** A Farm sound on its own, as the ball flies: heard by whoever has the Farm on screen, not repeated at once. */
  function hearFarm(uid: string, sound: SoundId, pitch?: number) {
    if (shown() === "farm" && hearable(heardAt, uid, sound, Date.now())) handlers.onHear?.(sound, uid, pitch);
  }
  /** My uid, and the scene `?edit` holds on screen instead of my Character's. */
  let mine = "";
  let held: SceneId | undefined;
  const shown = (): SceneId => held ?? parts.get(mine)?.scene ?? "room";
  /** Shows the scene my Character is in. A focus left behind goes to the Door or Gate I came by. */
  function follow() {
    const scene = shown();
    load(scene);
    const was = el.dataset.view as SceneId;
    if (was === scene) return;
    const focus = el.ownerDocument.activeElement as HTMLElement | null;
    el.dataset.view = scene;
    stopVisits?.();
    stopVisits = theme === "rooftop" && scene === "room" ? rooftopVisits(bgEls[0], handlers.onAmbience) : undefined;
    el.querySelector(".floor-mark")?.remove();
    handlers.onView?.(scene);
    if (focus && el.contains(focus) && !focus.getClientRects().length) el.querySelector<HTMLElement>(`[data-thing="${wayOut(scene, was).thing}"]`)!.focus({ preventScroll: true });
    if (last) el.setAttribute("aria-label", `${last.name} ${sceneNames[scene]}`);
  }
  function setScene(p: Parts, scene: SceneId) {
    p.scene = p.character.dataset.in = scene;
    follow();
  }
  const myGamer = () => {
    const me = last?.members.find((m) => m.isMe);
    return !!me && me.timer.phase === "break" && atArcade(me.activity);
  };

  const myKickable = () => {
    const me = last?.members.find((m) => m.isMe);
    return !!me && me.timer.phase === "break" && me.activity === "football";
  };
  function kick() {
    if (!myKickable()) return;
    const desksBottom = Math.max(...last!.members.map((m) => m.spot.desk.y + DESK_H));
    handlers.onKick?.(roll(last!.football, kickTarget(last!.football), footballFloor(desksBottom)));
  }

  function partsFor(m: MemberView): Parts {
    let p = parts.get(m.uid);
    if (p) return p;
    const deskTop = h("button", { class: "desk-top", "data-name": "desk", "data-thing": m.isMe ? "desk" : undefined, onclick: () => (m.isMe ? handlers.onUse?.("desk") : handlers.onSelect(m.uid)) }, sprite(furniture.desk, "desk-art"));
    for (const [name, markup] of Object.entries(deskProps)) deskTop.append(onDesk(named(sprite(markup), name, true), markup, propPlaces[name as keyof typeof deskProps]));
    const marshmallow = h("span", { class: "marshmallow", "aria-hidden": "true" });
    const mug = h("button", { class: "mug", onclick: () => (m.isMe ? handlers.onDrink("mug") : handlers.onSelect(m.uid)) }, mugSprite(), marshmallow, h("span", { class: "steam", "aria-hidden": "true" }, h("i"), h("i"), h("i")), h("span", { class: "drips", "aria-hidden": "true" }, h("i"), h("i")));
    const bottle = h("button", { class: "bottle", "aria-label": m.isMe ? "Drink water" : `${m.name}'s Water Bottle`, onclick: () => (m.isMe ? handlers.onDrink("bottle") : handlers.onSelect(m.uid)) }, bottleSprite());
    onDesk(named(mug, "mug", true), icons.mug, propPlaces.mug);
    onDesk(named(bottle, "bottle", true), icons.bottle, propPlaces.bottle);
    const paws = h("span", { class: "paws", "aria-hidden": "true" });
    // Each paw on its own, so the two can bob out of step.
    for (const side of ["far", "near"]) {
      const w = svg(motionArt.paw);
      w.classList.add("wrist", `wrist-${side}`);
      paws.append(w);
    }
    const held = h("span", { class: "held", "aria-hidden": "true" });
    const party = deskParty();
    const dish = deskDish(() => (m.isMe ? handlers.onDrink("dish") : handlers.onSelect(m.uid)));
    const desk = h("div", { class: "desk" }, deskTop, mug, bottle, ...party.els, dish.el);
    const chair = named(sprite(furniture.chair, "chair"), "chair");
    const tag = h("span", { class: "name-tag" });
    const sign = h("span", { class: "desk-sign", "data-name": "desk sign", hidden: true });
    const carry = h("span", { class: "carry", "aria-hidden": "true" });
    const badge = h("span", { class: "game-badge", "aria-hidden": "true" });
    const rod = h("span", { class: "rod", "aria-hidden": "true" });
    const character = h("button", { class: "character-btn", "data-name": `character ${m.name}`, onclick: () => (!m.isMe && handlers.onCharacter ? handlers.onCharacter(m.uid, character) : handlers.onSelect(m.uid)) }, tag, carry, badge, rod);
    // The sign shows only while the pointer is over this Member's Desk or Character; the chip always has the line.
    for (const target of [deskTop, character]) {
      target.addEventListener("pointerenter", () => sign.classList.add("hover"));
      target.addEventListener("pointerleave", () => sign.classList.remove("hover"));
    }
    p = {
      uid: m.uid, desk, sign, party, dish, deskTop, chair, character, sprite: h("span"), tag, badge, badgeKey: "", mug, bottle, marshmallow, paws, held, carry,
      deskKey: "", spriteKey: "", pose: "desk", face: "front", state: "", act: "", phys: false, pos: m.spot.atDesk,
      walking: false, stride: 0, fading: false, seen: false, awayMs: 0, scene: "room", rod,
    };
    character.dataset.in = "room";
    character.prepend(p.sprite);
    for (const e of [chair, character]) e.style.setProperty("--member", memberColor(m.desk));
    el.append(desk, sign, chair, character, held, paws);
    parts.set(m.uid, p);
    return p;
  }

  function paint(p: Parts) {
    const pose = p.walking ? "walk" : p.pose;
    p.character.className = `character-btn pose-${pose} face-${p.face}${p.fading ? " fading" : ""} ${p.state} ${p.act}`;
  }

  function put(p: Parts, at: Pt) {
    p.pos = at;
    // Finding its way past the back of the Couch, it goes behind it, as the Couch draws in front of whoever is there.
    const behind = p.scene === "room" && p.free && p.pose !== "couch" && p.where?.pose !== "couch" && at.y + 16 < COUCH.feet && at.x + 15 > COUCH.x && at.x + 1 < COUCH.x + COUCH.w;
    place(p.character, at.x, at.y, behind ? Math.min(characterZ(at), COUCH.feet - 1) : characterZ(at));
  }

  /** Walks along `waypoints` a few px per frame (or fades there), by the Door or Gate where one says, then calls `then`. */
  function walk(p: Parts, waypoints: Leg[], then?: () => void, step = WALK_STEP) {
    clearInterval(p.walk);
    p.walk = undefined;
    const end = waypoints[waypoints.length - 1];
    const trail = frames(waypoints, step);
    const goal = [...waypoints].reverse().find((q) => q.scene)?.scene;
    if (goal) load(goal);
    const isAtDesk = (at: Pt) => !!p.atDesk && at.x === p.atDesk.x && at.y === p.atDesk.y;
    const arrive = () => {
      p.walk = undefined;
      p.walking = p.fading = false;
      if (goal) setScene(p, goal);
      put(p, end);
      paint(p);
      if (trail.length && isAtDesk(end)) replay(p.sprite, "tilting");
      then?.();
      walkEnded(p.uid);
    };
    if (trail.length && isAtDesk(p.pos)) replay(p.sprite, "tilting");
    if (!trail.length) return arrive();
    if (reducedMotion()) {
      p.fading = true;
      paint(p);
      p.walk = window.setTimeout(arrive, 400);
      return;
    }
    // A walk that replaces one under way keeps its step.
    if (!p.walking) p.stride = 0;
    p.walking = true;
    let i = 0;
    p.walk = window.setInterval(() => {
      const f = trail[i++];
      if (f.x !== p.pos.x && !f.scene) p.face = f.x < p.pos.x ? "left" : "right";
      if (i >= trail.length) {
        clearInterval(p.walk);
        return arrive();
      }
      p.fading = !!f.fade;
      if (f.scene && f.scene !== p.scene) setScene(p, f.scene);
      const step = footfall(p.stride++, p.pos, f, p.scene);
      if (step && p === parts.get(mine)) handlers.onStep?.(step);
      put(p, f);
      paint(p);
    }, 60);
  }

  /** Restarts the one-shot animation class `cls` on `s`, until its keyframes (also named `cls`) end. */
  const replay = (s: HTMLElement, cls: string) => {
    s.classList.remove(cls);
    void s.offsetWidth;
    s.classList.add(cls);
    const end = (e: AnimationEvent) => {
      if (e.animationName !== cls) return;
      s.classList.remove(cls);
      s.removeEventListener("animationend", end);
    };
    s.addEventListener("animationend", end);
  };
  const drink = (p: Parts) => replay(p.sprite, "drinking");

  /** Walking, on a refill trip or in a Physical Action: no working motion, and no new Physical Action. */
  const busy = (p: Parts) => p.walking || p.walk !== undefined || p.phys || !!p.trip;

  const occupied = (p: Parts) => p.phys || !!p.trip || !!p.ask;

  const full = { mug: MUG_FULL, bottle: BOTTLE_FULL };
  const setLevel = (s: HTMLElement, level: number) => s.style.setProperty("--level", String(level));
  /** Puts a copy of a drink at `level` in `p`'s paw (null empties it), with an optional one-shot class (wiping, capping, to-mouth). */
  function carry(p: Parts, drink: Vessel, level: number | null, cls = "") {
    if (level === null) return p.carry.replaceChildren();
    const s = drink === "mug" ? mugSprite() : bottleSprite();
    setLevel(s, level);
    p.carry.replaceChildren(s);
    p.carry.className = `carry carry-${drink} ${cls}`;
    p.carry.style.setProperty("--drink", p.tripColor ?? drinkInfo.coffee.color);
  }

  /**
   * At the Refill Machine or Water Station, following `plan` (see machinePlan), with `at(ms, f)` running `f` that many ms
   * after arriving. The drink starts at `level` in the paw and ends full in the paw. Returns a cleanup for a cut-short trip.
   */
  function visit(p: Parts, v: Visit) {
    const { uid, drink, spot, level, plan, at, hits, newColor } = v;
    const cupAt = drink === "mug" ? REFILL_CUP : WATER_CUP;
    // Side-on, facing the machine: the Refill Machine is on the left wall, the Water Station on the right.
    const toMachine = drink === "mug" ? "left" : "right";
    const cup = drink === "mug" ? mugSprite() : bottleSprite();
    cup.style.setProperty("--drink", p.tripColor ?? drinkInfo.coffee.color);
    const sideOn = () => ((p.face = toMachine), (p.act = "giver"), paint(p));
    const setDown = (l: number, cls: string) => {
      carry(p, drink, null);
      setLevel(cup, l);
      cup.className = `${drink}-sprite at-machine ${cls}`;
      // In front of the machine, behind the Character beside it.
      place(cup, cupAt.x, cupAt.y, floorZ(REFILL_MACHINE.y) + 1);
      el.append(cup);
    };
    /** Pours: the fill's height transitions up to full (see .pouring and .topping). */
    const pour = () => {
      // The Drink changes colour here, at the machine, not before.
      if (newColor) (cup.style.setProperty("--drink", newColor), (p.tripColor = newColor));
      handlers.onPour?.(uid, drink);
      requestAnimationFrame(() => requestAnimationFrame(() => setLevel(cup, 1)));
    };
    at(0, () => {
      sideOn();
      setDown(level, "pouring");
    });
    at(plan.fill, pour);
    if (plan.look !== undefined) {
      // A few steps toward the window (as far as the Desks allow), a look at the view, and back before the drink is full.
      let d = 18;
      while (d > 0 && hits(sweep(spot, { x: spot.x + (drink === "mug" ? d : -d), y: spot.y }))) d--;
      const look = { x: spot.x + (drink === "mug" ? d : -d), y: spot.y };
      at(plan.look, () => ((p.act = ""), walk(p, [spot, look], () => ((p.act = "gazing"), paint(p)), WALK_STEP)));
      at(plan.lookBack!, () => ((p.act = ""), walk(p, [look, spot], sideOn, WALK_STEP)));
    }
    at(plan.tidy, () => {
      cup.remove();
      carry(p, drink, 1, drink === "mug" ? "wiping" : "capping");
    });
    if (plan.sip !== undefined) {
      const sipped = 1 - 1 / full[drink];
      at(plan.sip, () => carry(p, drink, 1, "to-mouth"));
      at(plan.sip + 300, () => ((p.act = "giver shut"), paint(p)));
      at(plan.sip + 700, () => pop("smile", p.pos));
      at(plan.sip + 1300, () => (sideOn(), carry(p, drink, sipped)));
      // Back under the spout to fill the gap, then in the paw again.
      at(plan.topUp!, () => (setDown(sipped, "topping"), pour()));
      at(plan.topUp! + TOP_UP_MS + 100, () => (cup.remove(), carry(p, drink, 1)));
    }
    at(plan.end, () => ((p.act = ""), paint(p)));
    return () => {
      cup.remove();
      carry(p, drink, null);
      p.act = "";
    };
  }

  /** Draws working motion `motion` on `p`'s Desk: paws at its prop, and its prop frame. Undefined hides them. */
  function show(p: Parts, m: MemberView, motion: Motion | undefined) {
    p.paws.hidden = !motion;
    p.paws.classList.toggle("still", motion === "still");
    p.mug.classList.toggle("lifted", motion === "mug");
    p.bottle.classList.toggle("lifted", motion === "bottle");
    p.dish.el.classList.toggle("lifted", motion === "dish");
    p.paws.classList.remove("lifting");
    p.held.replaceChildren();
    p.held.className = `held held-${motion}${m.spot.mirror ? " mirror" : ""}`;
    p.paws.classList.toggle("mirror", m.spot.mirror);
    // Writing turned the Character side-on to its notebook; anything else turns it back.
    if (p.writing && motion !== "notebook") {
      p.writing = false;
      if (p.act === "giver writing") p.act = "";
      if (!p.walking) p.face = m.spot.facing;
      paint(p);
    }
    if (!motion) return;
    // The prop's anchor in Room px, pulled into the Character's reach. Drawn over the Character, which sits in front of the Desk.
    const { desk, atDesk, mirror } = m.spot;
    const [u, v] = propPlaces[motionProp[motion]];
    const a = iso(u, v);
    const ax = desk.x + (mirror ? DESK_W - a.x : a.x), ay = desk.y + a.y;
    const z = atDesk.y + 25;
    const [x0, x1] = mirror ? [atDesk.x + 16 - REACH.x1, atDesk.x + 16 - REACH.x0] : [atDesk.x + REACH.x0, atDesk.x + REACH.x1];
    const near = (markup: string, y: number, x = Math.min(Math.max(ax, x0), x1)) => {
      const { w, h: hh } = spriteSize(markup);
      return [Math.round(x - w / 2), Math.round(y - hh)] as const;
    };
    let px = Math.min(Math.max(ax, x0), x1), py = Math.min(Math.max(ay, atDesk.y + REACH.y0), atDesk.y + REACH.y1) + 2;
    if (motion === "typing") {
      // Typing paws sit TYPING_IN of the way toward the body's centre.
      px += (atDesk.x + 8 - px) * TYPING_IN;
      py += (atDesk.y + 8 - py) * TYPING_IN;
    }
    if (motion === "dish") {
      // Eating: the paws hold the plate at the chest, by its rim.
      px = atDesk.x + (mirror ? 1 : 15);
      py = atDesk.y + 17;
    }
    if (motion === "mug" || motion === "bottle") {
      // Sipping: the paws hold the drink up at the mouth, at its foot.
      px = atDesk.x + (mirror ? 16 - REACH.mouth.x : REACH.mouth.x);
      py = atDesk.y + REACH.mouth.y + spriteSize(icons[motion]).h / 2;
    }
    const paw = near(PAWS_BOX, py, px);
    place(p.paws, paw[0], paw[1], z + 1);
    const hold = (els: Element[], markup: string, y: number, x?: number) => {
      p.held.append(...els);
      const at = near(markup, y, x);
      place(p.held, at[0], at[1], z);
    };
    if (motion === "mug" || motion === "bottle") {
      const s = motion === "mug" ? mugSprite() : bottleSprite();
      if (motion === "mug") setMug(s, m.mug);
      else setBottle(s, m.bottle);
      hold([s], icons[motion], atDesk.y + REACH.mouth.y + spriteSize(icons[motion]).h / 2, atDesk.x + (mirror ? 16 - REACH.mouth.x : REACH.mouth.x));
    } else if (motion === "dish") {
      const { kind, bites } = p.meal ?? { kind: "", bites: 1 };
      const spoon = h("span", { class: "spoon", style: { color: foodColor(kind) } });
      spoon.append(svg(motionArt.spoon));
      p.held.append(plate(kind, bites), plate(kind, bites - 1), spoon);
      const left = px - 5, top = atDesk.y + 9, onIt = parseFloat(p.dish.el.style.left);
      place(p.held, left, top, z);
      // From its place on the Desk and back (see plate-lift); a second bite in a row starts over.
      for (const el of [p.held, p.paws]) {
        el.style.setProperty("--dx", `${(mirror ? desk.x + DESK_W - onIt - 10 : desk.x + onIt) - left}px`);
        el.style.setProperty("--dy", `${desk.y + parseFloat(p.dish.el.style.top) - top}px`);
      }
      p.held.classList.remove("held-dish");
      void p.held.offsetWidth;
      p.held.classList.add("held-dish");
      p.paws.classList.add("lifting");
    } else if (motion === "notebook") {
      // The notebook lies behind the Character, so it turns side-on to write: no paws in front, the page on the Desk behind.
      p.writing = true;
      p.paws.hidden = true;
      p.act = "giver writing";
      p.face = ax < atDesk.x + 8 ? "left" : "right";
      paint(p);
      const art = motionArt.page;
      const { w, h: hh } = spriteSize(art[0]);
      p.held.append(...art.map((f) => svg(f)));
      place(p.held, Math.round(ax - w / 2), Math.round(ay - hh / 2), atDesk.y);
    } else if (motion === "plant") {
      hold(motionArt.can.map((f) => svg(f)), motionArt.can[0], paw[1] + 1);
    }
  }

  /** Plays `motion` on `uid`'s Character, then picks the next when it ends. Mine takes the sips. */
  function play(p: Parts, uid: string, motion: Motion) {
    clearTimeout(p.motionTimer);
    const m = last?.members.find((x) => x.uid === uid);
    if (!m) return;
    // With reduced motion the chain still runs and sips, so levels stay honest, but it shows as sitting still.
    if (motion !== p.motion || motion === "dish") show(p, m, reducedMotion() ? "still" : motion);
    p.motion = motion;
    if (motion === "mug" || motion === "bottle") drink(p);
    if (motion === "dish") replay(p.sprite, "eating");
    p.motionTimer = window.setTimeout(() => {
      const m = last?.members.find((x) => x.uid === uid);
      if (!m) return;
      p.awayMs = motion === "typing" ? 0 : p.awayMs + motions[motion].ms;
      // Only my client picks drinks; everyone else sees my level drop and plays it then.
      const can = (k: Motion) => (k === "mug" || k === "bottle" ? m.isMe && m[k].sips > 0 : k === "dish" ? m.isMe && !p.dish.el.hidden : true);
      const q = p.queued;
      p.queued = undefined;
      const next = q && can(q) ? q : nextMotion(motion, p.awayMs, can);
      if (next === "dish") return bite(p, uid);
      if (next === "mug" || next === "bottle") handlers.onSip?.(next);
      play(p, uid, next);
    }, motions[motion].ms);
  }
  /** My next sip, as a tap or a "drink water" asks for it. The motion comes first, so the sip's own update doesn't start it again. */
  function sip(p: Parts, uid: string, drink: Vessel) {
    play(p, uid, drink);
    handlers.onSip?.(drink);
  }
  /** My next bite. The motion comes first, so the bite's own update doesn't start it again. */
  function bite(p: Parts, uid: string) {
    play(p, uid, "dish");
    handlers.onSip?.("dish");
  }

  /** Stops the working motions and hides the paws (away from the Desk, walking, asleep). */
  function rest(p: Parts, m: MemberView) {
    clearTimeout(p.motionTimer);
    p.motionTimer = p.motion = p.queued = undefined;
    p.awayMs = 0;
    if (!p.paws.hidden || p.writing) show(p, m, undefined);
  }

  /**
   * A Fill Mug or Fill water from its event's `at`: the giver walks low to beside the receiver's chair and picks the drink
   * up, carries it to the Refill Machine or Water Station, fills it there (see visit), carries it back, puts it down (it
   * shows full from then) and walks home. Every leg walks at WALK_STEP. Not played for an Away receiver, or once it's over.
   */
  function fillWalk(e: EventView, view: RoomView, now: () => number) {
    const giver = parts.get(e.from), recv = parts.get(e.to);
    const gm = view.members.find((m) => m.uid === e.from), rm = view.members.find((m) => m.uid === e.to);
    // My own Fill Mug after an ask: I wait at the machine with their Mug, held busy (see endAsk). The walk starts at the
    // visit, or the Mug goes back and I go home.
    const ask = e.kind === "fill-mug" && giver?.ask?.held && giver.ask.to === e.to ? giver.ask : undefined;
    if (ask) (clearTimeout(ask.timer), (giver!.ask = undefined), (giver!.trip = undefined), (giver!.phys = false));
    const skip = () => void shownFull.add(e.id);
    // Not walked: show it full, and with an ask take the Mug back and go home.
    const bail = () => (skip(), ask?.home());
    if (!giver || !recv || !gm || !rm || giver.phys || recv.phys || rm.presence === "away") return bail();
    const drink: Vessel = e.kind === "fill-mug" ? "mug" : "bottle";
    const floor = floorOf(view.members, e.from);
    // A trip of their own under way is dropped.
    if (!ask) giver.trip?.();
    const legs = fillLegs(drink, gm, rm, view.members, view.theme, fromOf(giver));
    const { spot, machine } = legs;
    const ms = (path: Leg[]) => frames(path, WALK_STEP).length * 60;
    const plan = machinePlan(e.at);
    // After an ask the Mug is already in paw at the machine.
    const pick = ask ? 0 : ms(legs.there), atMachine = ask ? 0 : pick + 400 + ms(legs.toMachine), back = atMachine + plan.end;
    const putDownAt = back + ms(legs.back), homeAt = putDownAt + 500, endMs = homeAt + ms(legs.home);
    if (now() - e.at > endMs) return bail();
    giver.phys = recv.phys = giver.giving = true;
    rest(giver, gm);
    rest(recv, rm);
    const newColor = drink === "mug" ? drinkInfo[drinkOf((e.type === "physical" ? e.drink : undefined) ?? rm.mug.drink)].color : undefined;
    const onDesk = drink === "mug" ? recv.mug : recv.bottle;
    const faceRecv = spot.x < rm.spot.atDesk.x ? "right" : "left";
    let undo = () => {};
    let level = 0;
    let done = false;
    /** Someone left the Room: nobody to carry it to, or nobody to carry it. */
    const check = (v: RoomView) => void ([e.from, e.to].every((uid) => v.members.some((m) => m.uid === uid)) || finish());
    const putDown = () => {
      carry(giver, drink, null);
      onDesk.classList.remove("carried");
      skip();
      if (drink === "mug") setMug(recv.mug, rm.mug);
      else setBottle(recv.bottle, rm.bottle);
    };
    const snap = (at: Pt, face: Parts["face"]) => {
      clearInterval(giver.walk);
      giver.walk = undefined;
      giver.walking = giver.fading = false;
      // Every stop of a fill is in the Room.
      setScene(giver, "room");
      put(giver, at);
      giver.face = face;
      paint(giver);
    };
    const finish = () => {
      if (done) return;
      done = true;
      gestures.delete(check);
      undo();
      putDown();
      giver.act = "";
      recv.phys = false;
      // From wherever the giver is to wherever they belong now: on time that's from the receiver's side, late it may be anywhere.
      const mine = giver.where!;
      const inside = giver.scene === "room" && mine.scene === "room";
      const onTime = giver.scene === "room" && giver.pos.x === spot.x && giver.pos.y === spot.y && goalKey(mine) === goalKey(gm.where);
      const tuned = () => (onTime ? legs.home : inside && mine.pose === "desk" ? lowRoute(giver.pos, mine.at, floor.all, floor.all, floor.without(e.from)) : toward(giver, mine.at, mine.scene));
      goHome(giver, mine, WALK_STEP, tuned);
    };
    gestures.add(check);
    // Each step runs at its time from `at`; a tab woken from the background past the end just goes home.
    const step = (t: number, f: () => void) => setTimeout(() => !done && (now() - e.at > endMs ? finish() : f()), Math.max(0, e.at + t - now()));
    if (ask) level = ask.level;
    else {
      step(0, () => {
        if (!legs.seated) (giver.free = true), (giver.pose = "stand");
        walk(giver, legs.there);
      });
      step(pick, () => {
        snap(spot, faceRecv);
        onDesk.classList.add("carried");
        level = parseFloat(onDesk.style.getPropertyValue("--level")) || 0;
        giver.tripColor = onDesk.style.getPropertyValue("--drink") || undefined;
        carry(giver, drink, level);
      });
      step(pick + 400, () => walk(giver, legs.toMachine));
    }
    step(atMachine, () => {
      snap(machine, giver.face);
      undo = visit(giver, { uid: e.from, drink, spot: machine, level, plan, at: (t, f) => step(atMachine + t, f), hits: floor.all, newColor });
    });
    step(back, () => walk(giver, legs.back));
    step(putDownAt, () => {
      snap(spot, faceRecv);
      undo = () => {};
      putDown();
    });
    step(homeAt, finish);
  }

  /**
   * A served Dish from its event's `at`: the giver carries it from wherever they are to beside the receiver's chair,
   * sets it down (it shows on the Desk from then) and walks home, at a Fill's pace. Not played for an Away receiver, or
   * once it's over; it ends early if the event goes (a refused write).
   */
  function serveWalk(e: EventView & { type: "physical" }, view: RoomView, now: () => number) {
    const giver = parts.get(e.from), recv = parts.get(e.to);
    const gm = view.members.find((m) => m.uid === e.from), rm = view.members.find((m) => m.uid === e.to);
    const skip = () => void shownFull.add(e.id);
    if (!giver || !recv || !gm || !rm || giver.phys || recv.phys || rm.presence === "away") return skip();
    // A trip of their own under way is dropped.
    giver.trip?.();
    const floor = floorOf(view.members, e.from);
    const legs = fillLegs("mug", gm, rm, view.members, view.theme, fromOf(giver));
    const { spot } = legs;
    const putDownAt = frames(legs.there, WALK_STEP).length * 60, homeAt = putDownAt + 500, endMs = homeAt + frames(legs.home, WALK_STEP).length * 60;
    if (now() - e.at > endMs) return skip();
    giver.phys = recv.phys = giver.giving = true;
    rest(giver, gm);
    rest(recv, rm);
    if (!legs.seated) (giver.free = true), (giver.pose = "stand");
    const carried = plate(e.dish ?? "", 3);
    giver.carry.className = "carry carry-dish";
    giver.carry.replaceChildren(carried);
    let done = false;
    const check = (v: RoomView) => void ((v.events.some((x) => x.id === e.id) && [e.from, e.to].every((uid) => v.members.some((m) => m.uid === uid))) || finish());
    const putDown = () => {
      carried.remove();
      skip();
      const m = last?.members.find((x) => x.uid === e.to);
      if (m) recv.dish.update(m, false);
    };
    const finish = () => {
      if (done) return;
      done = true;
      gestures.delete(check);
      putDown();
      recv.phys = false;
      const mine = giver.where!;
      const inside = giver.scene === "room" && mine.scene === "room";
      const onTime = giver.scene === "room" && giver.pos.x === spot.x && giver.pos.y === spot.y && goalKey(mine) === goalKey(gm.where);
      goHome(giver, mine, WALK_STEP, () => (onTime ? legs.home : inside && mine.pose === "desk" ? lowRoute(giver.pos, mine.at, floor.all, floor.all, floor.without(e.from)) : toward(giver, mine.at, mine.scene)));
    };
    gestures.add(check);
    // Each step runs at its time from `at`; a tab woken from the background past the end just goes home.
    const step = (t: number, f: () => void) => setTimeout(() => !done && (now() - e.at > endMs ? finish() : f()), Math.max(0, e.at + t - now()));
    step(0, () => walk(giver, legs.there));
    step(putDownAt, () => {
      clearInterval(giver.walk);
      giver.walk = undefined;
      giver.walking = giver.fading = false;
      setScene(giver, "room");
      put(giver, spot);
      giver.face = spot.x < rm.spot.atDesk.x ? "right" : "left";
      paint(giver);
      putDown();
      handlers.onServed?.(e.from, e.to);
    });
    step(homeAt, finish);
  }

  const goalKey = (w: Where) => `${w.scene} ${w.pose} ${w.at.x},${w.at.y} ${w.placed}`;
  const floorNow = () => roomFloor(last!.members.length, last!.theme);
  /** `p` as a walk starts: mid walk, it isn't on the Couch. */
  const fromOf = (p: Parts): From => ({ pos: p.pos, pose: p.walk === undefined ? p.pose : "stand", free: !!p.free, scene: p.scene });
  /** A walk from wherever `p` shows to `at` in `scene`, round the furniture. */
  const toward = (p: Parts, at: Pt, scene: SceneId = "room", couch = false, offCouch = fromOf(p).pose === "couch") =>
    across({ at: p.pos, scene: p.scene, couch: offCouch }, { at, scene, couch }, floorNow());

  /**
   * Walks `p` from wherever it now shows to where its Member is, at `step` px a frame. Between the usual spots it keeps
   * the tuned route; to or from a Place it finds its way, `tuned` (if given) being the route used to a Desk otherwise.
   */
  function goTo(p: Parts, w: Where, step?: number | ((path: Leg[]) => number), then?: () => void, tuned?: () => Pt[]) {
    const fromDesk = p.pose === "desk" || w.pose === "desk";
    // The tuned routes are the Room's: outside every walk finds its way.
    const free = w.placed || !!p.free || p.scene !== w.scene || w.scene !== "room";
    const legs = !free && tuned ? tuned() : !free ? route(p.pos, w.at, fromDesk ? p.atDesk : undefined) : toward(p, w.at, w.scene, w.pose === "couch");
    p.goal = goalKey(w);
    p.pose = w.pose;
    p.free = free;
    walk(p, legs, () => {
      p.free = w.placed;
      p.face = w.face;
      paint(p);
      then?.();
    }, typeof step === "function" ? step(legs) : step);
  }

  /** The trip home after a Kiss, Hug or Fill: a new destination waits until they're there. */
  const goHome = (giver: Parts, w: Where, step: number | ((path: Leg[]) => number), tuned: () => Pt[]) =>
    goTo(giver, w, step, () => ((giver.phys = giver.giving = false), paint(giver)), tuned);

  const at = (s: Pt) => ({ left: `${s.x + 8}px`, top: `${s.y + 2}px` });
  /** `uid`'s Character and Member if they can set off on a trip now: not walking or busy. */
  function setOff(uid: string) {
    const p = parts.get(uid), m = last?.members.find((x) => x.uid === uid);
    if (!p || !m || !last || p.walk !== undefined || p.trip || p.phys) return undefined;
    return { p, m, view: last };
  }
  /** At the coffee machine, side-on, asking which Drink. */
  const askHere = (p: Parts) => ((p.face = "left"), (p.act = "giver"), paint(p));
  /** From wherever `p` is back to where its Member is now: their Desk, past `mid` (see lowRoute), or elsewhere. `arrived` runs before they face it, `then` after. */
  function walkHome(p: Parts, m: MemberView, floor: ReturnType<typeof floorOf>, mid: (b: Box) => number, arrived: () => void, then?: () => void) {
    const w = p.where ?? m.where;
    const { placed, at, face, pose } = w;
    const inside = p.scene === "room" && w.scene === "room";
    const legs =
      inside && !placed && pose === "desk" ? lowRoute(p.pos, at, floor.all, mid, floor.without(m.uid)) : toward(p, at, w.scene, pose === "couch", false);
    walk(p, legs, () => {
      arrived();
      (p.pose = pose), (p.free = placed), (p.goal = goalKey(w));
      p.face = face;
      paint(p);
      then?.();
    }, WALK_STEP);
  }
  /**
   * My Character's (or another's) trip to the Refill Machine or Water Station and back, on every client. With `refilledAt`
   * the refill is in the data already. With null (my own Mug) the Character walks there carrying the old drink, stops at
   * the machine and asks which Drink (handlers.onChoose); the refill is written then and the trip goes on from there.
   */
  function refillTrip(p: Parts, m: MemberView, view: RoomView, kind: Vessel, refilledAt: number | null) {
    const floor = floorOf(view.members, m.uid);
    const spot = machineSpot(kind === "mug" ? REFILL_SPOT : WATER_SPOT, floor.all);
    const onDesk = kind === "mug" ? p.mug : p.bottle;
    const old = p.sips ? p.sips[kind] / full[kind] : m[kind].level;
    const timers: number[] = [];
    const at = (ms: number, f: () => void) => void timers.push(window.setTimeout(f, ms));
    let undo = () => {};
    // The drink in the paw keeps its old colour until it is poured (the desk Mug still shows it, as the data is applied after this).
    p.tripColor = kind === "mug" ? p.mug.style.getPropertyValue("--drink") || undefined : undefined;
    const end = () => {
      timers.forEach(clearTimeout);
      undo();
      p.choose = undefined;
      p.fetching = undefined;
      onDesk.classList.remove("carried");
      p.trip = undefined;
    };
    // Cut short (a Break, or a walk elsewhere): the drink goes back.
    const trip = () => (end(), carry(p, kind, null), (p.act = ""), paint(p));
    p.trip = trip;
    // From the Desk by the tuned route. From anywhere else (a Place, a Break spot, a walk under way), to the Desk first:
    // that is where the drink is.
    const seated = p.pose === "desk" && !p.free && p.walk === undefined && !m.where.placed && p.scene === "room";
    const toDesk = seated ? null : toward(p, m.spot.atDesk);
    if (!seated) p.free = true;
    if (p.pose !== "desk") p.pose = "stand";
    const home = (then?: () => void) => walkHome(p, m, floor, floor.all, end, then);
    const go = (seed: number, color?: string) => {
      const plan = machinePlan(seed);
      undo = visit(p, { uid: m.uid, drink: kind, spot, level: old, plan, at, hits: floor.all, newColor: color });
      at(plan.end, () => home(() => kind === "mug" && drink(p)));
    };
    const toMachine = () => {
      p.fetching = undefined;
      onDesk.classList.add("carried");
      carry(p, kind, old);
      walk(p, lowRoute(m.spot.atDesk, spot, floor.all, floor.without(m.uid)), atMachine);
    };
    const atMachine = () => {
      if (refilledAt !== null) return go(refilledAt, kind === "mug" ? drinkInfo[m.mug.drink].color : undefined);
      askHere(p);
      // Before the choice, or after a refill write that failed once its local copy had started the pour: stop the
      // visit (its steps and the cup at the machine) and walk home once.
      const cancel = () => {
        // A write that fails after the trip ended leaves whatever comes next alone.
        if (p.trip !== trip) return;
        timers.forEach(clearTimeout);
        timers.length = 0;
        undo();
        undo = () => {};
        p.choose = undefined;
        p.act = "";
        carry(p, kind, null);
        home();
      };
      p.choose = (seed, d) => ((p.choose = undefined), go(seed, drinkInfo[d].color));
      handlers.onChoose?.(cancel);
    };
    if (!toDesk) return toMachine();
    p.fetching = kind;
    walk(p, toDesk, () => at(400, toMachine));
  }

  /** An icon popping up and fading over a Character at `to`. */
  function pop(kind: string, to: Pt, type = "action", scene: SceneId = "room") {
    const p = h("span", { class: `pop ${type}`, style: at(to), "data-in": scene, "aria-hidden": "true" }, actionIcon(kind));
    el.append(p);
    setTimeout(() => p.remove(), 1200);
  }

  // Bursts: paused paws hold their pose, so the next burst picks up mid-bob.
  window.setInterval(() => {
    for (const p of parts.values()) p.paws.classList.toggle("rest", Math.random() >= PAW_BURST);
  }, PAW_SLOT_MS);

  return {
    el,
    /** Starts my Mug refill trip, from wherever I am: false if I'm not in the scene, or mid trip or Physical Action. */
    startRefill(uid: string) {
      const p = parts.get(uid), m = last?.members.find((x) => x.uid === uid);
      if (!p || !m || !last || occupied(p)) return false;
      refillTrip(p, m, last, "mug", null);
      return true;
    },
    /** On a refill trip or in a Physical Action: a plain walk can be cut short, these can't. */
    occupied(uid: string) {
      const p = parts.get(uid);
      return !!p && occupied(p);
    },
    /** Kicks the Football, if my Break Activity is Football. */
    kick,
    /**
     * My Fill Mug for `to`: my Character walks to their Desk, picks up their Mug, carries it to the coffee machine and asks
     * there which Drink; `ask` gets a cancel that carries the Mug back and sends them home. Once chosen, call endAsk and send
     * the Fill. True if the walk starts (else the caller asks without one).
     */
    startAsk(uid: string, to: string, ask: (cancel: () => void) => void) {
      const go = setOff(uid);
      const r = parts.get(to), rm = go?.view.members.find((x) => x.uid === to);
      if (!go || !r || !rm) return false;
      const { p, m } = go;
      const floor = floorOf(go.view.members, uid);
      const beside = besideSpot(rm.spot.atDesk, floor.without(to));
      const machine = machineSpot(REFILL_SPOT, floor.all);
      const faceRecv = beside.x < rm.spot.atDesk.x ? "right" : "left";
      let picked = false;
      let live = true;
      /** The Mug back on its Desk. */
      const drop = () => {
        if (picked) (r.mug.classList.remove("carried"), carry(p, "mug", null));
        picked = false;
      };
      /** Ends the ask: free again (the walk home, if any, keeps them busy). */
      const free = () => {
        clearTimeout(p.ask?.timer);
        if (p.ask?.held) p.phys = false;
        p.ask = undefined;
        p.act = "";
        paint(p);
      };
      const toDesk = () => walkHome(p, m, floor, floor.without(to), () => (p.trip = undefined));
      /** No Fill after all: carry the Mug back to its Desk, then walk home. */
      const home = () => {
        if (!live) return;
        live = false;
        free();
        if (!picked) return toDesk();
        walk(p, lowRoute(p.pos, beside, floor.all, floor.all, floor.without(to)), () => ((p.face = faceRecv), drop(), paint(p), toDesk()), WALK_STEP);
      };
      // A goal change (a Break) cuts it short: the Mug goes back at once.
      p.trip = () => ((live = false), free(), drop(), (p.trip = undefined), paint(p));
      p.ask = { to, level: 0, home };
      const seated = p.pose === "desk" && !p.free && !m.where.placed && p.scene === "room";
      const there = seated ? lowRoute(m.spot.atDesk, beside, floor.all, floor.without(uid), floor.without(to)) : toward(p, beside, "room", false, p.pose === "couch");
      if (!seated) (p.free = true), (p.pose = "stand");
      walk(p, there, () => {
        if (!p.ask) return;
        p.face = faceRecv;
        paint(p);
        picked = true;
        r.mug.classList.add("carried");
        p.ask.level = parseFloat(r.mug.style.getPropertyValue("--level")) || 0;
        p.tripColor = r.mug.style.getPropertyValue("--drink") || undefined;
        carry(p, "mug", p.ask.level);
        p.walk = window.setTimeout(() => walk(p, lowRoute(beside, machine, floor.all, floor.without(to), floor.all), () => (askHere(p), ask(home)), WALK_STEP), 400);
      }, WALK_STEP);
      return true;
    },
    /**
     * The Drink is chosen and the Fill is being sent: held busy at the machine, Mug in paw, until its walk takes over (see
     * fillWalk). With no Fill in FILL_WAIT_MS, or after cancelAsk, the Mug goes back and they walk home.
     */
    endAsk(uid: string) {
      const p = parts.get(uid);
      if (!p?.ask) return;
      p.act = "";
      paint(p);
      p.phys = true;
      p.ask.held = true;
      p.ask.timer = window.setTimeout(p.ask.home, FILL_WAIT_MS);
    },
    /** The tome was tapped again soon after: it shakes. */
    stirTome() {
      replay(book, "stirred");
      setTimeout(() => book.classList.remove("stirred"), 300);
    },
    /** The tome calls for more Members to triple-tap it (party-start.ts): it glows. */
    tomeCalls(on: boolean) {
      book.classList.toggle("calls", on);
    },
    /** The tome's secret: the theme's show over the Room, if that is what's on screen, with whoever is there. */
    party() {
      if (theme === "court") return;
      const show = theme;
      if (!last || shown() !== "room") return;
      const cast = partyCast();
      partyKey = cast.map((c) => c.uid).join();
      void import("./party").then((m) => {
        if (!el.isConnected || shown() !== "room") return;
        endParty = () => (m.endParty(), handlers.onPartyEnd?.());
        m.party(el, show, cast);
      }, (e) => console.warn("The party didn't load:", e));
    },
    /** The Fill was not sent: walk home from the machine. */
    cancelAsk(uid: string) {
      parts.get(uid)?.ask?.home();
    },
    update(view: RoomView, selected: string | null, now: number) {
      for (const { sound, by } of cookSounds(last, view))
        arrived(by, (p) => p?.pose === "cook" && p.scene === "garden" && shown() === "garden" && handlers.onHear?.(sound, by));
      last = view;
      mine = view.members.find((m) => m.isMe)?.uid ?? "";
      el.setAttribute("aria-label", `${view.name} ${sceneNames[shown()]}`);
      // My Focus, another scene or another theme: the show is over.
      const watching = shown() === "room" && view.members.find((m) => m.isMe)?.timer.phase !== "focus";
      if (view.theme !== theme || !watching) (partyKey = ""), endParty();
      const won = view.theme === "court" && view.ritual?.started != null && now - view.ritual.started >= RITUAL_TURNS;
      if (view.theme !== theme || golden !== won) {
        if (theme !== view.theme) {
          ritual?.dispose();
          ritual = view.theme === "court" ? incursion(el, handlers.ritualAudio) : undefined;
        }
        golden = won;
        theme = view.theme;
        bgEls.forEach((b) => b.remove());
        bgEls = backdrops[theme]();
        if (theme === "court") bgEls[0].append(svg(court(golden)));
        couch.replaceChildren(svg(theme === "court" ? golden ? gild(throne) : throne : furniture.couch));
        couch.setAttribute("aria-label", theme === "court" ? "Throne" : "Couch");
        el.classList.toggle("battleworld", golden);
        el.prepend(...bgEls);
        el.dataset.theme = theme;
        stopVisits?.();
        stopVisits = theme === "rooftop" && shown() === "room" ? rooftopVisits(bgEls[0], handlers.onAmbience) : undefined;
      }
      ritual?.sync(view.ritual, now, golden, watching);
      garden?.update(view);
      farm?.update(view);
      paintWeather(el, view);
      tableMark(table, view);
      const seen = new Set<string>();
      for (const m of view.members) {
        seen.add(m.uid);
        const p = partsFor(m);
        const { desk, mirror, atDesk } = m.spot;

        const deskKey = JSON.stringify(m.spot);
        if (deskKey !== p.deskKey) {
          p.deskKey = deskKey;
          place(p.desk, desk.x, desk.y, desk.y + 20);
          p.desk.classList.toggle("mirror", mirror);
          p.sign.toggleAttribute("data-mirror", mirror);
          place(p.sign, desk.x + (mirror ? DESK_W - DESK_SIGN.x : DESK_SIGN.x), desk.y + DESK_SIGN.y, desk.y + 21);
          place(p.chair, atDesk.x + 4, atDesk.y + 11, atDesk.y + 23);
          p.atDesk = atDesk;
          p.character.style.setProperty("--dir", mirror ? "-1" : "1");
        }
        const mask = theme === "court" ? golden ? "gold" : "iron" : undefined;
        const spriteKey = JSON.stringify([m.character, mask]);
        if (spriteKey !== p.spriteKey) {
          p.spriteKey = spriteKey;
          const s = characterSprite(m.character, mask);
          p.sprite.replaceWith(s);
          p.sprite = s;
        }
        p.chair.classList.toggle("mine", m.isMe);
        // Walk to the Desk, Break spot or Place when it changes; snap on first sight.
        const w = (p.where = m.where);
        p.chair.classList.toggle("empty", w.pose !== "desk");
        // A trip goes on while only a shared spot moved; it ends at wherever they belong by then.
        const choice = chosen(m), changed = choice !== p.chose;
        p.chose = choice;
        if (goalKey(w) !== p.goal && !p.giving && (changed || !p.trip)) {
          if (p.goal === undefined) {
            p.goal = goalKey(w);
            p.pose = w.pose;
            p.free = w.placed;
            setScene(p, w.scene);
            put(p, w.at);
            p.face = w.face;
            paint(p);
          } else {
            p.trip?.();
            goTo(p, w);
          }
        }

        // Refill trips: walk to the machine and back, on every client. Held until a Kiss or Hug ends.
        const mugAt = m.mug.refilledAt, bottleAt = m.bottle.refilledAt;
        const mugNew = !p.phys && p.seen && mugAt !== undefined && mugAt > (p.mugAt ?? -Infinity);
        const bottleNew = !p.phys && p.seen && bottleAt !== undefined && bottleAt > (p.bottleAt ?? -Infinity);
        if (!p.phys) {
          p.mugAt = mugAt;
          p.bottleAt = bottleAt;
          p.seen = true;
        }
        if (mugNew || bottleNew) {
          if (p.choose && mugNew) p.choose(mugAt!, m.mug.drink);
          else if (p.trip) {
            // Already on the trip: this is the server's own timestamp for the same refill.
          } else refillTrip(p, m, view, mugNew ? "mug" : "bottle", (mugNew ? mugAt : bottleAt)!);
        }

        // Working motions while seated and awake. Walking (or any busy state) stops them at once; they restart at Typing.
        p.paws.style.color = m.character?.tint ?? "#f2c48d";
        p.character.style.setProperty("--paw", m.character?.tint ?? "#f2c48d");
        const seated = p.pose === "desk" && !busy(p) && m.presence === "online";
        const dropped = (["mug", "bottle"] as const).find((k) => p.sips && m[k].sips < p.sips[k] && p.motion !== k);
        p.sips = { mug: m.mug.sips, bottle: m.bottle.sips };
        // A Dish on its way shows once put down.
        const coming = m.presence !== "away" && view.events.some((e) => e.type === "physical" && e.kind === "serve" && e.to === m.uid && e.at === m.dish?.at && !shownFull.has(e.id) && now - e.at < FILL_HOLD_MAX);
        p.dish.update(m, coming);
        const bites = m.dish?.bites ?? 0;
        const bitten = p.bites !== undefined && bites < p.bites && p.motion !== "dish";
        p.bites = bites;
        if (!seated) rest(p, m);
        else if (dropped) play(p, m.uid, dropped);
        else if (bitten) play(p, m.uid, "dish");
        else if (!p.motion) play(p, m.uid, "typing");
        // After the motion, which starts from the plate as it was.
        p.meal = m.dish && { kind: m.dish.kind, bites: m.dish.bites };
        p.dish.label(m, !!p.motion);

        p.state = `presence-${m.presence}${m.timer.phase === "break" ? " on-break" : ""}${m.isMe ? " me" : ""}${selected === m.uid ? " selected" : ""}`;
        paint(p);
        garden?.angler(p.rod, m);
        p.character.setAttribute(
          "aria-label",
          `${m.name}${m.isMe ? " (you)" : ""}, ${presenceLabel(m, now)}${m.where.pose === "fish" ? `, ${fishingWords[m.fishing?.pose ?? "idle"]}` : m.where.pose === "cook" ? ", cooking" : ""}${m.isMe ? "" : selected === m.uid ? ", selected" : ", select"}`,
        );
        if (!m.isMe) p.character.setAttribute("aria-pressed", String(selected === m.uid));
        p.tag.textContent = m.name;
        const sign = m.workingOn ? signText(m.workingOn) : "";
        if (p.sign.textContent !== sign) p.sign.textContent = sign;
        p.sign.hidden = !sign;
        p.party.update(m);
        p.sign.title = m.workingOn ? `${m.isMe ? "You are" : `${m.name} is`} working on: ${m.workingOn}` : "";
        const game = m.timer.phase === "break" && (m.activity === "tower" || m.activity === "hop" || m.activity === "pool" || m.activity === "flick") ? m.activity : "";
        if (game !== p.badgeKey) {
          p.badgeKey = game;
          p.badge.replaceChildren(...(game ? [svg(gameBadges[game])] : []));
        }

        // A fill under way: the drink is full in the data at once, but shows full only when the giver puts it down.
        const filling = (kind: string) =>
          m.presence !== "away" && view.events.some((e) => e.type === "physical" && e.kind === kind && e.to === m.uid && !shownFull.has(e.id) && now - e.at < FILL_HOLD_MAX);
        if (p.fetching !== "mug" && !(filling("fill-mug") && p.mug.style.getPropertyValue("--level"))) setMug(p.mug, m.mug);
        const pct = Math.round(m.mug.level * 100);
        const info = drinkInfo[m.mug.drink];
        // Steam on hot Drinks and condensation on cold ones, only while Online with sips left. A lifted Mug is hidden whole.
        const live = m.presence === "online" && m.mug.sips > 0;
        p.mug.classList.toggle("steaming", live && info.hot);
        p.mug.classList.toggle("sweating", live && !info.hot);
        p.mug.setAttribute(
          "aria-label",
          m.isMe
            ? `Your Mug of ${info.label}, ${pct}% full. Take a sip`
            : `${m.name}'s Mug of ${info.label}, ${m.mug.cooled ? "cooled" : `${info.hot ? "hot" : "cold"}, ${pct}% full`}`,
        );
        p.marshmallow.hidden = !m.mug.marshmallow;
        if (p.fetching !== "bottle" && !(filling("fill-water") && p.bottle.style.getPropertyValue("--level"))) setBottle(p.bottle, m.bottle);
        p.bottle.setAttribute("aria-label", `${m.isMe ? "Your" : `${m.name}'s`} Water Bottle, ${Math.round(m.bottle.level * 100)}% full${m.isMe ? ". Take a sip" : ""}`);
      }
      for (const [uid, p] of parts) {
        if (seen.has(uid)) continue;
        p.desk.remove();
        p.chair.remove();
        p.character.remove();
        p.paws.remove();
        p.held.remove();
        clearInterval(p.walk);
        clearTimeout(p.motionTimer);
        p.trip?.();
        parts.delete(uid);
      }
      if (Object.keys(view.decor).length || Object.keys(view.deskDecor).length) loadDecor();
      drawDecor(view);
      drawCuddle();
      dress(view);
      for (const check of gestures) check(view);
      follow();
      if (partyKey && partyCast().map((c) => c.uid).join() !== partyKey) (partyKey = ""), endParty();
      // Who is outside, by the Door and in its name; and at the Farm, by the Gate.
      const { members } = view;
      post(doorSign, door, "Door to the Garden", "Outside", members.filter((m) => m.where.scene !== "room"), members, view.festival ? `. Festival: ${view.festival.name}` : "");
      post(gateSign, gateOut, "Gate to the Farm", "There now", members.filter((m) => m.where.scene === "farm"), members);
      place(doorSign, ROOM_DOOR.x, ROOM_DOOR.y - spriteSize(furniture.door).h);
      place(gateSign, GARDEN_GATE.x, GARDEN_GATE.y - spriteSize(furniture.gate).h);

      // The Football: rolls from its old spot through its bounces to its new one when kicked.
      const f = view.football;
      // Not keyed on `at`: a kicker sees its own write twice (local estimate, then server time).
      const key = JSON.stringify([f.x, f.y, f.via]);
      if (key !== ballKey) {
        const animate = ballKey && !reducedMotion();
        ballKey = key;
        // zIndex too, so a rolling Football passes behind and in front of Characters as it goes.
        const at = (q: Pt) => ({ left: `${Math.round(q.x - 3)}px`, top: `${q.y - 7}px`, zIndex: Math.round(footballZ(q)) });
        place(ball, Math.round(f.x - 3), f.y - 7, footballZ(f));
        if (animate) {
          ball.classList.remove("rolling");
          void ball.offsetWidth;
          ball.classList.add("rolling");
          // Keyframes spaced by distance, so the speed is even along the whole roll.
          const pts = [ballAt, ...(f.via ?? []), f];
          const lens = pts.map((q, i) => (i ? Math.hypot(q.x - pts[i - 1].x, q.y - pts[i - 1].y) : 0));
          const total = lens.reduce((x, y) => x + y, 0) || 1;
          let run = 0;
          ball.animate(pts.map((q, i) => ({ ...at(q), offset: (run += lens[i]) / total })), { duration: 900, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" });
        }
        ballAt = { x: f.x, y: f.y };
      }
      ball.setAttribute("aria-label", myKickable() ? "Football. Kick it" : "Football");
      // The radio bobs while anyone listens; its label says what I hear, or how to tune in.
      const me = view.members.find((m) => m.isMe);
      const hearing = me && radioFor(me, view.radio);
      book.classList.toggle("new", view.newFinds.length > 0);
      radio.classList.toggle("playing", view.members.some((m) => m.timer.phase === "break" && m.activity === "radio"));
      radio.setAttribute("aria-label", hearing ? `Radio: ${trackLabel(hearing.track)}. Choose track` : "Radio. Choose track");
      radio.title = hearing ? `Radio: ${trackLabel(hearing.track)}` : "Radio";
      arcade.setAttribute("aria-label", myGamer() ? "Pick a minigame" : "Arcade");
      // What can't be used now says so.
      const phaseNow = me?.timer.phase ?? "none";
      for (const thing of el.querySelectorAll<HTMLElement>("[data-thing]")) {
        const row = allThings().find((t) => t.id === thing.dataset.thing)!;
        thing.setAttribute("aria-disabled", String(canUse(row.when, phaseNow) === "no"));
        thing.classList.toggle("lit", glows(row.when, phaseNow));
      }
      if (glowOn()) copies.sync(true);
      const lit = (view.light ?? lightPhase(new Date(now)));
      const phase = `light light-${lit}`;
      if (light.className !== phase) light.className = phase;
      applyLighting(lit);
    },
    /** Stops listening for the glow switch; the scene is going. */
    dispose() {
      ritual?.dispose();
      stopVisits?.();
      stopGlow();
      copies.stop();
    },
    /** The scene on screen. */
    shown,
    /** For `?edit`: holds `scene` on screen wherever my Character is. */
    show(scene?: SceneId) {
      held = scene;
      follow();
    },
    /** Fetches the Garden's drawing ahead of going there. */
    preload: loadGarden,
    /** Makes `motion` the next working motion of `uid`'s Character, if it is seated and can play it. */
    queueMotion(uid: string, motion: Motion) {
      const p = parts.get(uid);
      if (!p?.motion) return;
      // A bite or a sip of mine starts at once; one more waits for this one to end.
      const m = last?.members.find((x) => x.uid === uid);
      if (motion === "dish" && p.motion !== "dish" && !p.dish.el.hidden) bite(p, uid);
      else if (m && (motion === "mug" || motion === "bottle") && startsNow(p.motion, motion, m.isMe, m[motion].sips)) sip(p, uid, motion);
      else p.queued = motion;
    },
    busy(uid: string) {
      const p = parts.get(uid);
      return !!p && busy(p);
    },
    /** True while this Member's Character is walking (or fading, under reduced motion) somewhere. */
    walking(uid: string) {
      return parts.get(uid)?.walk !== undefined;
    },
    /** For the dev Effects viewer: replays a one-shot body motion. */
    oneShot(uid: string, cls: "drinking" | "tilting") {
      const p = parts.get(uid);
      if (p) replay(p.sprite, cls);
    },
    /** For the dev Effects viewer: holds the blush on or off. */
    blush(uid: string, on: boolean) {
      const p = parts.get(uid);
      if (p) ((p.act = on ? "blushing" : ""), paint(p));
    },
    /**
     * Plays a Physical Action from its event's `at`. A fill: see fillWalk. A Kiss or Hug: the giver walks to beside the
     * receiver, wherever they are (~2 s; longer between scenes, see walkUpMs), turns side-on and acts (~3.5 s, eyes shut for the last 1.5 s), both blush as one
     * heart floats up (~1 s) and the giver walks back (~2 s). Not played for a receiver who is Away, or once it's over; it
     * ends early if they move, change what they're doing, go Offline or leave.
     */
    physical(e: EventView, view: RoomView, now: () => number) {
      const giver = parts.get(e.from), recv = parts.get(e.to);
      const gm = view.members.find((m) => m.uid === e.from), rm = view.members.find((m) => m.uid === e.to);
      if (e.kind === "fill-mug" || e.kind === "fill-water") return fillWalk(e, view, now);
      if (e.type === "physical" && e.kind === "serve") return serveWalk(e, view, now);
      if (!giver || !recv || !gm || !rm || giver.phys || recv.phys || recv.trip || rm.presence !== "online" || now() - e.at > WALKUP_MS) return;
      const kind = e.kind as "kiss" | "hug";
      // A trip of their own under way is dropped.
      giver.trip?.();
      const trip = gestureWalk(kind, gm, rm, view.members, view.theme, fromOf(giver));
      const { spot, side, there } = trip;
      giver.phys = recv.phys = giver.giving = true;
      if (!trip.seated) (giver.free = true), (giver.pose = trip.pose);
      // Stop both working motions now, not when the current one ends; they restart at Typing.
      rest(giver, gm);
      rest(recv, rm);
      giver.character.style.setProperty("--lean", `${-side}px`);
      const set = (p: Parts, act: string) => ((p.act = act), paint(p));
      const scene = rm.where.scene;
      // From the Members' scenes, so every viewer keeps the same times.
      const cross = crossings(gm.where.scene, scene);
      const up = walkUpMs(cross), later = up - walkUpMs(0);
      let done = false;
      const check = (v: RoomView) => void (gestureCut(v.members, e.from, rm) && finish());
      const finish = () => {
        if (done) return;
        done = true;
        gestures.delete(check);
        set(giver, "");
        set(recv, "");
        recv.phys = false;
        const mine = giver.where!;
        const legs = gestureReturn({ seated: trip.seated && goalKey(mine) === goalKey(gm.where), there }, floorNow(), fromOf(giver), mine);
        goHome(giver, mine, (path) => pace(path.some((l) => l.scene) ? path : legs, walkUpMs(cross)), () => legs);
      };
      gestures.add(check);
      // Each step runs at its time from `at`; a tab woken from the background past the end just goes home.
      const step = (ms: number, f: () => void) =>
        setTimeout(() => !done && (now() - e.at > WALKUP_MS + later ? finish() : f()), Math.max(0, e.at + ms - now()));
      const arrive = () => {
        clearInterval(giver.walk);
        giver.walk = undefined;
        giver.walking = giver.fading = false;
        setScene(giver, scene);
        put(giver, spot);
        giver.face = side > 0 ? "left" : "right";
        paint(giver);
      };
      // A walk-up leg takes `up` however far apart they are.
      step(0, () => walk(giver, there, undefined, pace(there, up)));
      step(up, () => {
        arrive();
        set(giver, `giver act-${kind}`);
        if (kind === "hug") set(recv, "act-hug");
      });
      step(later + 4000, () => set(giver, `giver act-${kind} shut`));
      step(later + 5500, () => {
        set(giver, "giver blushing");
        set(recv, "blushing");
        // From where they touch: the giver's front edge, at mouth height.
        pop("heart", { x: spot.x - side * (kind === "hug" ? 6 : 7), y: spot.y + 7 }, "action", scene);
        // Not for someone in another scene, or who opens the Room once it has ended.
        if (shown() === scene && now() - e.at < later + 6500) handlers.onGestureEnd?.(e.from, kind);
      });
      step(later + 6500, finish);
    },
    /**
     * Plays an Action or Reaction flying from sender to receiver, then popping. Uses where the Characters are now; to
     * someone in another scene it leaves by the way there and arrives by the way in.
     */
    fly(e: EventView, _view?: RoomView) {
      const posOf = (uid: string) => {
        const p = parts.get(uid);
        return p && { x: parseFloat(p.character.style.left), y: parseFloat(p.character.style.top), scene: p.scene };
      };
      const from = posOf(e.from);
      const to = posOf(e.to);
      if (!from || !to) return;
      const landed = () => pop(e.kind, to, e.type, to.scene);
      if (reducedMotion()) return landed();
      const sender = e.type === "action" && last && memberStyle(last.members, e.from);
      const shoot = (a: Pt, b: Pt, scene: SceneId, then: () => void) => {
        const shot = h("span", { class: `projectile ${e.type}`, style: at(a), "data-in": scene, "aria-hidden": "true" }, actionIcon(e.kind));
        if (sender) shot.style.cssText += sender;
        el.append(shot);
        const win = el.ownerDocument.defaultView ?? window;
        win.requestAnimationFrame(() =>
          win.requestAnimationFrame(() => {
            Object.assign(shot.style, at(b));
            setTimeout(() => (shot.remove(), then()), 700);
          }),
        );
      };
      if (from.scene === to.scene) return shoot(from, to, to.scene, landed);
      shoot(from, wayOut(from.scene, to.scene).spot, from.scene, () => shoot(wayOut(to.scene, from.scene).spot, to, to.scene, landed));
    },
  };
}

/** Narrow screens: below this stage width the Room scale may be fractional, to fill the width. */
export const NARROW = 600;
/** The scale at which the Room fits `w` x `h`: whole on desktop, fractional (pixelated) under `NARROW`. */
export const fitScale = (w: number, hgt: number) => {
  const k = Math.min(w / ROOM_W, hgt / ROOM_H);
  return Math.max(1, w < NARROW ? k : Math.floor(k));
};
