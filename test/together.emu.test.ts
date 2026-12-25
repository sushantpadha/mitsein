import { ref, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith } from "./people";
import { DAY } from "../src/together";

const today = () => Math.floor(Date.now() / DAY);

/** A Room of alice, bob and carol, and eve with a Room of their own. */
async function setup() {
  const { roomId, people } = await roomWith("alice", "bob", "carol");
  const [alice, bob, carol] = people;
  const eve = (await roomWith("eve")).people[0];
  const [a, b] = [alice.uid, bob.uid].sort();
  const path = (x = a, y = b, key = `d${today()}`) => `rooms/${roomId}/together/${x}/${y}/${key}`;
  return { roomId, alice, bob, carol, eve, a, b, path };
}
const denied = /permission/i;

describe("together rules", () => {
  it("accept what the Room client saves, from either of the pair", async () => {
    const { roomId, alice, bob } = await setup();
    await alice.client.startFocus(roomId);
    await bob.client.startFocus(roomId);
    const s = Date.now() - 10 * 60_000;
    for (const p of [alice, bob]) await set(ref(p.db, `rooms/${roomId}/focusLog/${p.uid}/f${s}`), { s, e: s + 5 * 60_000 });
    await alice.client.saveTogether(roomId);
    const v = await bob.see(roomId, (v) => Object.keys(v.together).length > 0);
    const [x, y] = [alice.uid, bob.uid].sort();
    expect(Object.values(v.together[x][y]).reduce((n, d) => n + d.m, 0)).toBeGreaterThanOrEqual(5);
  });

  it("let only a Member of the pair write, and only for two real Members", async () => {
    const { roomId, alice, carol, eve, a, b, path } = await setup();
    const value = { d: today(), m: 30 };
    await expect(set(ref(carol.db, path()), value)).rejects.toThrow(denied);
    await expect(set(ref(eve.db, path()), value)).rejects.toThrow(denied);
    await expect(set(ref(alice.db, path(alice.uid, eve.uid)), value)).rejects.toThrow(denied);
    await expect(set(ref(alice.db, path(alice.uid, "nobody")), value)).rejects.toThrow(denied);
    await expect(set(ref(alice.db, path(alice.uid, alice.uid)), value)).rejects.toThrow(denied);
    await expect(set(ref(eve.db, path(eve.uid, alice.uid)), value)).rejects.toThrow(denied);
    await set(ref(alice.db, path(a, b)), value);
    await expect(set(ref(alice.db, `rooms/${roomId}/together`), null)).rejects.toThrow(denied);
  });

  it("never let a day shrink or be deleted", async () => {
    const { roomId, alice, bob, a, b, path } = await setup();
    const day = ref(alice.db, path());
    await set(day, { d: today(), m: 60 });
    await expect(set(day, { d: today(), m: 59 })).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `${path()}/m`), 1)).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `${path()}/m`), null)).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `${path()}/d`), null)).rejects.toThrow(denied);
    await expect(set(day, null)).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `rooms/${roomId}/together/${a}/${b}`), null)).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `rooms/${roomId}/together/${a}`), null)).rejects.toThrow(denied);
    await set(ref(bob.db, path()), { d: today(), m: 61 });
  });

  it("hold a day to 1 to 1440 whole minutes, not in the future", async () => {
    const { alice, path } = await setup();
    const write = (d: number, m: unknown) => set(ref(alice.db, path(undefined, undefined, `d${d}`)), { d, m });
    for (const m of [0, -1, 1441, 1.5, "30"]) await expect(write(today(), m)).rejects.toThrow(denied);
    await expect(write(today() + 2, 30)).rejects.toThrow(denied);
    await write(today() - 5, 1440);
  });

  it("refuse other keys and shapes", async () => {
    const { alice, path } = await setup();
    const d = today();
    const bad = (value: unknown, key?: string) => expect(set(ref(alice.db, path(undefined, undefined, key)), value)).rejects.toThrow(denied);
    await bad({ d, m: 30 }, "today");
    await bad({ d, m: 30 }, `d${d - 1}`);
    await bad(30);
    await bad({ d });
    await bad({ m: 30 });
    await bad({ d, m: 30, note: "hi" });
    await bad({ d: d + 0.5, m: 30 });
    await expect(update(ref(alice.db, path()), { note: "hi" })).rejects.toThrow(denied);
  });
});
