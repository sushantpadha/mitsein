import { ref, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith } from "./people";

describe("a Room's theme, by the rules", () => {
  it("can be the Eclipse Observatory, but nothing made up", async () => {
    const { roomId, people: [alice, bob] } = await roomWith("alice", "bob");
    await alice.client.setTheme(roomId, "eclipse");
    await bob.see(roomId, (v) => v.theme === "eclipse");
    await expect(set(ref(alice.db, `rooms/${roomId}/meta/theme`), "moth")).rejects.toThrow(/permission/i);
  });
});
