import { describe, expect, it } from "vitest";
import { cookingClient } from "../src/garden/cooking-client";
import { fishingClient } from "../src/garden/fishing-client";
import type { Store } from "../src/store";

/** A store that answers reads at once but never answers the request to clean up on a drop: a slow network. */
function slowAck() {
  const asked: string[] = [];
  const store = {
    get: async () => null,
    now: () => 1_000_000,
    onDisconnect: (path: string) => ({
      remove: () => (asked.push(path), new Promise<void>(() => {})),
      set: () => new Promise<void>(() => {}),
      cancel: () => new Promise<void>(() => {}),
    }),
  } as unknown as Store;
  return { store, asked };
}

describe("Taking up fishing or cooking", () => {
  it("is not held back by the database's answer about cleaning up on a drop, which is still asked for", async () => {
    const { store, asked } = slowAck();
    const fish = await fishingClient(store, () => "alice").fishingEntry("room");
    expect(fish).toMatchObject({ "fishing/alice": { pose: "idle" } });
    const cook = await cookingClient(store, () => "alice").cookingEntry("room");
    expect(cook).toHaveProperty(["cooking/alice"]);
    expect(asked).toEqual(["rooms/room/fishing/alice", "rooms/room/cooking/alice"]);
  });
});
