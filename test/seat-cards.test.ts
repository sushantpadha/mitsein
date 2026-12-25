// The saved seat's card and what its buttons write (#117).
import { afterEach, describe, expect, it, vi } from "vitest";
import { advance, roomWith, signInAs } from "./memory-people";
import { El } from "./fake-dom";
import { pairId } from "../src/room-client";
import { sayNotNow, seatCardsView, takeBreak, TAP_GUARD_MS } from "../src/seat-cards";
import type { SeatCard } from "../src/seats";
import { chatMessages } from "../src/view-model";

const MIN = 60_000;

describe("the card on screen", () => {
  afterEach(() => void (vi.unstubAllGlobals(), vi.restoreAllMocks()));

  const card = (from: string): SeatCard => ({ game: "pool", from: [from], by: { [from]: [`${from}1`] }, keys: [`${from}1`], text: `${from} saved you a seat at the Pool table.` });

  it("takes no tap just after it is drawn, so a double tap can't answer the card that follows", () => {
    vi.stubGlobal("document", { createElement: (tag: string) => new El(tag) });
    let at = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => at);
    const answered: string[] = [];
    const view = seatCardsView({ sit: (c) => answered.push(`sit ${c.from[0]}`), no: (c) => answered.push(`no ${c.from[0]}`) });
    const el = view.el as unknown as El;
    const press = (i: number) => el.buttons()[i].click();
    view.update([card("alice")]);
    at += TAP_GUARD_MS;
    press(1);
    // The next card is under the same finger.
    view.update([card("cara")]);
    at += 100;
    press(1);
    press(0);
    expect(answered).toEqual(["no alice"]);
    at += TAP_GUARD_MS;
    // The same card again is no redraw.
    view.update([card("cara")]);
    press(0);
    expect(answered).toEqual(["no alice", "sit cara"]);
  });
});

describe("Not now", () => {
  it("is one Chat line for a sitting, from whichever device says it", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const laptop = await signInAs("bob");
    const lines = async () => {
      let n = -1;
      alice.client.watchChat(roomId, pairId(alice.uid, bob.uid), (c) => (n = chatMessages(c).filter((m) => m.text === "Not now, maybe later.").length));
      await new Promise((r) => setTimeout(r));
      return n;
    };
    const sitting = () => {
      const stand = alice.client.sitAtTable(roomId, "pool");
      return bob.see(roomId, (v) => !!v.members.find((m) => m.uid === alice.uid)!.sittings.pool).then(async (v) => {
        const keys = v.members.find((m) => m.uid === alice.uid)!.sittings.pool!;
        return { keys, stand };
      });
    };
    const first = await sitting();
    advance(2000);
    await sayNotNow(bob.client, roomId, bob.uid, alice.uid, first.keys);
    // Alice answers, and the other device still has the card.
    await alice.client.sendChat(roomId, pairId(alice.uid, bob.uid), "No worries.");
    advance(10 * MIN);
    await sayNotNow(laptop.client, roomId, laptop.uid, alice.uid, first.keys);
    expect(await lines()).toBe(1);
    // Alice opens the game again later.
    await first.stand();
    await bob.see(roomId, (v) => !v.members.find((m) => m.uid === alice.uid)!.sittings.pool);
    const second = await sitting();
    advance(2000);
    await sayNotNow(bob.client, roomId, bob.uid, alice.uid, second.keys);
    expect(await lines()).toBe(2);
  });
});

describe("Sit down with no timer", () => {
  const sit = async (left: number) => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    alice.client.connect(roomId, "desktop");
    bob.client.connect(roomId, "desktop");
    await alice.client.startBreak(roomId, "pool");
    alice.client.sitAtTable(roomId, "pool");
    advance(5 * MIN - left);
    const v = await bob.see(roomId, (v) => !!v.members.find((m) => m.uid === alice.uid)!.sittings.pool);
    await takeBreak(bob.client, roomId, v.members, { game: "pool", from: [alice.uid], by: {}, keys: [], text: "" });
    const after = await bob.see(roomId, (v) => v.members.find((m) => m.isMe)!.timer.phase === "break");
    return { mine: after.members.find((m) => m.isMe)!, theirs: after.members.find((m) => m.uid === alice.uid)! };
  };

  it("joins their Break while it has more than a minute to run", async () => {
    const { mine, theirs } = await sit(MIN + 5000);
    expect(mine.timer.endsAt).toBe(theirs.timer.endsAt);
    expect(mine.activity).toBe("pool");
  });

  it("starts my own Break in its last minute, so the game doesn't close at once", async () => {
    const { mine, theirs } = await sit(40_000);
    expect(mine.timer.endsAt).toBeGreaterThan(theirs.timer.endsAt! + 4 * MIN);
    expect(mine.activity).toBe("pool");
  });
});
