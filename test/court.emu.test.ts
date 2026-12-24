import { ref, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith } from "./people";

const denied = /permission/i;

describe("Doom Castle's secret, by the rules", () => {
  it("runs for two Members, then stays until the theme changes", async () => {
    const { roomId, people: [alice, bob] } = await roomWith("alice", "bob");
    await alice.client.setTheme(roomId, "court");
    await alice.client.invokeCourt(roomId);
    await bob.see(roomId, (v) => !!v.ritual);
    await bob.client.invokeCourt(roomId);
    const seen = (await alice.see(roomId, (v) => v.ritual?.started != null)).ritual!;
    expect(seen).toMatchObject({ first: alice.uid, second: bob.uid });
    // The rest of the Room's settings can still change meanwhile.
    await bob.client.setTimeZone(roomId, "Asia/Tokyo");
    await alice.client.setTheme(roomId, "lofi");
    expect((await bob.see(roomId, (v) => v.theme === "lofi")).ritual).toBeNull();
  });

  it("can't be done alone, for someone else, at a made-up time, in another theme or from outside", async () => {
    const { roomId, people: [alice, bob] } = await roomWith("alice", "bob");
    const { people: [stranger] } = await roomWith("carol");
    const ritual = (who: typeof alice) => ref(who.db, `rooms/${roomId}/meta/ritual`);
    await expect(set(ritual(alice), { first: alice.uid, at: serverTimestamp() })).rejects.toThrow(denied);
    await alice.client.setTheme(roomId, "court");
    await expect(set(ritual(alice), { first: bob.uid, at: serverTimestamp() })).rejects.toThrow(denied);
    await expect(set(ritual(alice), { first: alice.uid, at: 5 })).rejects.toThrow(denied);
    await expect(set(ritual(alice), { first: alice.uid, at: serverTimestamp(), second: bob.uid, started: serverTimestamp() })).rejects.toThrow(denied);
    await expect(set(ritual(alice), { first: alice.uid, at: serverTimestamp(), more: "x" })).rejects.toThrow(denied);
    await expect(set(ritual(stranger), { first: stranger.uid, at: serverTimestamp() })).rejects.toThrow(denied);
    await alice.client.invokeCourt(roomId);
    await bob.see(roomId, (v) => !!v.ritual);
    await expect(update(ritual(alice), { second: alice.uid, started: serverTimestamp() })).rejects.toThrow(denied);
    await expect(update(ritual(alice), { second: bob.uid, started: serverTimestamp() })).rejects.toThrow(denied);
    await expect(update(ritual(bob), { second: bob.uid, started: 5 })).rejects.toThrow(denied);
    await update(ritual(bob), { second: bob.uid, started: serverTimestamp() });
    await expect(set(ritual(bob), { first: bob.uid, at: serverTimestamp() })).rejects.toThrow(denied);
  });
});
