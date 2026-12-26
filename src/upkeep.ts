// What an open Room screen writes by itself, from what the Room holds and the time: opening housekeeping, my
// Focus log, the hours focused together, Season goals, first finds and a Couch pick nobody is on for. This says when
// each write is made, in what order and how often; the Room client says what it writes.
import type { RoomClient, RoomState } from "./room-client";
import { timersNow } from "./timers";
import type { RoomView } from "./view-model";

/** Runs one write, by a key that names what it is for. */
export type Each = (key: string, write: () => Promise<unknown>) => Promise<void>;

/** A write that fails waits this long for its next try, then twice as long each time, up to `MAX_WAIT`. */
const WAIT = 30_000, MAX_WAIT = 600_000;

/** One per opened Room. */
export function roomUpkeep(client: RoomClient, roomId: string) {
  /** By key: how often it has failed, and when it may run: never while it is being written, or once it has been. */
  const writes = new Map<string, { failed: number; from: number }>();
  const each: Each = async (key, write) => {
    const { failed, from } = writes.get(key) ?? { failed: 0, from: 0 };
    if (client.now() < from) return;
    writes.set(key, { failed, from: Infinity });
    try {
      await write();
    } catch (e) {
      console.warn(`Not written, will try again (${key}):`, e);
      writes.set(key, { failed: failed + 1, from: client.now() + Math.min(WAIT * 2 ** failed, MAX_WAIT) });
    }
  };

  return {
    /** Call whenever the Room changes, and as time passes. Resolves once the writes it started are done. */
    async see(state: RoomState, view: RoomView): Promise<void> {
      // `trimEvents` saves Together before it deletes my old Focus log, and leaves the log if that failed.
      const due = [each("open", () => client.trimEvents(roomId))];
      const me = view.members.find((m) => m.isMe);
      const t = me && timersNow(state.room?.timers, state.room?.focusLog)[me.uid];
      if (t?.phase === "focus" && t.endsAt! <= client.now()) due.push(each(`log:${t.startedAt}`, () => client.logFocus(roomId)));
      // Saving Together after a Focus log isn't waited for, so a failure of it is picked up here.
      const owed = client.togetherOwed(roomId);
      if (owed) due.push(each(`together:${owed}`, () => client.saveTogether(roomId)));
      due.push(client.backfillFinds(roomId, view.pantry, view.found, each), client.countGoals(roomId, view, each));
      if (view.cuddleOver) due.push(each(`cuddle:${state.room?.cuddle?.at}`, () => client.setCuddle(roomId, null)));
      await Promise.all(due);
    },
  };
}
