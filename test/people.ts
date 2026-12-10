import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getDatabase } from "firebase/database";
import { afterEach } from "vitest";
import { connectEmulators, devSignIn, emulatorConfig } from "../src/dev";
import { roomClient, type RoomClient, type RoomState } from "../src/room-client";
import { roomView, type RoomView } from "../src/view-model";

const apps: FirebaseApp[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => deleteApp(a)));
});

export type Person = Awaited<ReturnType<typeof signInAs>>;

/** Signs a fake person into the emulators with their own Firebase app instance. */
export async function signInAs(name: string) {
  const app = initializeApp(emulatorConfig, `${name}-${Math.random()}`);
  apps.push(app);
  const auth = getAuth(app);
  const db = getDatabase(app);
  connectEmulators(auth, db);
  const user = await devSignIn(auth, name);
  const client: RoomClient = roomClient(auth, db);
  await client.ensureProfile();
  return {
    name,
    uid: user.uid,
    client,
    db,
    /** Resolves with the first view of the Room that satisfies `pred`. */
    see(roomId: string, pred: (v: RoomView) => boolean, now = () => Date.now()) {
      return waitFor(client, roomId, (s) => {
        const v = roomView(s, user.uid, now());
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

export async function roomWith(...names: string[]) {
  const people = await Promise.all(names.map(signInAs));
  const [owner, ...rest] = people;
  const { roomId, joinKey } = await owner.client.createRoom("Our Room");
  for (const p of rest) await p.client.joinRoom(joinKey);
  return { roomId, joinKey, people };
}
