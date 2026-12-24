import { describe, it } from "vitest";
import { roomWith, type Person } from "./memory-people";

/** Opens a connection for `p` and waits until `other` sees them not Offline. */
async function online(roomId: string, p: Person, other: Person) {
  p.client.connect(roomId, "desktop");
  await other.see(roomId, (v) => v.members.some((m) => m.uid === p.uid && m.presence !== "offline"));
}

describe("Physical Actions", () => {
  it("Dismiss clears them with everything else", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await online(roomId, bob, alice);
    await alice.client.sendPhysical(roomId, bob.uid, "kiss");
    await bob.see(roomId, (v) => v.physical.length === 1);
    await bob.client.dismissInbox(roomId);
    await bob.see(roomId, (v) => v.physical.length === 0);
  });
});
