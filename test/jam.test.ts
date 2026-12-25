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
    expect(v.jamLink).toBeUndefined();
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
    expect((await people[0].see(roomId, (v) => v.members.length === 1)).jamLink).toBeUndefined();
  });
});
