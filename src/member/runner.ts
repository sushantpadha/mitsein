// One Member's Character on the scene: its elements, how it stands, the timers its choreography waits on, and how it
// walks. The scripts beside this file run on it: desk motions, trips to the machines, and what two Members do together.
// Walking, and everything else that takes time, is timed with `after` and `every`, so all of it belongs to the Member.
import type { deskParty } from "../birthday-view";
import { characterZ, COUCH, lowRoute, route, type Box } from "../desk-layout";
import { drinkInfo, type DrinkKind } from "../drinks";
import type { deskDish } from "../dish-view";
import type { SceneId } from "../layout-registry";
import { WALK_STEP, type Motion } from "../motion";
import { across, floorOf, footfall, frames, type From, type Leg } from "../physical-walk";
import { roomFloor, type Where } from "../places";
import type { Vessel } from "../room-client";
import type { SceneHandlers } from "../room-scene";
import { bottleSprite, mugSprite, place, reducedMotion, replay, setLevel } from "../scene-sprites";
import type { MemberView, RoomView } from "../view-model";
import { walkEnded } from "../walk-end";

export type Pt = { x: number; y: number };
export type Cancel = () => void;

/** Timers that end together. Each call returns what cancels that one; after `stop`, nothing more is scheduled. */
function timerSet() {
  const live = new Set<Cancel>();
  let stopped = false;
  const keep = (cancel: Cancel) => (live.add(cancel), cancel);
  return {
    after(ms: number, f: () => void): Cancel {
      if (stopped) return () => {};
      const t = setTimeout(() => (live.delete(cancel), f()), ms);
      const cancel = keep(() => (clearTimeout(t), void live.delete(cancel)));
      return cancel;
    },
    every(ms: number, f: () => void): Cancel {
      if (stopped) return () => {};
      const t = setInterval(f, ms);
      const cancel = keep(() => (clearInterval(t), void live.delete(cancel)));
      return cancel;
    },
    stop() {
      stopped = true;
      for (const cancel of [...live]) cancel();
    },
  };
}

export type Pose = "desk" | "couch" | "stand" | "play" | "fish" | "cook";
export interface Parts {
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
  inPaw: HTMLElement;
  /** The colour of the drink in the paw on a trip: the old one until it is poured at the machine. */
  tripColor?: string;
  /** At the machine, waiting for the Drink choice: called with the refill's time and Drink once it is made. */
  choose?: (seed: number, drink: DrinkKind) => void;
  /** On the way to the Desk for this drink: until it is picked up, the Desk shows it as it was. */
  fetching?: Vessel;
  /** Cancels my own refill trip under way. */
  trip?: () => void;
  /** My Fill Mug ask for `to`, carrying their Mug at `level`; `held` once the Drink is chosen, until the Fill's walk takes over. `home` takes the Mug back. */
  ask?: { to: string; level: number; held?: boolean; timer?: Cancel; home: () => void };
  /** Giving or getting a Kiss or Hug. */
  phys: boolean;
  /** Side-on at the Desk, writing in the notebook. */
  writing?: boolean;
  pos: Pt;
  /** Cancels the running walk, or the pause in the middle of a trip; set while one is under way. */
  walkTimer?: Cancel;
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
  motionTimer?: Cancel;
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

/** What a Character needs of the scene it stands in. */
export interface Stage {
  el: HTMLElement;
  handlers: SceneHandlers;
  /** The view last drawn. */
  view(): RoomView | undefined;
  runner(uid: string): Runner | undefined;
  /** The scene on screen. */
  shown(): SceneId;
  /** Fetches the drawing of a scene about to be walked into. */
  load(scene: SceneId): void;
  /** Shows the scene my Character is in. */
  follow(): void;
  isMine(p: Runner): boolean;
  /** An icon popping up and fading at `to`. */
  pop(kind: string, to: Pt, type?: string, scene?: SceneId): void;
  /** Each Kiss, Hug or Fill under way: ends early if the view no longer allows it. */
  gestures: Set<(view: RoomView) => void>;
  /** Fills whose drink shows full: put down, or never walked (Away receiver, too late, someone busy). */
  shownFull: Set<string>;
}

export interface Runner extends Parts {
  after(ms: number, f: () => void): Cancel;
  every(ms: number, f: () => void): Cancel;
  /** Its Member has left, or the scene is going: cancels all its timers, for good. */
  stop(): void;
  paint(): void;
  put(at: Pt): void;
  setScene(scene: SceneId): void;
  /** Ends any walk where it is and stands at `at` in `scene`, facing `face`. */
  snap(at: Pt, face: Parts["face"], scene: SceneId): void;
  /** Walks along `waypoints` a few px per frame (or fades there), by the Door or Gate where one says, then calls `then`. */
  walk(waypoints: Leg[], then?: () => void, step?: number): void;
  /**
   * Walks from wherever it now shows to where its Member is, at `step` px a frame. Between the usual spots it keeps the
   * tuned route; to or from a Place it finds its way, `tuned` (if given) being the route used to a Desk otherwise.
   */
  goTo(w: Where, step?: number | ((path: Leg[]) => number), then?: () => void, tuned?: () => Pt[]): void;
  /** The trip home after a Kiss, Hug or Fill: a new destination waits until they're there. */
  goHome(w: Where, step: number | ((path: Leg[]) => number), tuned: () => Pt[]): void;
  /** From wherever it is back to where its Member is now: their Desk, past `mid` (see lowRoute), or elsewhere. `arrived` runs before it faces that way, `then` after. */
  walkHome(m: MemberView, floor: ReturnType<typeof floorOf>, mid: (b: Box) => number, arrived: () => void, then?: () => void): void;
  /** As a walk starts: mid walk, it isn't on the Couch. */
  from(): From;
  /** A walk from wherever it shows to `at` in `scene`, round the furniture. */
  toward(at: Pt, scene?: SceneId, couch?: boolean, offCouch?: boolean): Leg[];
  /** Puts a copy of a drink at `level` in its paw (null empties it), with an optional one-shot class (wiping, capping, to-mouth). */
  carry(drink: Vessel, level: number | null, cls?: string): void;
  /** Walking, on a refill trip or in a Physical Action: no working motion, and no new Physical Action. */
  busy(): boolean;
  /** On a refill trip or an ask, or in a Physical Action: a plain walk can be cut short, these can't. */
  occupied(): boolean;
}

export const goalKey = (w: Where) => `${w.scene} ${w.pose} ${w.at.x},${w.at.y} ${w.placed}`;
export const floorNow = (view: RoomView) => roomFloor(view.members.length, view.theme);

export function memberRunner(stage: Stage, parts: Parts): Runner {
  const timers = timerSet();
  const p: Runner = {
    ...parts,
    after: timers.after,
    every: timers.every,
    stop() {
      timers.stop();
      // Whoever waits for the walk to end is let go.
      p.walkTimer = p.motionTimer = undefined;
      p.walking = false;
    },
    paint() {
      const pose = p.walking ? "walk" : p.pose;
      p.character.className = `character-btn pose-${pose} face-${p.face}${p.fading ? " fading" : ""} ${p.state} ${p.act}`;
    },
    put(at) {
    p.pos = at;
    // Finding its way past the back of the Couch, it goes behind it, as the Couch draws in front of whoever is there.
    const behind = p.scene === "room" && p.free && p.pose !== "couch" && p.where?.pose !== "couch" && at.y + 16 < COUCH.feet && at.x + 15 > COUCH.x && at.x + 1 < COUCH.x + COUCH.w;
    place(p.character, at.x, at.y, behind ? Math.min(characterZ(at), COUCH.feet - 1) : characterZ(at));
    },
    setScene(scene) {
      p.scene = p.character.dataset.in = scene;
      stage.follow();
    },
    snap(at, face, scene) {
      p.walkTimer?.();
      p.walkTimer = undefined;
      p.walking = p.fading = false;
      p.setScene(scene);
      p.put(at);
      p.face = face;
      p.paint();
    },
    walk(waypoints, then, step = WALK_STEP) {
      p.walkTimer?.();
      p.walkTimer = undefined;
      const end = waypoints[waypoints.length - 1];
      const trail = frames(waypoints, step);
      const goal = [...waypoints].reverse().find((q) => q.scene)?.scene;
      if (goal) stage.load(goal);
      const isAtDesk = (at: Pt) => !!p.atDesk && at.x === p.atDesk.x && at.y === p.atDesk.y;
      const arrive = () => {
        p.walkTimer = undefined;
        p.walking = p.fading = false;
        if (goal) p.setScene(goal);
        p.put(end);
        p.paint();
        if (trail.length && isAtDesk(end)) replay(p.sprite, "tilting");
        then?.();
        walkEnded(p.uid);
      };
      if (trail.length && isAtDesk(p.pos)) replay(p.sprite, "tilting");
      if (!trail.length) return arrive();
      if (reducedMotion()) {
        p.fading = true;
        p.paint();
        p.walkTimer = p.after(400, arrive);
        return;
      }
      // A walk that replaces one under way keeps its step.
      if (!p.walking) p.stride = 0;
      p.walking = true;
      let i = 0;
      p.walkTimer = p.every(60, () => {
        const f = trail[i++];
        if (f.x !== p.pos.x && !f.scene) p.face = f.x < p.pos.x ? "left" : "right";
        if (i >= trail.length) {
          p.walkTimer?.();
          return arrive();
        }
        p.fading = !!f.fade;
        if (f.scene && f.scene !== p.scene) p.setScene(f.scene);
        const step = footfall(p.stride++, p.pos, f, p.scene);
        if (step && stage.isMine(p)) stage.handlers.onStep?.(step);
        p.put(f);
        p.paint();
      });
    },
    goTo(w, step, then, tuned) {
      const fromDesk = p.pose === "desk" || w.pose === "desk";
      // The tuned routes are the Room's: outside every walk finds its way.
      const free = w.placed || !!p.free || p.scene !== w.scene || w.scene !== "room";
      const legs = !free && tuned ? tuned() : !free ? route(p.pos, w.at, fromDesk ? p.atDesk : undefined) : p.toward(w.at, w.scene, w.pose === "couch");
      p.goal = goalKey(w);
      p.pose = w.pose;
      p.free = free;
      p.walk(legs, () => {
        p.free = w.placed;
        p.face = w.face;
        p.paint();
        then?.();
      }, typeof step === "function" ? step(legs) : step);
    },
    goHome(w, step, tuned) {
      p.goTo(w, step, () => ((p.phys = p.giving = false), p.paint()), tuned);
    },
    walkHome(m, floor, mid, arrived, then) {
      const w = p.where ?? m.where;
      const { placed, at, face, pose } = w;
      const inside = p.scene === "room" && w.scene === "room";
      const legs =
        inside && !placed && pose === "desk" ? lowRoute(p.pos, at, floor.all, mid, floor.without(m.uid)) : p.toward(at, w.scene, pose === "couch", false);
      p.walk(legs, () => {
        arrived();
        (p.pose = pose), (p.free = placed), (p.goal = goalKey(w));
        p.face = face;
        p.paint();
        then?.();
      }, WALK_STEP);
    },
    from: () => ({ pos: p.pos, pose: p.walkTimer === undefined ? p.pose : "stand", free: !!p.free, scene: p.scene }),
    toward: (at, scene = "room", couch = false, offCouch = p.from().pose === "couch") =>
      across({ at: p.pos, scene: p.scene, couch: offCouch }, { at, scene, couch }, floorNow(stage.view()!)),
    busy: () => p.walking || p.walkTimer !== undefined || p.phys || !!p.trip,
    occupied: () => p.phys || !!p.trip || !!p.ask,
    carry(drink, level, cls = "") {
      if (level === null) return p.inPaw.replaceChildren();
      const s = drink === "mug" ? mugSprite() : bottleSprite();
      setLevel(s, level);
      p.inPaw.replaceChildren(s);
      p.inPaw.className = `carry carry-${drink} ${cls}`;
      p.inPaw.style.setProperty("--drink", p.tripColor ?? drinkInfo.coffee.color);
    },
  };
  return p;
}
