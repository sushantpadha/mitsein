// Using a thing (a tap on or near it, or the "Go to" list): walk over and use it, or offer to start a Break there first.
import { client } from "./client";
import { placeAt } from "./decor";
import { standSpot } from "./desk-layout";
import { landing } from "./places";
import type { Vessel } from "./room-client";
import type { SceneId } from "./layout-registry";
import { allThings, canUse, goTo, leadsTo, pickThing, REACH, sceneThings, type GoId, type Thing, type ThingId } from "./things";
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
  /** The Football, taken up: its popup, with the penalty shootout in it. */
  football?(): void;
  /** The penalty shootout's screen: take up the Football and open it. */
  shootout?(): void;
  /** An animal, a Plot, the Pantry, the Mailbox, the Merchant or the festival: walk there and open it. The Pond's sign: read it. */
  garden?(thing: Thing): void;
  /** The Collection's book: walk there and open it. */
  book?(thing: Thing): void;
  /** The Decorations: the list of every place, or the picker of one (walking there first). */
  decorate?(place?: string): void;
  /** The Pond, already fishing: to the line. */
  fish?(): void;
  /** The Campfire, on a Break: walk there and open the pot. */
  cook?(): void;
  /** A thing was used: a walk still waiting to be sent is off. */
  onuse(): void;
}) {
  const warn = (e: unknown) => console.warn("Not there:", e);

  function use(id: GoId | ThingId): void {
    const view = o.view(), me = view?.members.find((m) => m.isMe);
    if (!me) return;
    const { phase } = me.timer;
    const outside = me.where.scene !== "room";
    const row = allThings().find((t) => t.id === id);
    const can = canUse((row ?? goTo.find((g) => g.id === id)!).when, phase);
    if (can === "no") return;
    o.onuse();
    if (id === "decorate") return o.decorate?.();
    if (id === "shootout") {
      // With no timer it offers a Break at the Football first, and opens the shootout once it has begun.
      const ball = allThings().find((t) => t.id === "football")!;
      return can === "offer" ? o.offer(ball, () => void client.startBreak(o.roomId, "football").then(() => o.shootout?.()).catch(warn)) : o.shootout?.();
    }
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
    if (row.activity !== me.activity) void client.setBreakActivity(o.roomId, row.activity!).then(() => row.activity === "football" && o.football?.()).catch(warn);
    else if (row.activity === "football") o.kick();
    else if (row.activity === "fish") o.fish?.();
  }

  /** A Decoration place: tapped, or picked from the list. Allowed wherever walking is. */
  function place(id?: string) {
    const me = o.view()?.members.find((m) => m.isMe);
    if (!me || canUse("walk", me.timer.phase) === "no") return;
    o.onuse();
    o.decorate?.(id);
  }

  /** A "Go to" button. Its Door and Gate rows mean what they are named for on the scene on screen, until the view changes. */
  function go(id: GoId) {
    if (id !== "door" && id !== "gate") return use(id);
    const me = o.view()?.members.find((m) => m.isMe);
    if (!me || canUse("walk", me.timer.phase) === "no") return;
    const to = leadsTo(id, o.scene?.() ?? me.where.scene);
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

  return { use, go, tap, place };
}
