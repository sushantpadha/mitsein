// What an open Room screen writes by itself, from what the Room holds and the time: opening housekeeping, my
// Focus log, Season goals, first finds and a Couch pick nobody is on for. This says when each write is made and
// how often; the Room client says what it writes.
import type { RoomClient, RoomState } from "./room-client";
import { timersNow } from "./timers";
import type { RoomView } from "./view-model";

/** Runs one write, by a key that names what it is for. */
export type Each = (key: string, write: () => Promise<unknown>) => Promise<void>;

/** One per opened Room. */
export function roomUpkeep(client: RoomClient, roomId: string) {
  const started = new Set<string>();
  const once: Each = async (key, write) => {
    if (started.has(key)) return;
    started.add(key);
    await write();
  };
  /** After a Focus log failed, the next try waits. */
  let logRetryAt = 0;

  return {
    /** Call whenever the Room changes, and as time passes. Resolves once the writes it started are done. */
    async see(state: RoomState, view: RoomView): Promise<void> {
      const writes = [once("open", () => client.trimEvents(roomId).catch(() => {}))];
      const me = view.members.find((m) => m.isMe);
      const t = me && timersNow(state.room?.timers, state.room?.focusLog)[me.uid];
      if (t?.phase === "focus" && t.endsAt! <= client.now() && client.now() >= logRetryAt) {
        const key = `log:${t.startedAt}`;
        writes.push(
          once(key, () =>
            client.logFocus(roomId).catch((e) => {
              console.warn("Focus not logged:", e);
              started.delete(key);
              logRetryAt = client.now() + 30_000;
            }),
          ),
        );
      }
      writes.push(client.backfillFinds(roomId, view.pantry, view.found, once), client.countGoals(roomId, view, once));
      if (view.cuddleOver) writes.push(client.setCuddle(roomId, null).catch((e) => console.warn("Couch pick not cleared:", e)));
      await Promise.all(writes);
    },
  };
}
