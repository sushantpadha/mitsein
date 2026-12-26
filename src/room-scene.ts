// Draws the Room from the view model: the theme's backdrop (backdrops.ts), fixed
// furniture, Desks with their props, chairs, Characters, Mugs, Water Bottles,
// the Football and name tags, as absolutely positioned DOM in a 176x144
// logical area scaled by a whole number. Elements are kept per Member and
// updated in place, so animations survive the once-a-second refresh.
// Stacking: what stands on the floor gets z-index from its feet's y (floorZ).
import { cookSounds } from "./garden/chores";
import type { SoundId } from "./sound-policy";
import { deskParty } from "./birthday-view";
import { proto, protoBackdrops, protoOutfit, protoProps } from "./regent-prototype";
import { backdrops } from "./backdrops";
import { onCouch } from "./couch";
import { cuddleEls } from "./couch-art";
import { deskDish } from "./dish-view";
import { accessoryArt, bases, blushSprite, deskProps, furniture, icons, motionArt, profileArt, profiles, sideAccessoryArt, spriteSize, gameBadges, type AccessoryPlace } from "./assets";
import { startsNow, type Motion } from "./motion";
import { afterWalk } from "./walk-end";
import { physical } from "./member/gestures";
import { bite, play, rest, sip } from "./member/motions";
import { goalKey, memberRunner, type Pt, type Runner, type Stage } from "./member/runner";
import { endAsk, refillTrip, startAsk, startRefill } from "./member/trips";
import { actionIcon, bottleSprite, mugSprite, named, place, reducedMotion, replay, setBottle, setMug, sprite, stand } from "./scene-sprites";
import { COUCH, DESK_H, DESK_W, footballFloor, iso, kickTarget, propPlaces, REFILL_MACHINE, ROOM_H, ROOM_W, roll, ARCADE, WATER_STATION, floorZ, footballZ, GAMES_TABLE, DESK_SIGN, RADIO, BOOK, TALL_PLANT_LEFT, TALL_PLANT_RIGHT } from "./desk-layout";
import { signText } from "./working-on";
import { glowCopies } from "./glow-copy";
import { glowOn, glows, onGlow, vivid } from "./things-look";
import { h, svg } from "./dom";
import { atArcade } from "./timers";
import { tableMark } from "./table/mark";
import { radioFor, trackLabel } from "./radio";
import { lightPhase } from "./lighting";
import { rooftopVisits } from "./rooftop";
import { applyLighting, memberColor, memberStyle } from "./theme";
import { paintWeather } from "./weather-view";
import { drinkInfo } from "./drinks";
import { chosen, type Surface } from "./physical-walk";
import { hearable } from "./farm/calls";
import { FARM_GATE, GARDEN_GATE } from "./farm/layout";
import { GARDEN_DOOR, ROOM_DOOR } from "./garden/layout";
import type { SceneId } from "./layout-registry";
import { allThings, canUse, type ThingId } from "./things";
import { sceneNames, wayOut } from "./ways";
import { incursion, RITUAL_TURNS } from "./incursion";
import { court, gild, throne, visor } from "./iron-court";
import type { Character, RoomTheme, Vessel } from "./room-client";
import type { EventView, MemberView, RoomView } from "./view-model";

export { ROOM_H, ROOM_W };
export { themePicture } from "./backdrops";
export { WALKUP_MS } from "./member/gestures";
export { actionIcon, bottleSprite, mugSprite, setBottle, setMug } from "./scene-sprites";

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
  const regent = import.meta.env.DEV ? proto() : undefined;
  if (regent) {
    for (const item of protoOutfit(regent, base)) wear(item);
  } else if (mask) layer("visor", mask === "gold" ? gild(visor(base)) : visor(base));
  else for (const place of places) wear(c && accessoryArt(place, c[place], base));
  // The same Accessories side-on, shown only on the giver's profile (see style.css).
  if (mask) layer("side-acc", mask === "gold" ? gild(visor(base, true)) : visor(base, true));
  else for (const place of places) wear(c && sideAccessoryArt(place, c[place], base), "side-acc");
  // The giver's lips and paws reach over the receiver, so they go on top.
  layer("lips", profileArt.lips);
  layer("hug-paws", profileArt.hugPaws);
  return el;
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

/** Paws move in short bursts: every PAW_SLOT_MS each Character's paws either bob or rest, bobbing with chance PAW_BURST. Tunable. */
const PAW_SLOT_MS = 500;
const PAW_BURST = 0.25;

/** Puts a Desk sprite at its (u, v) place inside the Desk box. */
export const onDesk = (el: HTMLElement, markup: string, [u, v]: readonly [number, number]) => {
  const p = iso(u, v), { w, h: hh } = spriteSize(markup);
  place(el, Math.round(p.x - w / 2), Math.round(p.y - hh + 2), 10 + v);
  return el;
};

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
const fishingWords = { idle: "fishing", wait: "fishing, waiting for a bite", bite: "fishing, a bite", catch: "holding up a catch" };

function backdropOf(theme: RoomTheme) {
  const regent = import.meta.env.DEV ? proto() : undefined;
  if (!regent) return backdrops[theme]();
  const [left, right] = protoProps[regent];
  return [
    ...protoBackdrops[regent](),
    named(stand(left.svg, TALL_PLANT_LEFT.x, TALL_PLANT_LEFT.y), left.name),
    named(stand(right.svg, TALL_PLANT_RIGHT.x, TALL_PLANT_RIGHT.y), right.name),
  ];
}

export function createScene(handlers: SceneHandlers) {
  const el = h("div", { class: `scene${vivid() ? " vivid" : ""}${glowOn() ? " glow" : ""}`, role: "group" });
  // The switch in Settings (also in the Pop out window) works at once.
  const copies = glowCopies(el);
  const showGlow = () => (el.classList.toggle("glow", glowOn()), copies.sync(glowOn()));
  const stopGlow = onGlow(showGlow);
  const parts = new Map<string, Runner>();
  let last: RoomView | undefined;
  const stage: Stage = {
    el,
    handlers,
    view: () => last,
    runner: (uid) => parts.get(uid),
    shown: () => shown(),
    load: (scene) => load(scene),
    follow: () => follow(),
    isMine: (p) => p === parts.get(mine),
    pop: (kind, to, type, scene) => pop(kind, to, type, scene),
    gestures: new Set(),
    shownFull: new Set(),
  };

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
    const walking = sitters.find((m) => parts.get(m.uid)?.walkTimer !== undefined);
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
  let bgEls = backdropOf(theme);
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
  function arrived(uid: string | undefined, then: (p: Runner | undefined) => void) {
    // After this update has set them walking, and as the walk ends.
    afterWalk(uid ?? "", () => !!uid && parts.get(uid)?.walkTimer !== undefined, () => then(uid ? parts.get(uid) : undefined));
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
        p.paint();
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

  function partsFor(m: MemberView): Runner {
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
    p = memberRunner(stage, {
      uid: m.uid, desk, sign, party, dish, deskTop, chair, character, sprite: h("span"), tag, badge, badgeKey: "", mug, bottle, marshmallow, paws, held, inPaw: carry,
      deskKey: "", spriteKey: "", pose: "desk", face: "front", state: "", act: "", phys: false, pos: m.spot.atDesk,
      walking: false, stride: 0, fading: false, seen: false, awayMs: 0, scene: "room", rod,
    });
    character.dataset.in = "room";
    character.prepend(p.sprite);
    for (const e of [chair, character]) e.style.setProperty("--member", memberColor(m.desk));
    el.append(desk, sign, chair, character, held, paws);
    parts.set(m.uid, p);
    return p;
  }

  const at = (s: Pt) => ({ left: `${s.x + 8}px`, top: `${s.y + 2}px` });
  /** An icon popping up and fading over a Character at `to`. */
  function pop(kind: string, to: Pt, type = "action", scene: SceneId = "room") {
    const p = h("span", { class: `pop ${type}`, style: at(to), "data-in": scene, "aria-hidden": "true" }, actionIcon(kind));
    el.append(p);
    setTimeout(() => p.remove(), 1200);
  }

  // Bursts: paused paws hold their pose, so the next burst picks up mid-bob.
  const pawBursts = window.setInterval(() => {
    for (const p of parts.values()) p.paws.classList.toggle("rest", Math.random() >= PAW_BURST);
  }, PAW_SLOT_MS);

  return {
    el,
    /** Starts my Mug refill trip, from wherever I am: false if I'm not in the scene, or mid trip or Physical Action. */
    startRefill: (uid: string) => startRefill(stage, uid),
    /** On a refill trip or in a Physical Action: a plain walk can be cut short, these can't. */
    occupied: (uid: string) => !!parts.get(uid)?.occupied(),
    /** Kicks the Football, if my Break Activity is Football. */
    kick,
    /**
     * My Fill Mug for `to`: my Character walks to their Desk, picks up their Mug, carries it to the coffee machine and asks
     * there which Drink; `ask` gets a cancel that carries the Mug back and sends them home. Once chosen, call endAsk and send
     * the Fill. True if the walk starts (else the caller asks without one).
     */
    startAsk: (uid: string, to: string, ask: (cancel: () => void) => void) => startAsk(stage, uid, to, ask),
    /**
     * The Drink is chosen and the Fill is being sent: held busy at the machine, Mug in paw, until its walk takes over. With no
     * Fill in 15 s, or after cancelAsk, the Mug goes back and they walk home.
     */
    endAsk(uid: string) {
      const p = parts.get(uid);
      if (p) endAsk(p);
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
        bgEls = backdropOf(theme);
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
            p.setScene(w.scene);
            p.put(w.at);
            p.face = w.face;
            p.paint();
          } else {
            p.trip?.();
            p.goTo(w);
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
          } else refillTrip(stage, p, m, view, mugNew ? "mug" : "bottle", (mugNew ? mugAt : bottleAt)!);
        }

        // Working motions while seated and awake. Walking (or any busy state) stops them at once; they restart at Typing.
        p.paws.style.color = m.character?.tint ?? "#f2c48d";
        p.character.style.setProperty("--paw", m.character?.tint ?? "#f2c48d");
        const seated = p.pose === "desk" && !p.busy() && m.presence === "online";
        const dropped = (["mug", "bottle"] as const).find((k) => p.sips && m[k].sips < p.sips[k] && p.motion !== k);
        p.sips = { mug: m.mug.sips, bottle: m.bottle.sips };
        // A Dish on its way shows once put down.
        const coming = m.presence !== "away" && view.events.some((e) => e.type === "physical" && e.kind === "serve" && e.to === m.uid && e.at === m.dish?.at && !stage.shownFull.has(e.id) && now - e.at < FILL_HOLD_MAX);
        p.dish.update(m, coming);
        const bites = m.dish?.bites ?? 0;
        const bitten = p.bites !== undefined && bites < p.bites && p.motion !== "dish";
        p.bites = bites;
        if (!seated) rest(p, m);
        else if (dropped) play(stage, p, m.uid, dropped);
        else if (bitten) play(stage, p, m.uid, "dish");
        else if (!p.motion) play(stage, p, m.uid, "typing");
        // After the motion, which starts from the plate as it was.
        p.meal = m.dish && { kind: m.dish.kind, bites: m.dish.bites };
        p.dish.label(m, !!p.motion);

        p.state = `presence-${m.presence}${m.timer.phase === "break" ? " on-break" : ""}${m.isMe ? " me" : ""}${selected === m.uid ? " selected" : ""}`;
        p.paint();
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
          m.presence !== "away" && view.events.some((e) => e.type === "physical" && e.kind === kind && e.to === m.uid && !stage.shownFull.has(e.id) && now - e.at < FILL_HOLD_MAX);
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
        p.stop();
        p.trip?.();
        parts.delete(uid);
      }
      if (Object.keys(view.decor).length || Object.keys(view.deskDecor).length) loadDecor();
      drawDecor(view);
      drawCuddle();
      dress(view);
      for (const check of stage.gestures) check(view);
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
    /** The scene is going: stops its timers and stops listening for the glow switch. */
    dispose() {
      clearInterval(pawBursts);
      for (const p of parts.values()) p.stop();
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
      if (motion === "dish" && p.motion !== "dish" && !p.dish.el.hidden) bite(stage, p, uid);
      else if (m && (motion === "mug" || motion === "bottle") && startsNow(p.motion, motion, m.isMe, m[motion].sips)) sip(stage, p, uid, motion);
      else p.queued = motion;
    },
    busy: (uid: string) => !!parts.get(uid)?.busy(),
    /** True while this Member's Character is walking (or fading, under reduced motion) somewhere. */
    walking(uid: string) {
      return parts.get(uid)?.walkTimer !== undefined;
    },
    /** For the dev Effects viewer: replays a one-shot body motion. */
    oneShot(uid: string, cls: "drinking" | "tilting") {
      const p = parts.get(uid);
      if (p) replay(p.sprite, cls);
    },
    /** For the dev Effects viewer: holds the blush on or off. */
    blush(uid: string, on: boolean) {
      const p = parts.get(uid);
      if (p) ((p.act = on ? "blushing" : ""), p.paint());
    },
    /** Plays a Physical Action from its event's `at` (member/gestures.ts). */
    physical: (e: EventView, view: RoomView, now: () => number) => physical(stage, e, view, now),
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
