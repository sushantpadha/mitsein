import { ref, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { JAM_HOSTS } from "../src/jam";
import { roomWith } from "./people";

const denied = /permission_denied/i;

describe("Jam link", () => {
  it("any Member can set it, change it and clear it, and the others see that", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.setJam(roomId, 0, { label: "One", url: "https://open.spotify.com/jam/1" });
    expect((await bob.see(roomId, (v) => v.jams[0]?.url === "https://open.spotify.com/jam/1")).jams[0]).toEqual({ slot: 0, label: "One", url: "https://open.spotify.com/jam/1" });
    await bob.client.setJam(roomId, 0, { label: "Two", url: "https://open.spotify.com/jam/2" });
    await alice.see(roomId, (v) => v.jams[0]?.url === "https://open.spotify.com/jam/2");
    await bob.client.setJam(roomId, 0, null);
    expect((await alice.see(roomId, (v) => v.jams.length === 0)).jams).toEqual([]);
  });

  it("accepts https links to music sites only", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    for (const bad of ["http://example.com", "javascript:alert(1)", "ftp://example.com", "example.com", "https://", "https://a b", 42, "https://open.spotify.com/" + "a".repeat(500), "https://example.com", "https://open.spotify.com.evil.test/x", "https://open.spotify.com@evil.test", "https://openXspotify.com"])
      await expect(set(ref(alice.db, `rooms/${roomId}/meta/jamLink`), bad)).rejects.toThrow(denied);
  });

  it("cannot be set by someone outside the Room", async () => {
    const { roomId } = await roomWith("alice");
    const { signInAs } = await import("./people");
    const eve = await signInAs("eve");
    await expect(set(ref(eve.db, `rooms/${roomId}/meta/jamLink`), "https://youtu.be/x")).rejects.toThrow(denied);
  });

  it("the rules take every host the app allows", async () => {
    const { roomId, people } = await roomWith("alice");
    for (const host of JAM_HOSTS) await set(ref(people[0].db, `rooms/${roomId}/meta/jamLink`), `https://${host}/x`);
  });
});

describe("meta/jams", () => {
  it("any Member can add and remove a Jam, and concurrent adds get distinct slots", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const [slotA, slotB] = await Promise.all([
      alice.client.addJam(roomId, { label: "Alice", url: "https://open.spotify.com/jam/a" }),
      bob.client.addJam(roomId, { label: "Bob", url: "https://spotify.link/b" }),
    ]);
    expect(slotA).not.toBeNull();
    expect(slotB).not.toBeNull();
    expect(slotA).not.toBe(slotB);
    const v = await alice.see(roomId, (v) => v.jams.length === 2);
    expect(v.jams.map((j) => j.label).sort()).toEqual(["Alice", "Bob"]);

    await bob.client.setJam(roomId, slotA!, null);
    expect((await alice.see(roomId, (v) => v.jams.length === 1)).jams.map((j) => j.label)).toEqual(["Bob"]);
  });

  it("refuses a non-Spotify or http URL, a slot outside 0..3, an extra field, and an over-long label", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    const base = `rooms/${roomId}/meta/jams`;

    for (const bad of ["http://open.spotify.com/jam/1", "https://example.com/jam", "https://youtu.be/x", "https://open.spotify.com.evil.test/x", "https://open.spotify.com@evil.test"]) {
      await expect(set(ref(alice.db, `${base}/0`), { label: "Bad", url: bad })).rejects.toThrow(denied);
    }
    for (const slot of ["-1", "4", "foo"]) {
      await expect(set(ref(alice.db, `${base}/${slot}`), { label: "Bad", url: "https://open.spotify.com/jam/1" })).rejects.toThrow(denied);
    }
    await expect(set(ref(alice.db, `${base}/0`), { label: "Extra", url: "https://open.spotify.com/jam/1", extra: true })).rejects.toThrow(denied);
    await expect(set(ref(alice.db, `${base}/0`), { label: "a".repeat(41), url: "https://open.spotify.com/jam/1" })).rejects.toThrow(denied);
  });

  it("refuses a non-Member", async () => {
    const { roomId } = await roomWith("alice");
    const { signInAs } = await import("./people");
    const eve = await signInAs("eve");
    await expect(set(ref(eve.db, `rooms/${roomId}/meta/jams/0`), { label: "Eve", url: "https://open.spotify.com/jam/1" })).rejects.toThrow(denied);
  });
});
