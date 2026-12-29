// The end of a Focus: logging it when it runs out, what the card says and when it shows.
import { beforeEach, describe, expect, it } from "vitest";
import { advance, now, roomWith, signInAs, signInVia, type Person } from "./memory-people";
import { focusEnd, focusSentence, GRACE_MS, SETTLE_MS, type EndCard } from "../src/focus-end";
import { signOf } from "../src/focus-sign";
import { LOG_KEEP } from "../src/together";
import { roomView } from "../src/view-model";
import { waitFor } from "./shared-people";

const MIN = 60_000;

// Start at noon. A Focus that crosses midnight meets a new day's rain, which waters the Plots.
beforeEach(() => advance(new Date(now()).setHours(12, 0, 0, 0) - now()));

const total = async (roomId: string, p: Person): Promise<number> => (await p.store.get(`rooms/${roomId}/focusTotal`)) ?? 0;
const room = async (roomId: string, p: Person) => (await p.store.get(`rooms/${roomId}`))!;

/** One device's card: its own storage, which a reload keeps. */
function device(who: Person, roomId: string, saved = new Map<string, string>()) {
  const end = focusEnd(who.uid, { get: (k) => saved.get(k) ?? null, set: (k, v) => void saved.set(k, v) }, "key");
  return {
    end,
    saved,
    async see(walking = false) {
      const view = await waitFor(who.client, roomId, (s) => roomView(s, who.uid, now()));
      return end.see({ view, room: await room(roomId, who), now: now(), walking });
    },
  };
}
/** The card as it shows: the first look starts the wait for the others' logs. */
async function shown(d: ReturnType<typeof device>): Promise<EndCard | undefined> {
  const first = await d.see();
  if (first.card) return first.card;
  advance(SETTLE_MS);
  return (await d.see()).card;
}

async function pair() {
  const { roomId, joinKey, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  return { roomId, joinKey, alice, bob };
}
/** Both start a 25-minute Focus, `apart` ms after each other, and it runs out. */
async function focused(apart = 0) {
  const p = await pair();
  await p.bob.client.startFocus(p.roomId);
  advance(apart);
  await p.alice.client.startFocus(p.roomId);
  advance(25 * MIN + 1000);
  return p;
}

describe("logging a Focus as it runs out", () => {
  it("counts it once, however many tabs and devices do it", async () => {
    const { roomId, alice } = await focused();
    const phone = await signInAs("alice");
    await Promise.all([alice.client.logFocus(roomId), phone.client.logFocus(roomId), alice.client.logFocus(roomId)]);
    await alice.client.logFocus(roomId);
    expect(await total(roomId, alice)).toBe(25);
    // The next timer change doesn't count it again.
    await alice.client.startFocus(roomId);
    expect(await total(roomId, alice)).toBe(25);
  });

  it("leaves a running Focus alone, and the timer as it is", async () => {
    const { roomId, alice } = await pair();
    await alice.client.startFocus(roomId);
    advance(10 * MIN);
    await alice.client.logFocus(roomId);
    expect(await total(roomId, alice)).toBe(0);
    advance(16 * MIN);
    const before = await alice.store.get(`rooms/${roomId}/timers/${alice.uid}`);
    await alice.client.logFocus(roomId);
    expect(await alice.store.get(`rooms/${roomId}/timers/${alice.uid}`)).toEqual(before);
  });

  it("is not done again once the old log is tidied away", async () => {
    const { roomId, alice } = await focused();
    await alice.client.logFocus(roomId);
    advance(LOG_KEEP + MIN);
    await alice.client.trimEvents(roomId);
    await alice.client.logFocus(roomId);
    await alice.client.startFocus(roomId);
    expect(await total(roomId, alice)).toBe(25);
  });
});

describe("the card's sentence", () => {
  const bob = (min: number, o: { full?: boolean; still?: boolean } = {}) => ({ name: "Bob", min, full: !!o.full, still: !!o.still });
  const cara = (min: number, full = false) => ({ name: "Cara", min, full, still: false });

  it.each([
    ["You focused for 25 minutes.", [], 0],
    ["You and Bob focused together for 25 minutes.", [bob(25, { full: true })], 25],
    ["You focused for 25 minutes, 13 of them with Bob.", [bob(13)], 13],
    ["You focused for 25 minutes, 13 of them with Bob, who is still going.", [bob(13, { still: true })], 13],
    ["You, Bob and Cara focused together for 25 minutes.", [bob(25, { full: true }), cara(25, true)], 25],
    ["You focused for 25 minutes, 20 of them with Bob and Cara.", [bob(13), cara(20)], 20],
    ["You focused for 25 minutes with Bob and Cara.", [bob(13), cara(12)], 25],
  ])("%s", (said, companions, union) => {
    expect(focusSentence(25, companions, union)).toBe(said);
  });
});

describe("the end card", () => {
  it("says who focused together, to each of them", async () => {
    const { roomId, alice, bob } = await focused();
    await alice.client.logFocus(roomId);
    await bob.client.logFocus(roomId);
    expect((await shown(device(alice, roomId)))?.sentence).toBe("You and Bob focused together for 25 minutes.");
    expect((await shown(device(bob, roomId)))?.sentence).toBe("You and Alice focused together for 25 minutes.");
  });

  it("counts only the shared minutes of two that started apart", async () => {
    const { roomId, alice, bob } = await focused(12 * MIN);
    await alice.client.logFocus(roomId);
    await bob.client.logFocus(roomId);
    expect((await shown(device(alice, roomId)))?.sentence).toBe("You focused for 25 minutes, 13 of them with Bob.");
  });

  it("counts two who ended a few seconds apart as together", async () => {
    const { roomId, alice, bob } = await focused(3000);
    await alice.client.logFocus(roomId);
    await bob.client.logFocus(roomId);
    expect((await shown(device(alice, roomId)))?.sentence).toBe("You and Bob focused together for 25 minutes.");
  });

  it("is for one who went the whole way, while one who ended early gets none", async () => {
    const { roomId, alice, bob } = await pair();
    await alice.client.startFocus(roomId);
    await bob.client.startFocus(roomId);
    const bobs = device(bob, roomId), alices = device(alice, roomId);
    await bobs.see();
    await alices.see();
    advance(18 * MIN);
    await bob.client.startBreak(roomId);
    expect(await bobs.see()).toEqual({ pending: false });
    advance(MIN);
    expect((await bobs.see()).pending).toBe(false);
    advance(6 * MIN + 1000);
    expect((await bobs.see()).pending).toBe(false);
    await alice.client.logFocus(roomId);
    expect((await shown(alices))?.sentence).toBe("You focused for 25 minutes, 18 of them with Bob.");
  });

  it("is not given for a Focus under 5 minutes", async () => {
    const { roomId, alice } = await pair();
    await alice.client.setTimerLengths(roomId, 4, 5);
    await alice.client.startFocus(roomId);
    advance(4 * MIN + 1000);
    await alice.client.logFocus(roomId);
    expect((await device(alice, roomId).see()).pending).toBe(false);
  });

  it("gives the Room's total a moment after the logs, which land first", async () => {
    const { roomId, alice, bob } = await focused();
    await alice.client.logFocus(roomId);
    await bob.client.logFocus(roomId);
    const d = device(alice, roomId);
    expect(await d.see()).toEqual({ pending: true });
    advance(GRACE_MS);
    expect((await d.see()).card).toBeDefined();
  });

  it("waits for my Character to reach the Couch", async () => {
    const { roomId, alice } = await focused();
    await alice.client.logFocus(roomId);
    const d = device(alice, roomId);
    expect(await d.see(true)).toEqual({ pending: true });
    advance(SETTLE_MS);
    expect((await d.see(true)).card).toBeUndefined();
    const there = await d.see();
    expect(there.card).toBeDefined();
    expect(there.fresh).toBe(true);
    expect((await d.see()).fresh).toBeUndefined();
  });

  it("waits a moment for my partner's log, then doesn't change", async () => {
    const { roomId, alice, bob } = await pair();
    await alice.client.plant(roomId, 0, "carrot");
    await alice.store.set(`rooms/${roomId}/focusTotal`, 60);
    await alice.client.startFocus(roomId);
    await bob.client.startFocus(roomId);
    advance(25 * MIN + 1000);
    await alice.client.logFocus(roomId);
    const d = device(alice, roomId);
    expect(await d.see()).toEqual({ pending: true });
    advance(SETTLE_MS);
    const card = (await d.see()).card!;
    // Bob's phone is asleep: only my 25 of the carrot's 100 minutes have counted, so it isn't ripe yet.
    expect(card.grew).not.toContain("ripe");
    await bob.client.logFocus(roomId);
    expect((await d.see()).card).toEqual(card);
  });

  it("names what grew, from the Room's plots and animals", async () => {
    const { roomId, alice, bob } = await pair();
    await alice.client.plant(roomId, 0, "carrot");
    await alice.store.set(`rooms/${roomId}/focusTotal`, 160);
    // Planted at 0 and 160 minutes on, the carrot would be ripe already: 70 of its 100 are left to count.
    await alice.store.set(`rooms/${roomId}/plots/0/focus`, 90);
    await alice.client.startFocus(roomId);
    await bob.client.startFocus(roomId);
    advance(25 * MIN + 1000);
    await alice.client.logFocus(roomId);
    await bob.client.logFocus(roomId);
    const card = await shown(device(alice, roomId));
    expect(card?.grew).toBe("Your carrot is ripe, and Clover and Bramble have milk for you.");
    expect(card?.items).toEqual(["carrot", "milk"]);
    // Bob's card calls it Alice's.
    expect((await shown(device(bob, roomId)))?.grew).toBe("Alice's carrot is ripe, and Clover and Bramble have milk for you.");
  });

  it("says nothing of growth when nothing changed", async () => {
    const { roomId, alice } = await focused();
    await alice.client.logFocus(roomId);
    expect(await shown(device(alice, roomId))).toMatchObject({ grew: "", items: [] });
  });

  it("comes back after a reload, on a second device, and after the Timer has been rewritten as a Break", async () => {
    const { roomId, alice } = await focused();
    await alice.client.logFocus(roomId);
    const laptop = device(alice, roomId);
    const card = await shown(laptop);
    expect(await shown(device(alice, roomId, laptop.saved))).toEqual(card);
    expect(await shown(device(alice, roomId))).toEqual(card);
    // Picking something to do on the Break writes it out as a Break.
    await alice.client.setBreakActivity(roomId, "stand");
    expect(await shown(device(alice, roomId))).toEqual(card);
    expect((await laptop.see()).card).toEqual(card);
  });

  it("comes back after a reload that follows Follow or an early Break, only for a Focus that ran out", async () => {
    const { roomId, alice } = await pair();
    await alice.client.startFocus(roomId);
    const d = device(alice, roomId);
    await d.see();
    advance(25 * MIN + 1000);
    await alice.client.startBreak(roomId);
    expect((await shown(device(alice, roomId, d.saved)))?.minutes).toBe(25);
  });

  it("is not raised once the Break is over, but stays if it was up", async () => {
    const { roomId, alice } = await focused();
    await alice.client.logFocus(roomId);
    const up = device(alice, roomId);
    const card = await shown(up);
    advance(10 * MIN);
    expect((await up.see()).card).toEqual(card);
    expect((await device(alice, roomId).see()).pending).toBe(false);
    // Reloaded after the Break, only Together time keeps it.
    expect((await device(alice, roomId, up.saved).see()).pending).toBe(false);
  });

  it("goes at Close, for good on this device", async () => {
    const { roomId, alice } = await focused();
    await alice.client.logFocus(roomId);
    const d = device(alice, roomId);
    await shown(d);
    d.end.close();
    expect(await d.see()).toEqual({ pending: false });
    expect((await device(alice, roomId, d.saved).see()).pending).toBe(false);
  });

  it("goes at my next Focus", async () => {
    const { roomId, alice } = await focused();
    await alice.client.logFocus(roomId);
    const d = device(alice, roomId);
    await shown(d);
    await alice.client.startFocus(roomId);
    expect(await d.see()).toEqual({ pending: false });
  });

  it("counts a Focus whole when its lengths were saved halfway", async () => {
    const { roomId, alice } = await pair();
    await alice.client.startFocus(roomId);
    advance(10 * MIN);
    await alice.client.setTimerLengths(roomId, 25, 5);
    advance(15 * MIN + 1000);
    await alice.client.logFocus(roomId);
    expect((await shown(device(alice, roomId)))?.sentence).toBe("You focused for 25 minutes.");
  });

  it("leaves out the growth from those who finished later", async () => {
    const { roomId, alice, bob } = await pair();
    await alice.client.plant(roomId, 0, "carrot");
    await alice.store.set(`rooms/${roomId}/focusTotal`, 60);
    await alice.client.startFocus(roomId);
    advance(3 * MIN);
    await bob.client.startFocus(roomId);
    advance(22 * MIN + 1000);
    await alice.client.logFocus(roomId);
    advance(3 * MIN);
    await bob.client.logFocus(roomId);
    // Bob's minutes ripened it: mine took it from 60 to 85 of 100.
    const grew = (await shown(device(alice, roomId)))?.grew;
    expect(grew).toContain("Your carrot");
    expect(grew).not.toContain("ripe");
  });

  it("is there on a second device after joining a Break", async () => {
    const { roomId, alice, bob } = await focused();
    await alice.client.logFocus(roomId);
    await bob.client.logFocus(roomId);
    advance(MIN);
    await alice.client.joinBreak(roomId, bob.uid);
    expect((await shown(device(alice, roomId)))?.minutes).toBe(25);
  });

  it("is there on a second device after joining a Break, for a joined Focus", async () => {
    const { roomId, alice, bob } = await pair();
    await bob.client.startFocus(roomId);
    advance(10 * MIN);
    await alice.client.joinFocus(roomId, bob.uid);
    advance(15 * MIN + 1000);
    await alice.client.logFocus(roomId);
    advance(MIN);
    await alice.client.joinBreak(roomId, bob.uid);
    expect((await shown(device(alice, roomId)))?.minutes).toBe(15);
  });

  it("is not there on a second device for a Focus ended early for a Break", async () => {
    const { roomId, alice } = await pair();
    await alice.client.startFocus(roomId);
    advance(18 * MIN);
    await alice.client.stopTimer(roomId);
    advance(1000);
    await alice.client.startBreak(roomId);
    expect((await device(alice, roomId).see()).pending).toBe(false);
  });

  it("counts a Focus whole when its lengths were saved on a slow connection", async () => {
    const { roomId } = await pair();
    const slow = await signInVia("alice", (s) => ({ ...s, transaction: (path, next) => (advance(5000), s.transaction(path, next)) }));
    await slow.client.startFocus(roomId);
    advance(10 * MIN);
    await slow.client.setTimerLengths(roomId, 25, 5);
    // The bar goes on from where it was.
    const view = await waitFor(slow.client, roomId, (s) => roomView(s, slow.uid, now()));
    expect(signOf(view.members)!.left).toBeCloseTo(0.6, 1);
    advance(15 * MIN + 1000);
    await slow.client.logFocus(roomId);
    expect((await shown(device(slow, roomId)))?.sentence).toBe("You focused for 25 minutes.");
  });
});
