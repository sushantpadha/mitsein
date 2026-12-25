import { describe, expect, it } from "vitest";
import { crossedStart, inARow, NEXT_FOR, roundCard, rowWords, startToShare, type Rounder } from "../src/rounds";
import { advance, now, roomWith } from "./memory-people";
import { focusEnd } from "../src/focus-end";
import { roomView, type RoomView } from "../src/view-model";
import type { RawTimer } from "../src/timers";
import { waitFor } from "./memory-people";

const MIN = 60_000;
const NOW = 1000 * MIN;
const idle = (uid: string, o: Partial<Rounder> = {}): Rounder => ({ uid, name: uid, isMe: uid === "me", presence: "online", timer: { phase: "none", leftMs: 0 }, ...o });
const focusing = (uid: string, since: number, o: Partial<Rounder["timer"]> = {}) => idle(uid, { focusSince: since, timer: { phase: "focus", leftMs: since + 25 * MIN - NOW, endsAt: since + 25 * MIN, ...o } });
/** My Break that ran out `ago` before NOW. */
const over = (ago: number, o: Partial<RawTimer> = {}): RawTimer => ({ phase: "break", startedAt: NOW - ago - 5 * MIN, endsAt: NOW - ago, focusMin: 25, breakMin: 5, ...o });
const card = (members: Rounder[], o: Partial<Parameters<typeof roundCard>[0]> = {}) => roundCard({ members, now: NOW, answered: [], playing: false, noEnd: false, ...o });

describe("the next round's card", () => {
  it("offers another Focus when my Break is over", () => {
    expect(card([idle("me")], { raw: over(1000) })).toMatchObject({ text: "Your Break is over. Ready for another 25 minutes?", yes: "Start Focus", no: "Not now" });
    expect(card([idle("me")], { raw: over(1000), noEnd: true })?.text).toBe("Your Break is over. Ready for another Focus?");
  });

  it("knows the Break after a Focus nobody touched since, by its own length", () => {
    const raw: RawTimer = { phase: "focus", startedAt: NOW - 36 * MIN, endsAt: NOW - 11 * MIN, focusMin: 25, breakMin: 5, roundBreak: 10 };
    expect(card([idle("me")], { raw })).toBeDefined();
    expect(card([idle("me")], { raw: { ...raw, roundBreak: 20 } })).toBeUndefined();
    expect(card([idle("me")], { raw: { ...raw, open: true } })).toBeUndefined();
  });

  it("isn't there without a Break, once answered, while Away, in a match, or an hour later", () => {
    const raw = over(1000), first = card([idle("me")], { raw })!;
    expect(card([idle("me")])).toBeUndefined();
    expect(card([idle("me")], { raw, answered: first.ids })).toBeUndefined();
    expect(card([idle("me", { manualAway: true })], { raw })).toBeUndefined();
    expect(card([idle("me")], { raw, playing: true })).toBeUndefined();
    expect(card([idle("me")], { raw: over(NEXT_FOR) })).toBeUndefined();
  });

  it("offers a friend's Focus with the time left, and one answer does for my own round too", () => {
    const members = [idle("me"), focusing("Alice", NOW - MIN)], raw = over(1000);
    const c = card(members, { raw })!;
    expect(c).toMatchObject({ text: "Alice started a Focus. There are 24 minutes left.", yes: "Focus with Alice", no: "Not now", host: "Alice" });
    expect(card(members, { raw, answered: c.ids })).toBeUndefined();
  });

  it("only mentions it in a match, where I can play on", () => {
    expect(card([idle("me"), focusing("Bob", NOW)], { playing: true })).toMatchObject({ text: "Bob started a Focus.", yes: "Join", no: "Play on" });
  });

  it("leaves out a Focus that is nearly done, joined, someone Offline's, or followed", () => {
    expect(card([idle("me"), focusing("Bob", NOW - 24 * MIN)])).toBeUndefined();
    expect(card([idle("me"), focusing("Bob", NOW, { joinedFocusOf: "Cara" })])).toBeUndefined();
    expect(card([idle("me"), { ...focusing("Bob", NOW), presence: "offline" }])).toBeUndefined();
    expect(card([idle("me"), focusing("Bob", NOW)], { following: "Bob" })).toBeUndefined();
    expect(card([focusing("me", NOW), focusing("Bob", NOW)])).toBeUndefined();
  });
});

describe("two people starting at once", () => {
  it("shares a Focus begun in the last minute, the earliest one", () => {
    expect(startToShare([idle("me"), focusing("Bob", NOW - 59_000), focusing("Cara", NOW - 60_000)], NOW)).toBe("Cara");
    expect(startToShare([idle("me"), focusing("Bob", NOW - 61_000)], NOW)).toBeUndefined();
  });

  it("settles two presses that crossed the same way on both screens", () => {
    const a = focusing("a", NOW - 1000), b = focusing("b", NOW - 900);
    const as = (uid: string) => [a, b].map((m) => ({ ...m, isMe: m.uid === uid }));
    expect(crossedStart(as("a"), NOW)).toBeUndefined();
    expect(crossedStart(as("b"), NOW)).toBe("a");
    b.focusSince = a.focusSince;
    expect(crossedStart(as("a"), NOW)).toBeUndefined();
    expect(crossedStart(as("b"), NOW)).toBe("a");
  });
});

describe("Focus in a row", () => {
  const round = (n: number, len = 25, rest = 5) => Array.from({ length: n }, (_, i) => ({ s: i * (len + rest) * MIN, e: (i * (len + rest) + len) * MIN }));

  it("counts the Focuses with only short Breaks between, and offers a longer one after 100 minutes", () => {
    const four = round(4), end = four[3].e;
    expect(inARow(four, end)).toEqual({ count: 4, ms: 100 * MIN });
    expect(rowWords(inARow(four, end))).toBe("That makes four in a row, so stay a while longer if you like.");
    expect(rowWords(inARow(round(3), round(3)[2].e))).toBe("");
    expect(rowWords(inARow(round(2, 50, 10), round(2, 50, 10)[1].e))).toBe("That makes two in a row, so stay a while longer if you like.");
  });

  it("starts again after a longer Break", () => {
    const four = round(4);
    four[3] = { s: four[2].e + 20 * MIN, e: four[2].e + 45 * MIN };
    expect(inARow(four, four[3].e).count).toBe(1);
  });
});

const timerOf = (v: RoomView, uid: string) => v.members.find((m) => m.uid === uid)!.timer;

describe("a round shared", () => {
  it("gives a joiner the starter's Break, and leaves their own Lengths alone", async () => {
    const { roomId, people: [alice, bob] } = await roomWith("alice", "bob");
    await alice.client.setTimerLengths(roomId, 50, 10);
    await alice.client.startFocus(roomId);
    await bob.client.joinFocus(roomId, alice.uid);
    const end = timerOf(await bob.see(roomId, (v) => timerOf(v, bob.uid).phase === "focus"), alice.uid).endsAt!;
    const rest = timerOf(await alice.see(roomId, () => true, () => end + 1000), bob.uid);
    expect(rest).toMatchObject({ phase: "break", endsAt: end + 10 * MIN, focusMin: 25, breakMin: 5 });
    // Ended early for a Break, the round's Break is the same.
    const at = now();
    await bob.client.startBreak(roomId);
    expect(Math.abs(timerOf(await alice.see(roomId, (v) => timerOf(v, bob.uid).phase === "break"), bob.uid).endsAt! - at - 10 * MIN)).toBeLessThan(1000);
    // The next one is their own again.
    await bob.client.startFocus(roomId);
    expect(timerOf(await bob.see(roomId, (v) => timerOf(v, bob.uid).phase === "focus"), bob.uid).roundBreak).toBeUndefined();
  });
});

describe("a Focus with no end", () => {
  it("counts up, is shared by joining, and stops by itself after three hours with no Break", async () => {
    const { roomId, people: [alice, bob] } = await roomWith("alice", "bob");
    await alice.client.startFocus(roomId, true);
    advance(38 * MIN);
    await bob.client.joinFocus(roomId, alice.uid);
    const v = await bob.see(roomId, (v) => timerOf(v, bob.uid).phase === "focus");
    // Each counts their own.
    expect([alice, bob].map((p) => Math.floor(timerOf(v, p.uid).openMs! / MIN))).toEqual([38, 0]);
    const later = await bob.see(roomId, () => true, () => now() + 180 * MIN);
    expect(timerOf(later, alice.uid).phase).toBe("none");
  });

  it("logs what I focused, and shows the end card, whenever I take a Break", async () => {
    const { roomId, people: [alice] } = await roomWith("alice");
    const kept = new Map<string, string>();
    const ends = focusEnd(alice.uid, { get: (k) => kept.get(k) ?? null, set: (k, v) => void kept.set(k, v) }, "k");
    const see = () => waitFor(alice.client, roomId, (s) => ends.see({ view: roomView(s, alice.uid, now()), room: s.room!, now: now(), walking: false }));
    await see();
    await alice.client.startFocus(roomId, true);
    expect((await see()).pending).toBe(false);
    advance(110 * MIN);
    expect((await see()).pending).toBe(false);
    await alice.client.startBreak(roomId);
    // The card waits a moment for the logs.
    await see();
    advance(MIN / 4);
    const { card } = await see();
    expect(card).toMatchObject({ minutes: 110, longer: "That was a long one, so stay a while longer if you like." });
    const before = timerOf(await alice.see(roomId, () => true), alice.uid).endsAt!;
    await alice.client.addBreakTime(roomId, "couch", 10);
    expect(timerOf(await alice.see(roomId, () => true), alice.uid).endsAt).toBe(before + 10 * MIN);
  });

  it("goes on when I save new Lengths", async () => {
    const { roomId, people: [alice] } = await roomWith("alice");
    await alice.client.startFocus(roomId, true);
    await alice.client.setTimerLengths(roomId, 50, 10);
    expect(timerOf(await alice.see(roomId, () => true), alice.uid)).toMatchObject({ phase: "focus", focusMin: 50, openMs: expect.any(Number) });
  });
});
