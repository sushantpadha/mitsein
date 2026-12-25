import { ref, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { JAM_HOSTS } from "../src/jam";
import { roomWith } from "./people";

const denied = /permission_denied/i;

describe("Jam link", () => {
  it("any Member can set it, change it and clear it, and the others see that", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.setJamLink(roomId, "https://open.spotify.com/jam/1");
    expect((await bob.see(roomId, (v) => v.jamLink === "https://open.spotify.com/jam/1")).jamLink).toBe("https://open.spotify.com/jam/1");
    await bob.client.setJamLink(roomId, "https://open.spotify.com/jam/2");
    await alice.see(roomId, (v) => v.jamLink === "https://open.spotify.com/jam/2");
    await bob.client.setJamLink(roomId, null);
    expect((await alice.see(roomId, (v) => v.jamLink === undefined)).jamLink).toBeUndefined();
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
