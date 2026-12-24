import { describe, expect, it } from "vitest";
import { RITUAL_WINDOW } from "../src/room-client";
import { advance, roomWith } from "./memory-people";

describe("Doom Castle's secret", () => {
  const castle = async () => {
    const r = await roomWith("alice", "bob");
    await r.people[0].client.setTheme(r.roomId, "court");
    return r;
  };

  it("takes two different Members within 30 seconds, and starts at the same moment for both", async () => {
    const { roomId, people: [alice, bob] } = await castle();
    await alice.client.invokeCourt(roomId);
    await alice.client.invokeCourt(roomId);
    const waiting = (await bob.see(roomId, (v) => !!v.ritual)).ritual!;
    expect(waiting.first).toBe(alice.uid);
    expect(waiting.started).toBeUndefined();
    await bob.client.invokeCourt(roomId);
    const seen = (await alice.see(roomId, (v) => v.ritual?.started != null)).ritual!;
    expect(seen).toMatchObject({ first: alice.uid, second: bob.uid });
    expect((await bob.see(roomId, (v) => v.ritual?.started != null)).ritual).toEqual(seen);
  });

  it("starts the wait again when the second Member is too late", async () => {
    const { roomId, people: [alice, bob] } = await castle();
    await alice.client.invokeCourt(roomId);
    advance(RITUAL_WINDOW + 1000);
    await bob.client.invokeCourt(roomId);
    const seen = (await alice.see(roomId, (v) => v.ritual?.first === bob.uid)).ritual!;
    expect(seen.started).toBeUndefined();
  });

  it("does nothing in another theme, and another theme undoes it", async () => {
    const { roomId, people: [alice, bob] } = await castle();
    await alice.client.invokeCourt(roomId);
    await bob.client.invokeCourt(roomId);
    await alice.see(roomId, (v) => v.ritual?.started != null);
    await bob.client.setTheme(roomId, "beach");
    await alice.client.invokeCourt(roomId);
    expect((await alice.see(roomId, (v) => v.theme === "beach")).ritual).toBeNull();
    await bob.client.setTheme(roomId, "court");
    expect((await alice.see(roomId, (v) => v.theme === "court")).ritual).toBeNull();
  });
});
