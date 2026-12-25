import { describe, expect, it } from "vitest";
import { advance, now, roomWith, signInAs, signInVia, type Person } from "./memory-people";
import { DAY, inAll, LOG_KEEP, type Together } from "../src/together";

const MIN = 60_000;

/** A Focus in `who`'s log, `from` minutes after `start`, `mins` long. */
const log = (roomId: string, who: Person, start: number, from: number, mins: number) => {
  const s = start + from * MIN;
  return who.store.set(`rooms/${roomId}/focusLog/${who.uid}/f${s}`, { s, e: s + mins * MIN });
};
const kept = async (roomId: string, who: Person): Promise<Together> => (await who.store.get(`rooms/${roomId}/together`)) ?? {};
/** Every figure of the pair's, by day. */
const figures = async (roomId: string, a: Person, b: Person) =>
  Object.values((await kept(roomId, a))[a.uid]?.[b.uid] ?? {}).map((x) => [x.d, x.m]);
/** The last UTC midnight, with the clock a day past it so nothing is in the future. */
const midnight = () => {
  advance(DAY);
  return Math.floor(now() / DAY) * DAY - DAY / 2;
};

async function pair() {
  const { roomId, joinKey, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  return { roomId, joinKey, alice, bob };
}

describe("the hours a pair focused together", () => {
  it("are saved once, whoever saves and however often", async () => {
    const { roomId, alice, bob } = await pair();
    const t = midnight();
    await log(roomId, alice, t, 0, 30);
    await log(roomId, bob, t, 10, 30);
    let writes = 0;
    const counted = await signInVia("alice", (s) => ({ ...s, transaction: (p, next) => (p.includes("/together/") && writes++, s.transaction(p, next)) }));
    await counted.client.saveTogether(roomId);
    await counted.client.saveTogether(roomId);
    await bob.client.saveTogether(roomId);
    expect(writes).toBe(1);
    expect(await figures(roomId, alice, bob)).toEqual([[Math.floor(t / DAY), 20]]);
  });

  it("come out the same when two devices save at once", async () => {
    const { roomId, alice, bob } = await pair();
    const t = midnight();
    await log(roomId, alice, t, 0, 30);
    await log(roomId, bob, t, 0, 30);
    const laptop = await signInAs("alice");
    await Promise.all([alice.client.saveTogether(roomId), laptop.client.saveTogether(roomId), bob.client.saveTogether(roomId)]);
    expect(await figures(roomId, alice, bob)).toEqual([[Math.floor(t / DAY), 30]]);
  });

  it("split a Focus at UTC midnight, and stay put when the Room's time zone changes", async () => {
    const { roomId, alice, bob } = await pair();
    advance(2 * DAY);
    const t = Math.floor(now() / DAY) * DAY - DAY;
    await log(roomId, alice, t, -20, 50);
    await log(roomId, bob, t, -20, 50);
    await alice.client.setTimeZone(roomId, "Asia/Kolkata");
    await alice.client.saveTogether(roomId);
    await bob.client.setTimeZone(roomId, "America/Los_Angeles");
    await bob.client.saveTogether(roomId);
    expect(await figures(roomId, alice, bob)).toEqual([[t / DAY - 1, 20], [t / DAY, 30]]);
  });

  it("count a Focus still running, and grow when it ends", async () => {
    const { roomId, alice, bob } = await pair();
    advance(Math.ceil(now() / DAY) * DAY + DAY / 2 - now());
    await alice.client.startFocus(roomId);
    await bob.client.startFocus(roomId);
    advance(10 * MIN);
    await alice.client.saveTogether(roomId);
    expect((await figures(roomId, alice, bob))[0][1]).toBe(10);
    advance(5 * MIN);
    // Stopping logs the Focus, which saves without being asked.
    await alice.client.stopTimer(roomId);
    await new Promise((r) => setTimeout(r, 20));
    expect((await figures(roomId, alice, bob))[0][1]).toBe(15);
  });

  it("grow for an earlier day when a log entry arrives late, and never shrink when one is pruned", async () => {
    const { roomId, alice, bob } = await pair();
    const t = midnight();
    await log(roomId, alice, t, 0, 60);
    await log(roomId, bob, t, 0, 20);
    await alice.client.saveTogether(roomId);
    await log(roomId, bob, t, 30, 20);
    await alice.client.saveTogether(roomId);
    expect((await figures(roomId, alice, bob))[0][1]).toBe(40);
    await alice.store.set(`rooms/${roomId}/focusLog/${alice.uid}`, null);
    await bob.client.saveTogether(roomId);
    expect((await figures(roomId, alice, bob))[0][1]).toBe(40);
    const v = await bob.see(roomId, (v) => !v.focusSpans[alice.uid].length);
    expect(inAll(v.together, v.focusSpans, bob.uid, now())).toBe(40);
  });

  it("are saved on opening the Room before my old log entries are deleted", async () => {
    const { roomId, alice, bob } = await pair();
    const t = now();
    await log(roomId, alice, t, 0, 25);
    await log(roomId, bob, t, 0, 25);
    advance(LOG_KEEP + DAY);
    await alice.client.trimEvents(roomId);
    expect(await alice.store.get(`rooms/${roomId}/focusLog/${alice.uid}`)).toBeNull();
    await bob.client.trimEvents(roomId);
    expect((await figures(roomId, alice, bob)).reduce((n, [, m]) => n + m, 0)).toBe(25);
  });

  it("are saved by a Member who leaves, and stay with the others", async () => {
    const { roomId, joinKey, alice, bob } = await pair();
    const t = midnight();
    await log(roomId, alice, t, 0, 30);
    await log(roomId, bob, t, 0, 30);
    await bob.client.leaveRoom(roomId);
    const v = await alice.see(roomId, (v) => v.members.length === 1);
    expect(inAll(v.together, v.focusSpans, alice.uid, now())).toBe(30);
    // Back again, the same hours are still theirs.
    await bob.client.joinRoom(joinKey);
    const again = await bob.see(roomId, (v) => v.members.length === 2);
    expect(inAll(again.together, again.focusSpans, bob.uid, now())).toBe(30);
  });
});
