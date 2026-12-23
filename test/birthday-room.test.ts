import { describe, expect, it } from "vitest";
import { dayOf } from "../src/calendar";
import { advance, now, roomWith } from "./memory-people";

const of = <T extends { uid: string }>(v: { members: T[] }, uid: string) => v.members.find((m) => m.uid === uid)!;

describe("birthdays in a Room", () => {
  it("show to every Member on the day, several at once, and can be cleared", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const tz = (await bob.see(roomId, (v) => v.members.length === 2)).tz;
    const today = dayOf(now(), tz).slice(5);
    await alice.client.setBirthday(roomId, today);
    await bob.client.setBirthday(roomId, today);
    for (const who of people) {
      const view = await who.see(roomId, (v) => v.members.every((m) => m.isBirthday));
      expect(of(view, alice.uid).birthday).toBe(today);
    }
    await alice.client.setBirthday(roomId, null);
    const view = await bob.see(roomId, (v) => !of(v, alice.uid).isBirthday);
    expect(of(view, alice.uid).birthday).toBeUndefined();
    expect(of(view, bob.uid).isBirthday).toBe(true);
    advance(48 * 60 * 60_000);
    await bob.see(roomId, (v) => !of(v, bob.uid).isBirthday, now);
  });

  it("refuse a day that doesn't exist", async () => {
    const { roomId, people } = await roomWith("alice");
    await expect(people[0].client.setBirthday(roomId, "02-30")).rejects.toThrow();
  });

  it("go when their Member leaves", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await bob.client.setBirthday(roomId, "07-21");
    await alice.see(roomId, (v) => v.members.some((m) => m.birthday === "07-21"));
    await bob.client.leaveRoom(roomId);
    await alice.see(roomId, (v) => v.members.length === 1);
    expect(await alice.store.get(`rooms/${roomId}/birthdays`)).toBeNull();
  });
});
