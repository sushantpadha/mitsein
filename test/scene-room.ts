// A Room for scene tests: made-up state through the real `roomView` and `createScene`, on the stand-in DOM (fake-scene-dom.ts).
import { vi } from "vitest";
import type { DrinkKind } from "../src/drinks";
import { createScene, type SceneHandlers } from "../src/room-scene";
import type { RawEvent, RawRoom, RoomState, RoomTheme } from "../src/room-client";
import { roomView } from "../src/view-model";
import type { FakeEl } from "./fake-scene-dom";

export const START = new Date("2026-03-04T14:00:00").getTime();
export const names = ["ana", "bo", "cy"] as const;
export type Who = (typeof names)[number];

export function sceneRoom({ theme = "lofi" as RoomTheme, handlers = {} as Partial<SceneHandlers>, me = "ana" as Who } = {}) {
  const desks = Object.fromEntries(names.map((n, i) => [i, n]));
  const room: RawRoom = {
    meta: { name: "Test", createdAt: START, joinKey: "", theme },
    desks,
    members: Object.fromEntries(names.map((n, i) => [n, { desk: String(i), joinedAt: START }])),
    mugs: Object.fromEntries(names.map((n) => [n, { level: 6, refilledAt: START }])),
    bottles: Object.fromEntries(names.map((n) => [n, { level: 4, refilledAt: START }])),
    events: {},
    timers: {},
    connections: {},
    dishes: {},
  };
  const profiles = Object.fromEntries(names.map((n) => [n, { name: n, character: { base: "cat", tint: "#f2c48d", head: "", face: "", neck: "" } }]));
  const state = { roomId: "r", room, profiles } as unknown as RoomState;
  const scene = createScene({ onSelect() {}, onDrink() {}, ...handlers });
  const away = new Set<Who>();
  const view = () => {
    const now = Date.now();
    for (const n of names)
      room.connections![n] = away.has(n) ? {} : { tab: { device: "desktop", lastActive: now } };
    return roomView(state, me, now);
  };
  const update = () => scene.update(view(), null, Date.now());
  let events = 0;
  const api = {
    room,
    scene,
    away,
    view,
    update,
    /** Lets `ms` pass, redrawing each second as the Room screen does. */
    async run(ms: number) {
      for (let left = ms; left > 0; left -= 1000) {
        await vi.advanceTimersByTimeAsync(Math.min(1000, left));
        update();
      }
    },
    /** Puts `who` on a Break doing `activity`, or (none) back at their Desk. */
    onBreak(who: Who, activity?: "couch" | "stand" | "arcade") {
      if (!activity) delete room.timers![who];
      else room.timers![who] = { phase: "break", startedAt: Date.now(), endsAt: Date.now() + 600_000, focusMin: 25, breakMin: 10, activity };
      update();
    },
    refill(who: Who, vessel: "mugs" | "bottles", drink?: DrinkKind) {
      room[vessel]![who] = { level: vessel === "mugs" ? 8 : 5, refilledAt: Date.now(), ...(drink && { drink }) };
      update();
    },
    /** Sends a Physical Action, as the Room screen plays one that arrives. */
    send(from: Who, to: Who, kind: string, extra: Partial<{ drink: DrinkKind; dish: string }> = {}) {
      const id = `e${++events}`;
      const e = { type: "physical", from, to, kind, at: Date.now(), ...extra } as RawEvent;
      room.events![id] = e;
      const v = view();
      scene.update(v, null, Date.now());
      scene.physical({ ...e, id }, v, () => Date.now());
    },
    character(who: Who) {
      return (scene.el as unknown as FakeEl).querySelector(`[data-name="character ${who}"]`)!;
    },
    one(selector: string) {
      return (scene.el as unknown as FakeEl).querySelector(selector)!;
    },
    all(selector: string) {
      return (scene.el as unknown as FakeEl).querySelectorAll(selector);
    },
  };
  update();
  return api;
}
