import { describe, expect, it } from "vitest";
import { partyAsk, partyCalls, partyFinishes, partyStart, partyWaiting, PARTY_WAIT, type PartyAsk } from "../src/party-start";
import { advance, roomWith } from "./memory-people";

const one: PartyAsk = { need: 1, window: 10_000 }, two: PartyAsk = { need: 2, window: 10_000 };

describe("when a show starts", () => {
  it("is the tap itself, for a show that needs one Member", () => {
    expect(partyStart(one, undefined)).toBeNull();
    expect(partyStart(one, {})).toBeNull();
    expect(partyStart(one, { a: 100 })).toEqual({ at: 100, by: "a" });
    expect(partyStart(one, { a: 100, b: 40_000 })).toEqual({ at: 40_000, by: "b" });
  });
  it("is the tap that completes the group, for a show that needs two", () => {
    expect(partyStart(two, { a: 100 })).toBeNull();
    expect(partyStart(two, { a: 100, b: 9_000 })).toEqual({ at: 9_000, by: "b" });
    expect(partyStart(two, { b: 100, a: 9_000 })).toEqual({ at: 9_000, by: "a" });
  });
  it("needs different Members, each within the window of the last", () => {
    expect(partyStart(two, { a: 100, b: 10_101 })).toBeNull();
    expect(partyStart(two, { a: 100, b: 10_100 })).toEqual({ at: 10_100, by: "b" });
  });
  it("ignores a Member's earlier tap once they tap again", () => {
    // Alice tapped, Bob completed the group; later Alice taps alone.
    expect(partyStart(two, { a: 40_000, b: 9_000 })).toBeNull();
  });
  it("is the same whichever way the taps are listed, and holds for three", () => {
    const three: PartyAsk = { need: 3, window: 10_000 };
    expect(partyStart(three, { c: 7_000, a: 100, b: 4_000 })).toEqual({ at: 7_000, by: "c" });
    expect(partyStart(three, { a: 100, b: 4_000, c: 20_000 })).toBeNull();
  });
  it("lets a theme ask for its own window", () => {
    expect(partyStart({ need: 2, window: 30_000 }, { a: 0, b: 29_000 })).toEqual({ at: 29_000, by: "b" });
  });
  it("asks one Member of every theme for now", () => {
    expect(Object.values(partyAsk).map((a) => a.need)).toEqual([1, 1, 1, 1, 1, 1]);
  });
});

describe("whether my tap finishes the group", () => {
  it("does when it makes enough, and not when more are needed", () => {
    expect(partyFinishes(one, undefined, "a", 500)).toBe(true);
    expect(partyFinishes(two, undefined, "a", 500)).toBe(false);
    expect(partyFinishes(two, { b: 100 }, "a", 5_000)).toBe(true);
    expect(partyFinishes(two, { b: 100 }, "a", 20_000)).toBe(false);
  });
});

describe("the tome calling for more", () => {
  it("glows for the others while a group is half made, and not for the one who tapped", () => {
    expect(partyCalls(two, { b: 1_000 }, "a", 5_000)).toBe(true);
    expect(partyCalls(two, { b: 1_000 }, "b", 5_000)).toBe(false);
    expect(partyCalls(two, { b: 1_000 }, "a", 12_000)).toBe(false);
    expect(partyCalls(two, {}, "a", 5_000)).toBe(false);
    expect(partyCalls(one, { b: 1_000 }, "a", 2_000)).toBe(false);
  });
});

describe("the wait", () => {
  it("lasts 30 seconds from the marker", () => {
    expect(partyWaiting(undefined, 1)).toBe(false);
    expect(partyWaiting({ taps: { a: 5 } }, 10)).toBe(false);
    expect(partyWaiting({ by: "a", at: 100 }, 100 + PARTY_WAIT - 1)).toBe(true);
    expect(partyWaiting({ by: "a", at: 100 }, 100 + PARTY_WAIT)).toBe(false);
  });
});

describe("through the Room", () => {
  it("shows every Member the same start, and does not start another when the time shifts", async () => {
    const { roomId, people: [alice, bob] } = await roomWith("alice", "bob");
    await alice.client.tapParty(roomId, true);
    const seen = (await bob.see(roomId, (v) => !!v.party?.taps?.[alice.uid])).party;
    const start = partyStart(partyAsk.lofi, seen?.taps);
    expect(start?.by).toBe(alice.uid);
    expect(seen?.at).toBe(start?.at);
    expect(partyWaiting(seen, start!.at + 5_000)).toBe(true);
    // The local estimate of the time a moment ago, then the server's: the same show to within a second.
    expect(Math.abs(partyStart(partyAsk.lofi, { [alice.uid]: start!.at + 200 })!.at - start!.at)).toBeLessThan(PARTY_WAIT / 2);
    advance(PARTY_WAIT + 1);
    await bob.client.tapParty(roomId, true);
    const later = (await alice.see(roomId, (v) => !!v.party?.taps?.[bob.uid])).party;
    expect(partyStart(partyAsk.lofi, later?.taps)?.by).toBe(bob.uid);
    expect(partyStart(partyAsk.lofi, later?.taps)!.at).toBeGreaterThan(start!.at + PARTY_WAIT);
  });
});
