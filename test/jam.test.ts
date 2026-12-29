import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { JAM_HOSTS, jamUrl } from "../src/jam";
import { roomWith } from "./memory-people";

const rule: string = JSON.parse(readFileSync("database.rules.json", "utf8")).rules.rooms.$roomId.meta.jamLink[".validate"];
const allowedByRules = new RegExp(rule.slice(rule.indexOf("matches(/") + 9, rule.indexOf("/) &&")));

describe("Jam link", () => {
  it("is absent on a Room that never set one", async () => {
    const { roomId, people } = await roomWith("alice");
    const v = await people[0].see(roomId, (v) => v.members.length === 1);
    expect(v.jams).toEqual([]);
  });

  it("is allowed on music sites only, by the app and the rules alike", () => {
    for (const host of JAM_HOSTS) {
      expect(jamUrl(`https://${host}/x?y=1`)).toBe(`https://${host}/x?y=1`);
      expect(allowedByRules.test(`https://${host}/x?y=1`)).toBe(true);
    }
    for (const bad of ["https://example.com", "http://youtu.be/x", "https://youtube.com.evil.test/", "https://youtube.com@evil.test/", "https://openXspotify.com/", "javascript:alert(1)"]) {
      expect(jamUrl(bad)).toBeNull();
      expect(allowedByRules.test(bad)).toBe(false);
    }
    // What is saved is what the rules see.
    expect(jamUrl("HTTPS://Open.Spotify.com:443/jam")).toBe("https://open.spotify.com/jam");
  });

  it("saved earlier on another site is not offered", async () => {
    const { roomId, people } = await roomWith("alice");
    await people[0].store.set(`rooms/${roomId}/meta/jamLink`, "https://example.com/jam");
    expect((await people[0].see(roomId, (v) => v.members.length === 1)).jams).toEqual([]);
  });

  it("reads a legacy meta/jamLink as slot 0 and clears it when slot 0 is removed", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    await alice.store.set(`rooms/${roomId}/meta/jamLink`, "https://open.spotify.com/jam/old");
    expect((await alice.see(roomId, (v) => v.jams.length === 1)).jams).toEqual([
      { slot: 0, label: "Spotify Jam", url: "https://open.spotify.com/jam/old" },
    ]);
    await alice.client.setJam(roomId, 0, null);
    expect((await alice.see(roomId, (v) => v.jams.length === 0)).jams).toEqual([]);
    expect(await alice.store.get(`rooms/${roomId}/meta/jamLink`)).toBeNull();
  });

  it("assigns distinct slots when two Members add at once, and refuses a fifth", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const [slotA, slotB] = await Promise.all([
      alice.client.addJam(roomId, { label: "Alice", url: "https://open.spotify.com/jam/a" }),
      bob.client.addJam(roomId, { label: "Bob", url: "https://open.spotify.com/jam/b" }),
    ]);
    expect(slotA).not.toBeNull();
    expect(slotB).not.toBeNull();
    expect(slotA).not.toBe(slotB);
    const v = await alice.see(roomId, (v) => v.jams.length === 2);
    expect(v.jams.map((j) => j.label).sort()).toEqual(["Alice", "Bob"]);

    await alice.client.addJam(roomId, { label: "Three", url: "https://open.spotify.com/jam/3" });
    await bob.client.addJam(roomId, { label: "Four", url: "https://open.spotify.com/jam/4" });
    expect(await alice.client.addJam(roomId, { label: "Five", url: "https://open.spotify.com/jam/5" })).toBeNull();
    expect((await bob.see(roomId, (v) => v.jams.length === 4)).jams).toHaveLength(4);
  });

  it("preserves a legacy jamLink in slot 0 when adding another Jam", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    await alice.store.set(`rooms/${roomId}/meta/jamLink`, "https://open.spotify.com/jam/legacy");
    const slot = await alice.client.addJam(roomId, { label: "Second", url: "https://open.spotify.com/jam/2" });
    expect(slot).toBe(1);
    const v = await alice.see(roomId, (v) => v.jams.length === 2);
    expect(v.jams.map((j) => [j.slot, j.url])).toEqual([
      [0, "https://open.spotify.com/jam/legacy"],
      [1, "https://open.spotify.com/jam/2"],
    ]);
  });
});
