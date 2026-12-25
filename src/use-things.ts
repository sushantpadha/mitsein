// Using a thing (a tap on or near it, or its button by keyboard): walk over and use it, or offer to start a Break there
// first. Standing up and decorating have no thing of their own, and are buttons in Timer.
import { client } from "./client";
import { placeAt } from "./decor";
import { standSpot } from "./desk-layout";
import { landing } from "./places";
import type { Vessel } from "./room-client";
import type { SceneId } from "./layout-registry";
import { allThings, canUse, pickThing, REACH, sceneThings, type Thing, type ThingId } from "./things";
import type { RoomView } from "./view-model";
import { arrival } from "./ways";

type Pt = { x: number; y: number };

export function thingUser(o: {
  roomId: string;
  view(): RoomView | null;
  /** The scene on screen, which taps mean; my Character's own if not said. */
  scene?(): SceneId;
  /** Offers to start a Break at `thing`, by it; `start` takes it up. */
  offer(thing: Thing, start: () => void): void;
  refill: Record<Vessel, () => void>;
  /** The Radio: play, pause and pick a track (on a Break, for everyone listening). On a Break: pick a minigame at the Arcade; kick the Football. */
  radio(): void;
  arcade(): void;
  kick(): void;
  /** Already on the Couch: what those sitting there can do together. */
  couch?(): void;
  /** An animal, a Plot, the Pantry, the Mailbox, the Merchant or the festival: walk there and open it. The Pond's sign: read it. */
  garden?(thing: Thing): void;
  /** The Collection's book: walk there and open it. */
  book?(thing: Thing): void;
  /** The Games table: walk there and open the board. */
  table?(): void;
  /** The Decorations: start decorating, or the picker of one place (walking there first). */
  decorate?(place?: string): void;
  /** The Pond, already fishing: to the line. */
  fish?(): void;
  /** The Campfire, on a Break: walk there and open the pot. */
  cook?(): void;
  /** A thing was used: a walk still waiting to be sent is off. */
  onuse(): void;
}) {
  const warn = (e: unknown) => console.warn("Not there:", e);

  function use(id: ThingId | "stand" | "decorate"): void {
    const view = o.view(), me = view?.members.find((m) => m.isMe);
    if (!me) return;
    const { phase } = me.timer;
    const outside = me.where.scene !== "room";
    const row = allThings().find((t) => t.id === id);
    const can = canUse(row?.when ?? "walk", phase);
    if (can === "no") return;
    o.onuse();
    if (id === "decorate") return o.decorate?.();
    // Each Door and Gate goes its own way, however often it is tapped on the way there.
    if (row?.go) return void (me.where.scene !== row.go && client.walkTo(o.roomId, { scene: row.go, ...arrival(me.where.scene, row.go) }).catch(warn));
    if (row && (row.plot !== undefined || row.animal || row.id === "pantry" || row.id === "mailbox" || row.id === "merchant" || row.id === "festival" || row.id === "sign")) return o.garden?.(row);
    if (!row) {
      // From outside, or with a Place out there, standing means by the Couch again.
      if (phase === "none" || outside || (me.place && me.place.scene !== "room")) void client.walkTo(o.roomId, { scene: "room", ...standSpot(0) }).catch(warn);
      else if (me.activity !== "stand") void client.setBreakActivity(o.roomId, "stand").catch(warn);
      return;
    }
    if (row.refill) return o.refill[row.refill]();
    if (row.id === "book") return o.book?.(row);
    if (row.id === "table") return o.table?.();
    if (row.id === "radio" && phase !== "break") return o.radio();
    if (can === "offer") return offer(row);
    // With no timer only the Desk is left: a Place is all that keeps me from it.
    if (phase === "none") return void (me.place && client.sitDown(o.roomId).catch(warn));
    // From outside I walk in first; the tracks are a tap on the radio once there.
    if (row.activity === "radio" && !outside) return o.radio();
    if (row.activity === "arcade") return o.arcade();
    if (row.activity === "cook") {
      if (me.activity !== "cook") void client.setBreakActivity(o.roomId, "cook").catch(warn);
      return o.cook?.();
    }
    if (row.activity !== me.activity) void client.setBreakActivity(o.roomId, row.activity!).catch(warn);
    else if (row.activity === "football") o.kick();
    else if (row.id === "couch") o.couch?.();
    else if (row.activity === "fish") o.fish?.();
  }

  /** A Decoration place: tapped. Allowed wherever walking is. */
  function place(id?: string) {
    const me = o.view()?.members.find((m) => m.isMe);
    if (!me || canUse("walk", me.timer.phase) === "no") return;
    o.onuse();
    o.decorate?.(id);
  }

  /** Off to a scene, by its Doors and Gates: the Room · Garden · Farm row. */
  function toScene(to: SceneId) {
    const me = o.view()?.members.find((m) => m.isMe);
    if (!me || canUse("walk", me.timer.phase) === "no") return;
    o.onuse();
    if (me.where.scene !== to) void client.walkTo(o.roomId, { scene: to, ...arrival(me.where.scene, to) }).catch(warn);
  }

  function offer(row: Thing) {
    o.offer(row, () => {
      // A timer started elsewhere meanwhile: just use it as things are now.
      if (o.view()?.members.find((m) => m.isMe)?.timer.phase !== "none") return use(row.id);
      client.startBreak(o.roomId, row.activity).then(() => (row.activity === "arcade" ? o.arcade() : row.activity === "cook" && o.cook?.())).catch(warn);
    });
  }

  /** What a tap at `at` (Room px, the scene drawn `k` times size) does: use a thing, or walk there, with its marker. */
  function tap(at: Pt, k: number): { mark?: Pt; run(): void } | null {
    const view = o.view(), me = view?.members.find((m) => m.isMe);
    if (!view || !me) return null;
    const scene = o.scene?.() ?? me.where.scene;
    // The Merchant's trail is only pressed directly, so tapping the grass by it walks there.
    const there = sceneThings[scene].filter((t) => (t.id !== "merchant" || view.merchant.here) && (t.id !== "festival" || !!view.festival));
    const ctx = { desk: me.spot, ball: view.football, animals: Object.fromEntries(view.animals.map((a) => [a.id, a.at])) };
    const thing = pickThing(there, ctx, me.timer.phase, at, REACH / k);
    const on = (t: Thing) => ((b) => at.x >= b.x0 && at.x <= b.x1 && at.y >= b.y0 && at.y <= b.y1)(t.box(ctx));
    // Inside a Decoration place beats a thing merely near, never one the tap is on.
    const decor = canUse("walk", me.timer.phase) === "yes" && !(thing && on(thing)) ? placeAt(view, scene, at) : undefined;
    if (decor) return { run: () => place(decor.id) };
    if (thing) return { run: () => use(thing.id) };
    const to = landing(view, at, scene);
    return to && { mark: to, run: () => void client.walkTo(o.roomId, to).catch(warn) };
  }

  return { use, toScene, tap, place };
}
