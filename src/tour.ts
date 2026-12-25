// The first-time welcome and walkthroughs: what has been seen, who is new, and when one starts by itself. The words and
// steps are in content/tour.ts and the drawing in tour-ui.ts (a lazy chunk). Pure but for the storage passed in.
//
// What was seen is kept on this device, under the person's uid (not the Room's), so a second Room doesn't start over.
// The trade-off: a second device shows the welcome again, since nothing goes in the database.
import type { Popup, Popups } from "./popup";
import type { SceneId } from "./layout-registry";
import type { BreakActivity, Timer } from "./timers";
import { controls, type Control, type TourTarget } from "./content/tour";
import type { Look } from "./look";
import type { Character } from "./room-client";
import { allThings } from "./things";
import { wayOut } from "./ways";

export interface Seen {
  /** "guided" once they chose the tour; anything else, or no record, means no walkthrough starts by itself. */
  mode: "guided" | "self";
  /** The guide sections whose walkthrough has been shown. */
  done: string[];
}
const key = (uid: string) => `mitsein:tour:${uid}`;
export const loadSeen = (get: (k: string) => string | null, uid: string): Seen | undefined => {
  try {
    const v = JSON.parse(get(key(uid)) ?? "null");
    return v && (v.mode === "guided" || v.mode === "self") && Array.isArray(v.done) ? { mode: v.mode, done: v.done.filter((x: unknown) => typeof x === "string") } : undefined;
  } catch {
    return undefined;
  }
};
export const saveSeen = (set: (k: string, v: string) => void, uid: string, s: Seen) => set(key(uid), JSON.stringify(s));

/** Someone who joined this Room more than this long ago is not new, whatever this device knows. */
export const NEW_FOR = 60 * 60_000;
/**
 * Whether to welcome someone: they joined this Room within the last hour (`joinedAt`, the server's clock) and haven't been
 * welcomed on this device. It asks about the person, not the browser: two people can share one. Someone who used Mitsein
 * before the welcome existed sees it once, if they join another Room.
 */
export const isNewcomer = (o: { seen?: Seen; joinedAt?: number; now: number }) => !o.seen && o.joinedAt !== undefined && o.now - o.joinedAt < NEW_FOR;

/** Where I am and what is going on, as far as a walkthrough's cue cares. */
export interface Here {
  scene: SceneId;
  phase: Timer["phase"];
  activity?: BreakActivity;
  others: number;
  merchant: boolean;
  festival: boolean;
  found: boolean;
}
/** When each section's walkthrough starts by itself: the first time someone gets there. Sections with no cue are only started from "?". */
export const cues: Record<string, (h: Here) => boolean> = {
  "Small gestures": (h) => h.scene === "room" && h.others > 0,
  "Breaks and minigames": (h) => h.phase === "break" && ["couch", "football", "arcade", "radio"].includes(h.activity ?? ""),
  Growing: (h) => h.scene === "garden",
  "The Farm": (h) => h.scene === "farm",
  Fishing: (h) => h.phase === "break" && h.activity === "fish",
  Cooking: (h) => h.phase === "break" && h.activity === "cook",
  Letters: (h) => h.scene === "garden",
  "The Merchant and Decorations": (h) => h.scene === "garden" && h.merchant,
  "Seasons and festivals": (h) => h.scene === "garden" && h.festival,
  "The Collection": (h) => h.scene === "room" && h.found,
};
/** The walkthrough to start by itself now, if any: never in a Focus, only for someone who chose the tour, the first cue in the guide's order. */
export const due = (seen: Seen | undefined, h: Here, order: string[]) =>
  seen?.mode === "guided" && h.phase !== "focus" ? order.find((t) => !seen.done.includes(t) && cues[t]?.(h)) : undefined;

/** Whether the menu of activities, asked for at the end of the basics, may show now: not in a Focus, and over nothing else. */
export const menuDue = (o: { waiting: boolean; phase?: Timer["phase"]; calm: boolean }) => o.waiting && o.phase !== "focus" && o.calm;

/** The Room screen's hooks. */
export interface TourOptions {
  uid: string;
  popups: Popups;
  /** Storage that fails quietly. */
  storage: { get(k: string): string | null; set(k: string, v: string): void; };
  /** The server time I joined this Room, and the Room's clock. */
  joinedAt(): number | undefined;
  now(): number;
  /** Nothing else is up: no popup, no sheet, no game or fishing screen. */
  calm(): boolean;
  here(): Here | null | undefined;
  /** The element to point at, or null if it isn't there. */
  target(id: TourTarget): HTMLElement | null;
  /** The look to pick before the welcome, if my Character is still the one everybody gets. */
  look?(): (Look & { wear(c: Character): void }) | undefined;
  /** Nobody else is in the Room. */
  alone(): boolean;
  closed(): boolean;
  /** The menu's "Try it out": walks to an activity (or a game of the Arcade) and uses it, as a tap would. */
  tryIt(id: string): void;
}

/**
 * The tour of one visit to the Room screen. Call `see()` on every refresh. At most one thing starts by itself per visit; a
 * start from "?" (`start`) is always allowed. Sandbox scenes stay quiet unless one asks (see `tourDev`).
 */
export function createTour(o: TourOptions) {
  let seen = loadSeen(o.storage.get, o.uid);
  let ticks = 0;
  let shownThisVisit = false;
  let loading = false;
  /** The basics ended with "What else is there?", and the menu waits for a calm moment. */
  let menuWaits = false;
  /** The tour's popup, and whether it was asked for in a Focus. */
  let up: Popup | undefined, inFocus = false;
  let ui: Promise<typeof import("./tour-ui")> | undefined;
  const lazy = () => (ui ??= import("./tour-ui"));
  const save = (s: Seen) => saveSeen(o.storage.set, o.uid, (seen = s));
  const ctl = () => ({
    popups: o.popups,
    target: o.target,
    alone: o.alone,
    opened: (p: Popup) => void (up = p),
    guided: () => save({ mode: "guided", done: seen?.done ?? [] }),
    later: () => void (menuWaits = true),
    tryIt: o.tryIt,
    done: (title: string) => !seen?.done.includes(title) && save({ mode: seen?.mode ?? "self", done: [...(seen?.done ?? []), title] }),
  });
  async function run(f: (m: typeof import("./tour-ui")) => void) {
    loading = true;
    try {
      const m = await lazy();
      if (!o.closed()) f(m);
    } catch (e) {
      console.warn("The tour didn't load:", e);
    } finally {
      loading = false;
    }
  }
  const quiet = () => import.meta.env.DEV && !tourDev.on && new URLSearchParams(location.search).has("sandbox");

  return {
    /** Called on every refresh: starts the welcome, or a walkthrough, when one is due. */
    see() {
      // A Focus closes whatever the tour has up, unless it was asked for in that Focus.
      const focusing = o.here()?.phase === "focus";
      if (!focusing) inFocus = false;
      else if (up && !inFocus) up.close();
      if (focusing && !inFocus) up = undefined;
      if (quiet() || loading || o.closed()) return;
      const here = o.here();
      if (menuDue({ waiting: menuWaits, phase: here?.phase, calm: !!here && o.calm() })) {
        menuWaits = false;
        return void run((m) => {
          if (!o.calm()) return void (menuWaits = true);
          shownThisVisit = true;
          m.menu(ctl());
        });
      }
      if (shownThisVisit || ++ticks < 2) return;
      if (!here || !o.calm()) return;
      if (isNewcomer({ seen, joinedAt: o.joinedAt(), now: o.now() })) {
        return void run((m) => {
          // Something else may have opened while it loaded: then it waits for that to close.
          if (shownThisVisit || !o.calm()) return;
          shownThisVisit = true;
          // Recorded as shown at once: closing it any way means "I'll look around myself".
          save({ mode: "self", done: [] });
          m.welcome({ ...ctl(), look: o.look?.() });
        });
      }
      if (seen?.mode !== "guided") return;
      void import("./content/guide").then((g) => {
        const title = due(seen, here, g.quests.map((q) => q.title));
        if (!title || shownThisVisit || loading || o.closed() || !o.calm()) return;
        void run((m) => {
          if (shownThisVisit || !o.calm()) return;
          shownThisVisit = true;
          m.walk(ctl(), title);
        });
      });
    },
    /** From "?": the menu of activities, whenever. */
    menu() {
      inFocus = o.here()?.phase === "focus";
      shownThisVisit = true;
      return run((m) => m.menu(ctl()));
    },
    /** From "?": the welcome and the basics (`null`), or one section's walkthrough. Never counts as the visit's. */
    start(title: string | null) {
      inFocus = o.here()?.phase === "focus";
      shownThisVisit = true;
      return run((m) => (title === null ? m.welcome(ctl()) : m.walk(ctl(), title)));
    },
  };
}

/** Dev only: a sandbox scene that shows the tour turns this on; the others never start it by themselves. */
export const tourDev = { on: false };

/**
 * The element a step points at. A thing in another scene, or one that isn't out (the Merchant away), points at the way there
 * instead, as the popups on a thing do; a control that isn't there gives null.
 */
export function pointAt(scene: HTMLElement, shown: SceneId, ui: Record<Control, HTMLElement | null>, id: TourTarget): HTMLElement | null {
  if ((controls as readonly string[]).includes(id)) {
    const el = ui[id as Control];
    return el?.getClientRects().length ? el : null;
  }
  const thing = allThings().find((t) => t.id === id);
  if (!thing) return null;
  const at = (i: string) => scene.querySelector<HTMLElement>(`[data-thing="${i}"]`);
  const el = at(id);
  if (el?.getClientRects().length) return el;
  const way = thing.scene === shown ? null : at(wayOut(shown, thing.scene).thing);
  return way?.getClientRects().length ? way : null;
}
