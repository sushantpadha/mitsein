import { describe, expect, it } from "vitest";
import { roomOf } from "./shared-people";
import { signInVia } from "./memory-people";

describe("leaving a Room", () => {
  it("writes nothing when the screen disconnects again, which the rules would refuse", async () => {
    let writes = 0;
    const { roomId, people } = await roomOf((name) => signInVia(name, (s) => ({ ...s, update: (...args) => (writes++, s.update(...args)) })), ["ana", "bo"]);
    const [, bo] = people;
    const presence = bo.client.connect(roomId, "desktop");
    await bo.client.leaveRoom(roomId);
    const before = writes;
    await presence.disconnect();
    expect(writes).toBe(before);
  });
});
