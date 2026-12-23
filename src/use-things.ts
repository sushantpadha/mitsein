// Using a thing (a tap on or near it, or the "Go to" list): walk over and use it, or offer to start a Break there first.
import { client } from "./client";
import { standSpot } from "./desk-layout";
import { landing } from "./places";
import type { Vessel } from "./room-client";
import { canUse, goTo, pickThing, REACH, roomThings, type GoId, type Thing } from "./things";
import type { RoomView } from "./view-model";

type Pt = { x: number; y: number };

export function thingUser(o: {
  roomId: string;
  view(): RoomView | null;
  /** Offers to start a Break at `thing`, by it; `start` takes it up. */
  offer(thing: Thing, start: () => void): void;
  refill: Record<Vessel, () => void>;
  /** On a Break: listen to the Radio and pick a track; go to the Arcade and pick a minigame; kick the Football. */
  radio(): void;
  arcade(): void;
  kick(): void;
  /** A thing was used: a walk still waiting to be sent is off. */
  onuse(): void;
}) {
  const warn = (e: unknown) => console.warn("Not there:", e);

  function use(id: GoId): void {
    const view = o.view(), me = view?.members.find((m) => m.isMe);
    if (!me) return;
    const { phase } = me.timer;
    const row = roomThings.find((t) => t.id === id);
    const can = canUse(goTo.find((g) => g.id === id)!.when, phase);
    if (can === "no") return;
    o.onuse();
    if (!row) {
      if (phase === "none") void client.walkTo(o.roomId, { scene: "room", ...standSpot(0) }).catch(warn);
      else if (me.activity !== "stand") void client.setBreakActivity(o.roomId, "stand").catch(warn);
      return;
    }
    if (row.refill) return o.refill[row.refill]();
    if (can === "offer") return offer(row);
    // With no timer only the Desk is left: a Place is all that keeps me from it.
    if (phase === "none") return void (me.place && client.sitDown(o.roomId).catch(warn));
    if (row.activity === "radio") return o.radio();
    if (row.activity === "arcade") return o.arcade();
    if (row.activity !== me.activity) void client.setBreakActivity(o.roomId, row.activity!).catch(warn);
    else if (row.activity === "football") o.kick();
  }

  function offer(row: Thing) {
    o.offer(row, () => {
      // A timer started elsewhere meanwhile: just use it as things are now.
      if (o.view()?.members.find((m) => m.isMe)?.timer.phase !== "none") return use(row.id);
      client.startBreak(o.roomId, row.activity).then(() => row.activity === "arcade" && o.arcade()).catch(warn);
    });
  }

  /** What a tap at `at` (Room px, the scene drawn `k` times size) does: use a thing, or walk there, with its marker. */
  function tap(at: Pt, k: number): { mark?: Pt; run(): void } | null {
    const view = o.view(), me = view?.members.find((m) => m.isMe);
    if (!view || !me) return null;
    const thing = pickThing(roomThings, { desk: me.spot, ball: view.football }, me.timer.phase, at, REACH / k);
    if (thing) return { run: () => use(thing.id) };
    const to = landing(view, at);
    return to && { mark: to, run: () => void client.walkTo(o.roomId, to).catch(warn) };
  }

  return { use, tap };
}
