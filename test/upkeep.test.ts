// What an open Room screen writes by itself (src/upkeep.ts): failed writes, and what must land first.
import { describe, expect, it } from "vitest";
import type { MemoryStore } from "../src/memory-store";
import { DAY, LOG_KEEP } from "../src/together";
import { roomUpkeep } from "../src/upkeep";
import { roomView } from "../src/view-model";
import { advance, now, roomWith, signInVia, type Person } from "./memory-people";
import { waitFor } from "./shared-people";

const SEC = 1000, MIN = 60 * SEC;

/** A device of `name`'s whose writes under `path` fail with `error` while `broken`; `tries` counts them. */
async function flaky(name: string, path: RegExp, error = "network lost") {
  const net = { broken: true, tries: 0 };
  const send = <T>(paths: string[], write: () => Promise<T>) => {
    if (!paths.some((p) => path.test(p))) return write();
    net.tries++;
    return net.broken ? Promise.reject(new Error(error)) : write();
  };
  const who = await signInVia(name, (s: MemoryStore) => ({
    ...s,
    set: (p, v) => send([p], () => s.set(p, v)),
    update: (changes, expect) => send(Object.keys(changes), () => s.update(changes, expect)),
    transaction: (p, next) => send([p], () => s.transaction(p, next)),
  }));
  return { client: who.client, uid: who.uid, store: who.store, net };
}

/** `who`'s open Room screen: each call is one look, as on a change or a second passing. */
function screen(who: Pick<Person, "client" | "uid">, roomId: string) {
  const upkeep = roomUpkeep(who.client, roomId);
  return async () => {
    const state = await waitFor(who.client, roomId, (s) => s);
    await upkeep.see(state, roomView(state, who.uid, now()));
    // What a write sets off without waiting for it.
    await new Promise((r) => setTimeout(r, 0));
  };
}

async function pair() {
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  return { roomId, alice, bob };
}
/** A fish of `who`'s in the Pantry that nothing has counted yet. */
const uncounted = (roomId: string, who: Person) => who.store.set(`rooms/${roomId}/pantry/p1`, { kind: "perch", by: who.uid, at: now(), size: 20 });
const get = (who: Person, roomId: string, part: string) => who.store.get(`rooms/${roomId}/${part}`);

describe.each([
  ["a Season goal", /\/goals\//, "goals"],
  ["a first find", /\/found\//, "found"],
])("a failed write of %s", (_, path, part) => {
  it("is tried again after a wait", async () => {
    const { roomId, bob } = await pair();
    await uncounted(roomId, bob);
    const alice = await flaky("alice", path);
    const look = screen(alice, roomId);
    await look();
    await look();
    expect(alice.net.tries).toBe(1);
    alice.net.broken = false;
    advance(30 * SEC);
    await look();
    expect(alice.net.tries).toBe(2);
    expect(await get(bob, roomId, part)).not.toBeNull();
  });

  it("is not hammered every second while refused", async () => {
    const { roomId, bob } = await pair();
    await uncounted(roomId, bob);
    const alice = await flaky("alice", path, "PERMISSION_DENIED");
    const look = screen(alice, roomId);
    for (let s = 0; s < 600; s++) (await look(), advance(SEC));
    expect(alice.net.tries).toBeGreaterThan(1);
    expect(alice.net.tries).toBeLessThan(8);
  });
});

it("a refused clearing of the Couch pick is not hammered every second", async () => {
  const { roomId, bob } = await pair();
  await bob.store.set(`rooms/${roomId}/cuddle`, { kind: "hands", by: bob.uid, at: now() });
  const alice = await flaky("alice", /\/cuddle$/, "PERMISSION_DENIED");
  const look = screen(alice, roomId);
  for (let s = 0; s < 20; s++) (await look(), advance(SEC));
  expect(alice.net.tries).toBe(1);
});

it("tries a failed Focus log again after a wait", async () => {
  const { roomId, bob } = await pair();
  const alice = await flaky("alice", /\/focusLog\//);
  await alice.client.startFocus(roomId);
  advance(25 * MIN);
  const look = screen(alice, roomId);
  await look();
  await look();
  expect(alice.net.tries).toBe(1);
  alice.net.broken = false;
  advance(30 * SEC);
  await look();
  expect(await get(bob, roomId, "focusTotal")).toBe(25);
});

describe("the hours focused together", () => {
  it("are saved before my old Focus log goes, however often saving fails", async () => {
    const { roomId, bob } = await pair();
    const alice = await flaky("alice", /\/together\//);
    const s = now();
    for (const who of [alice, bob]) await who.store.set(`rooms/${roomId}/focusLog/${who.uid}/f${s}`, { s, e: s + 25 * MIN });
    advance(LOG_KEEP + DAY);
    const look = screen(alice, roomId);
    await look();
    expect(await get(bob, roomId, `focusLog/${alice.uid}`)).not.toBeNull();
    alice.net.broken = false;
    advance(30 * SEC);
    await look();
    expect(await get(bob, roomId, "together")).not.toBeNull();
    expect(await get(bob, roomId, `focusLog/${alice.uid}`)).toBeNull();
  });

  it("are saved again if saving them after a Focus failed", async () => {
    const { roomId, bob } = await pair();
    const alice = await flaky("alice", /\/together\//);
    await bob.client.startFocus(roomId);
    await alice.client.startFocus(roomId);
    const look = screen(alice, roomId);
    await look();
    advance(25 * MIN);
    await look();
    expect(await get(bob, roomId, "together")).toBeNull();
    alice.net.broken = false;
    advance(30 * SEC);
    await look();
    expect(await get(bob, roomId, "together")).not.toBeNull();
  });
});
