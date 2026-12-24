import { describe, expect, it } from "vitest";
import { roomWith } from "./memory-people";
import { pairId, type RawChat } from "../src/room-client";

const watch = (p: { client: { watchChat: (r: string, id: string, cb: (c: RawChat | null) => void, err?: (e: Error) => void) => () => void } }, roomId: string, id: string, pred: (c: RawChat | null) => boolean) =>
  new Promise<RawChat | null>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timed out")), 5000);
    const stop = p.client.watchChat(
      roomId,
      id,
      (c) => {
        if (!pred(c)) return;
        clearTimeout(t);
        queueMicrotask(stop);
        resolve(c);
      },
      reject,
    );
  });

describe("Chat ring buffer", () => {
  it("keeps the last 20 messages; the 21st overwrites the first", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const id = pairId(alice.uid, bob.uid);
    for (let i = 1; i <= 21; i++) await (i % 2 ? alice : bob).client.sendChat(roomId, id, `m${i}`);
    const c = await watch(alice, roomId, id, (c) => c?.seq === 21);
    expect(c!.messages![0]).toMatchObject({ text: "m21", from: alice.uid });
    expect(c!.messages![19]).toMatchObject({ text: "m20", from: bob.uid });
  });

  it("concurrent senders both get through", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const id = pairId(alice.uid, bob.uid);
    await Promise.all([alice.client.sendChat(roomId, id, "a"), bob.client.sendChat(roomId, id, "b")]);
    const c = await watch(alice, roomId, id, (c) => c?.seq === 2);
    expect(Object.values(c!.messages!).map((m) => m!.text).sort()).toEqual(["a", "b"]);
  });
});
