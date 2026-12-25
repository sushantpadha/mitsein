// What the two `people` helpers share: the emulators' (`people.ts`) and the in-memory one (`memory-people.ts`).
import type { RoomClient, RoomState } from "../src/room-client";
import type { Store } from "../src/store";
import { roomView, type RoomView } from "../src/view-model";

export function person<S extends Store>(name: string, uid: string, client: RoomClient, store: S) {
  return {
    name,
    uid,
    client,
    store,
    /** Resolves with the first view of the Room that satisfies `pred`. */
    see(roomId: string, pred: (v: RoomView) => boolean, now = () => client.now()) {
      return waitFor(client, roomId, (s) => {
        const v = roomView(s, uid, now());
        return pred(v) ? v : undefined;
      });
    },
  };
}

export function waitFor<T>(client: RoomClient, roomId: string, pick: (s: RoomState) => T | undefined, ms = 5000) {
  return new Promise<T>((resolve, reject) => {
    let last: RoomState | undefined;
    const timer = setTimeout(() => {
      stop();
      reject(new Error(`timed out; last state: ${JSON.stringify(last)?.slice(0, 2000)}`));
    }, ms);
    const stop = client.subscribe(
      roomId,
      (s) => {
        last = s;
        const v = pick(s);
        if (v !== undefined) {
          clearTimeout(timer);
          queueMicrotask(stop);
          resolve(v);
        }
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

export async function roomOf<P extends { client: RoomClient }>(signInAs: (name: string) => Promise<P>, names: string[]) {
  const people = await Promise.all(names.map(signInAs));
  const [owner, ...rest] = people;
  const { roomId, joinKey } = await owner.client.createRoom("Our Room", false);
  for (const p of rest) await p.client.joinRoom(joinKey);
  return { roomId, joinKey, people };
}
