// Fake people on the in-memory store, with the same interface as `people.ts`. Each test gets a fresh
// server with its own clock: `advance` instead of waiting.
import { afterEach } from "vitest";
import { memoryServer, type MemoryStore } from "../src/memory-store";
import type { Store } from "../src/store";
import { roomClient } from "../src/room-client";
import { person, roomOf } from "./shared-people";

export { waitFor } from "./shared-people";

let server = memoryServer();
afterEach(() => void (server = memoryServer()));

export const now = () => server.clock.now();
export const advance = (ms: number) => server.clock.advance(ms);

export type Person = Awaited<ReturnType<typeof signInAs>>;

/** A fake person with their own connection. The same name is the same person on another device. */
export const signInAs = (name: string) => signInVia(name, (s) => s);

/** As `signInAs`, with `wrap` between the client and its store, to stand in for how Firebase behaves. */
export async function signInVia(name: string, wrap: (s: MemoryStore) => Store) {
  const uid = `uid-${name}`;
  const displayName = name.charAt(0).toUpperCase() + name.slice(1);
  const store = server.connect();
  const client = roomClient({ currentUser: { uid, displayName, email: `${name}@example.com` } }, wrap(store));
  await client.ensureProfile();
  return {
    ...person(name, uid, client, store),
    /** Raw writes are for attacking the rules, which only the emulators have. */
    get db(): never {
      return store.expectDenied();
    },
  };
}

export const roomWith = (...names: string[]) => roomOf(signInAs, names);
