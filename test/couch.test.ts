import { describe, expect, it } from "vitest";
import { advance, roomWith } from "./memory-people";

describe("a Couch pick", () => {
  it("is over once the sitting is, and stays over when they sit again", async () => {
    const { roomId, people: [alice, bob] } = await roomWith("alice", "bob");
    for (const p of [alice, bob]) await p.client.startBreak(roomId);
    advance(1000);
    await alice.client.setCuddle(roomId, "blanket");
    const sat = await bob.see(roomId, (v) => v.cuddle === "blanket");
    expect(sat.cuddleOver).toBe(false);
    await bob.client.setBreakActivity(roomId, "stand");
    const up = await alice.see(roomId, (v) => v.members.some((m) => m.activity === "stand"));
    expect(up.cuddleOver).toBe(true);
    // What any open screen does on seeing that.
    await alice.client.setCuddle(roomId, null);
    await bob.client.setBreakActivity(roomId, "couch");
    const again = await alice.see(roomId, (v) => v.members.every((m) => m.activity === "couch"));
    expect(again.cuddle).toBeNull();
    expect(again.cuddleOver).toBe(false);
  });
});
