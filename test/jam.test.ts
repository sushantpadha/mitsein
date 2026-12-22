import { describe, expect, it } from "vitest";
import { roomWith } from "./memory-people";

describe("Jam link", () => {
  it("is absent on a Room that never set one", async () => {
    const { roomId, people } = await roomWith("alice");
    const v = await people[0].see(roomId, (v) => v.members.length === 1);
    expect(v.jamLink).toBeUndefined();
  });
});
