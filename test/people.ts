// Fake people on the emulators. `memory-people.ts` is the same without them.
import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getDatabase } from "firebase/database";
import { afterEach } from "vitest";
import { connectEmulators, devSignIn, emulatorConfig } from "../src/dev";
import { firebaseStore } from "../src/firebase-store";
import { roomClient } from "../src/room-client";
import { person, roomOf } from "./shared-people";

export { waitFor } from "./shared-people";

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
  const store = firebaseStore(db);
  const client = roomClient(auth, store);
  await client.ensureProfile();
  return { ...person(name, user.uid, client, store), db };
}

export const roomWith = (...names: string[]) => roomOf(signInAs, names);
