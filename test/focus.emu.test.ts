// A Focus logged as it runs out (#126): the rules take the write, and two devices count it once.
import { ref, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs } from "./people";

describe("logging a Focus as it runs out", () => {
  it("is accepted and counted once, from two devices at once", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    const s = Date.now() - 26 * 60_000;
    await set(ref(alice.db, `rooms/${roomId}/timers/${alice.uid}`), { phase: "focus", startedAt: s, endsAt: s + 25 * 60_000, focusMin: 25, breakMin: 5 });
    const phone = await signInAs("alice");
    await Promise.all([alice.client.logFocus(roomId), phone.client.logFocus(roomId)]);
    await phone.client.logFocus(roomId);
    expect(await alice.store.get(`rooms/${roomId}/focusTotal`)).toBe(25);
    expect(await alice.store.get(`rooms/${roomId}/focusLog/${alice.uid}/f${s}`)).toEqual({ s, e: s + 25 * 60_000 });
  });
});
