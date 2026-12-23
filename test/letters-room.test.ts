// Letters as their two ends see them. The memory store has no rules: what is refused is in letters.emu.test.ts.
import { describe, expect, it } from "vitest";
import { opensAt } from "../src/letters";
import { roomAlerts } from "../src/room-alerts";
import { increment } from "../src/store";
import { roomView, type RoomView } from "../src/view-model";
import { advance, now, roomWith, waitFor, type Person } from "./memory-people";

const H = 3_600_000;
const none = { online: false, break: false, invite: false, letter: true };
const see = (who: Person, roomId: string) => who.see(roomId, () => true);
const letters = (who: Person, roomId: string, n: number) => who.see(roomId, (v) => v.letters.length === n);
/** To the other side of `v`'s first Letter's opening. */
const toOpening = (v: RoomView, past = 1000) => advance(v.letters[0].opensAt - now() + past);

async function two() {
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  return { roomId, alice, bob };
}
/** A crop in the Pantry, grown by `who`. */
async function carrot(who: Person, roomId: string) {
  await who.client.plant(roomId, 0, "carrot");
  const id: string = (await who.store.get(`rooms/${roomId}/plots/0`)).id;
  await who.store.set(`rooms/${roomId}/focusTotal`, increment(1000));
  expect(await who.client.harvest(roomId, 0, id)).toBe("harvested");
  return id;
}

describe("Letters", () => {
  it("are on the way until their morning, then arrive, are read, kept and deleted", async () => {
    const { roomId, alice, bob } = await two();
    await bob.store.set(`rooms/${roomId}/members/${bob.uid}/tz`, "Asia/Kolkata");
    const sentAt = now();
    expect(await alice.client.sendLetter(roomId, bob.uid, "<b>Sleep well</b>")).toBe("sent");
    const coming = await letters(bob, roomId, 1);
    const [letter] = coming.letters;
    expect(letter).toMatchObject({ from: alice.uid, fromName: "Alice", arrived: false, read: false, inbox: false });
    expect(Math.abs(letter.opensAt - opensAt(sentAt + 60_000, "Asia/Kolkata"))).toBeLessThan(24 * H);
    expect(letter.opensAt - sentAt).toBeGreaterThanOrEqual(4 * H);
    expect(new Date(letter.opensAt).toISOString()).toMatch(/T00:30:00/);
    expect(JSON.stringify(coming)).not.toContain("Sleep well");
    expect(await bob.client.readLetter(roomId, letter.id)).toBe("early");
    // The sender has nothing to show for it.
    expect((await see(alice, roomId)).letters).toEqual([]);

    toOpening(coming, -1000);
    expect((await see(bob, roomId)).letters[0].arrived).toBe(false);
    advance(2000);
    const arrived = await see(bob, roomId);
    expect(arrived.letters[0]).toMatchObject({ arrived: true, inbox: true });
    expect(roomAlerts(coming, arrived, none, now())).toEqual(["A Letter from Alice has arrived"]);
    expect(roomAlerts(arrived, arrived, none, now())).toEqual([]);
    expect(roomAlerts(null, arrived, none, now())).toEqual([]);
    expect(roomAlerts(coming, arrived, { ...none, letter: false }, now())).toEqual([]);

    expect(await bob.client.readLetter(roomId, letter.id)).toEqual({ text: "<b>Sleep well</b>" });
    await bob.see(roomId, (v) => v.letters[0]?.read === true && !v.letters[0].inbox);
    // Kept: it reads again.
    expect(await bob.client.readLetter(roomId, letter.id)).toEqual({ text: "<b>Sleep well</b>" });
    await bob.client.deleteLetter(roomId, letter.id);
    await letters(bob, roomId, 0);
    expect(await bob.client.readLetter(roomId, letter.id)).toBe("gone");
    await bob.client.deleteLetter(roomId, letter.id);
  });

  it("open on the Room's morning for a reader with no zone stored", async () => {
    const { roomId, alice, bob } = await two();
    await alice.store.set(`rooms/${roomId}/meta/tz`, "Asia/Tokyo");
    await alice.client.sendLetter(roomId, bob.uid, "hi");
    expect(new Date((await letters(bob, roomId, 1)).letters[0].opensAt).toISOString()).toMatch(/T21:00:00/);
  });

  it("leave the Inbox when it is dismissed, and stay in the Mailbox", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.sendLetter(roomId, bob.uid, "hi");
    toOpening(await letters(bob, roomId, 1));
    await bob.client.dismissInbox(roomId);
    await bob.see(roomId, (v) => v.letters[0]?.arrived && !v.letters[0].inbox && !v.letters[0].read);
  });

  it("refuse an empty or too long Letter, and one to myself", async () => {
    const { roomId, alice, bob } = await two();
    await expect(alice.client.sendLetter(roomId, bob.uid, "  ")).rejects.toThrow();
    await expect(alice.client.sendLetter(roomId, bob.uid, "x".repeat(501))).rejects.toThrow();
    await expect(alice.client.sendLetter(roomId, alice.uid, "dear me")).rejects.toThrow();
    expect(await alice.client.sendLetter(roomId, bob.uid, "x".repeat(500))).toBe("sent");
  });

  it("take one thing out of the Pantry, with all its fields, as a keepsake", async () => {
    const { roomId, alice, bob } = await two();
    const id = await carrot(alice, roomId);
    // As a fish will have.
    await alice.store.set(`rooms/${roomId}/pantry/${id}/size`, 23);
    expect(await alice.client.sendLetter(roomId, bob.uid, "for you", id)).toBe("sent");
    await alice.see(roomId, (v) => !v.pantry.length);
    const coming = await letters(bob, roomId, 1);
    toOpening(coming);
    expect(await bob.client.readLetter(roomId, coming.letters[0].id)).toMatchObject({ text: "for you", item: { id, kind: "carrot", by: alice.uid, size: 23 } });
    await bob.client.deleteLetter(roomId, coming.letters[0].id);
    expect((await see(bob, roomId)).pantry).toEqual([]);
  });

  it("tell nothing about what is enclosed before they open", async () => {
    const { roomId, alice, bob } = await two();
    const id = await carrot(alice, roomId);
    await alice.client.sendLetter(roomId, bob.uid, "for you", id);
    await alice.client.sendLetter(roomId, bob.uid, "just words");
    const envelopes = Object.entries((await bob.store.get(`letters/${roomId}/${bob.uid}/envelopes`)) as Record<string, object>);
    expect(envelopes.map(([, e]) => Object.keys(e).sort())).toEqual([["from", "opensAt", "sentAt"], ["from", "opensAt", "sentAt"]]);
    expect(envelopes.map(([key]) => key)).not.toContain(id);
    expect(JSON.stringify((await letters(bob, roomId, 2)).letters)).not.toContain(id);
  });

  it("carry a fish with its size and who caught it", async () => {
    const { roomId, alice, bob } = await two();
    const fish = alice.client.newItemId(roomId);
    expect(await alice.client.keepFish(roomId, fish, "pike", 82)).toBe("kept");
    expect(await alice.client.sendLetter(roomId, bob.uid, "look at this", fish)).toBe("sent");
    await alice.see(roomId, (v) => !v.pantry.length);
    const coming = await letters(bob, roomId, 1);
    toOpening(coming);
    expect(await bob.client.readLetter(roomId, coming.letters[0].id)).toMatchObject({ item: { kind: "pike", size: 82, by: alice.uid } });
  });

  it("send nothing when the thing has been used, and one of two racing Letters wins", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "cara");
    const [alice, bob, cara] = people;
    const id = await carrot(alice, roomId);
    expect(await alice.client.consume(roomId, [id])).toBe(true);
    expect(await alice.client.sendLetter(roomId, bob.uid, "too late", id)).toBe("item-gone");
    expect((await see(bob, roomId)).letters).toEqual([]);
    const next = await carrot(cara, roomId);
    const results = await Promise.all([alice.client.sendLetter(roomId, bob.uid, "mine", next), cara.client.sendLetter(roomId, bob.uid, "no, mine", next)]);
    expect(results.sort()).toEqual(["item-gone", "sent"]);
    await letters(bob, roomId, 1);
  });

  it("go with their reader on leaving, and the ones they sent stay", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.sendLetter(roomId, bob.uid, "to bob");
    await bob.client.sendLetter(roomId, alice.uid, "to alice");
    await bob.client.leaveRoom(roomId);
    expect(await alice.store.get(`letters/${roomId}/${bob.uid}`)).toBeNull();
    await letters(alice, roomId, 1);
    await expect(alice.client.sendLetter(roomId, bob.uid, "gone?")).rejects.toThrow();
    // A Member who left doesn't stop their Letter being read.
    const mail = await waitFor(alice.client, roomId, (s) => (s.letters ? roomView(s, alice.uid, now() + 72 * H) : undefined));
    advance(72 * H);
    expect(mail.letters[0].arrived).toBe(true);
    expect(await alice.client.readLetter(roomId, mail.letters[0].id)).toEqual({ text: "to alice" });
  });

  it("keep their sender's name after they leave, on a fresh look", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.sendLetter(roomId, bob.uid, "bye");
    await alice.client.leaveRoom(roomId);
    await bob.see(roomId, (v) => v.members.length === 1 && v.letters[0]?.fromName === "Alice");
  });

  it("all go when the Room does", async () => {
    const { roomId, alice, bob } = await two();
    await alice.client.sendLetter(roomId, bob.uid, "to bob");
    await bob.client.sendLetter(roomId, alice.uid, "to alice");
    await bob.client.leaveRoom(roomId);
    await alice.client.leaveRoom(roomId);
    expect(await alice.store.get(`letters/${roomId}`)).toBeNull();
  });
});
