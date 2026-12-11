import { get, ref, serverTimestamp, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith } from "./people";
import { chatPath, GROUP_CHAT, pairId, type RawChat } from "../src/room-client";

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

describe("Pair Chat", () => {
  it("a message reaches the other Member of the pair", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const id = pairId(alice.uid, bob.uid);
    await alice.client.sendChat(roomId, id, "hi bob");
    const c = await watch(bob, roomId, id, (c) => c?.seq === 1);
    expect(c!.messages![0]).toMatchObject({ from: alice.uid, text: "hi bob" });
  });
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

  it("the rules refuse a wrong seq or key, a forged sender, and empty or long text", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const path = chatPath(roomId, pairId(alice.uid, bob.uid));
    const msg = (text = "hi", from = alice.uid) => ({ from, text, at: serverTimestamp() });
    const send = (changes: object) => update(ref(alice.db, path), changes);
    await expect(send({ seq: 2, "messages/0": msg() })).rejects.toThrow(/permission/i);
    await expect(send({ seq: 1, "messages/1": msg() })).rejects.toThrow(/permission/i);
    await expect(send({ "messages/0": msg() })).rejects.toThrow(/permission/i);
    await expect(send({ seq: 1 })).rejects.toThrow(/permission/i);
    await expect(send({ seq: 1, "messages/0": msg("hi", bob.uid) })).rejects.toThrow(/permission/i);
    await expect(send({ seq: 1, "messages/0": msg("") })).rejects.toThrow(/permission/i);
    await expect(send({ seq: 1, "messages/0": msg("x".repeat(201)) })).rejects.toThrow(/permission/i);
    await send({ seq: 1, "messages/0": msg("x".repeat(200)) });
    await expect(send({ seq: 2, "messages/0": msg() })).rejects.toThrow(/permission/i);
    await send({ seq: 2, "messages/1": msg() });
  });

  it("nobody can delete or reset a chat while the Room lives", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "carol");
    const [alice, bob] = people;
    const pair = chatPath(roomId, pairId(alice.uid, bob.uid));
    const group = chatPath(roomId, GROUP_CHAT);
    await alice.client.sendChat(roomId, pairId(alice.uid, bob.uid), "hi");
    await alice.client.sendChat(roomId, GROUP_CHAT, "hi");
    for (const path of [pair, `${pair}/seq`, `${pair}/messages`, `${pair}/messages/0`, group, `${group}/seq`, `${group}/messages/0`]) {
      await expect(update(ref(bob.db), { [path]: null })).rejects.toThrow(/permission/i);
    }
  });
});

describe("Pair Chat privacy and archiving", () => {
  it("a third Member can't read or write a Pair Chat", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "carol");
    const [alice, bob, carol] = people;
    const id = pairId(alice.uid, bob.uid);
    await alice.client.sendChat(roomId, id, "just us");
    await expect(get(ref(carol.db, chatPath(roomId, id)))).rejects.toThrow(/permission/i);
    await expect(carol.client.sendChat(roomId, id, "hey")).rejects.toThrow(/permission/i);
  });

  it("a pair id must be sorted", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const wrong = [alice.uid, bob.uid].sort().reverse().join("_");
    await expect(alice.client.sendChat(roomId, wrong, "hi")).rejects.toThrow(/permission/i);
  });

  it("when a Member leaves, nobody can write their Pair Chat but both can read it; rejoining revives it", async () => {
    const { roomId, joinKey, people } = await roomWith("alice", "bob", "carol");
    const [alice, , carol] = people;
    const id = pairId(alice.uid, carol.uid);
    await carol.client.sendChat(roomId, id, "bye soon");
    await carol.client.leaveRoom(roomId);
    await expect(alice.client.sendChat(roomId, id, "come back")).rejects.toThrow(/permission/i);
    await expect(carol.client.sendChat(roomId, id, "one more")).rejects.toThrow(/permission/i);
    expect((await get(ref(alice.db, chatPath(roomId, id)))).val().seq).toBe(1);
    expect((await get(ref(carol.db, chatPath(roomId, id)))).val().seq).toBe(1);
    await carol.client.joinRoom(joinKey);
    await alice.client.sendChat(roomId, id, "welcome back");
    expect((await get(ref(carol.db, chatPath(roomId, id)))).val().seq).toBe(2);
  });

  it("the last Member out deletes the Pair Chats with the Room", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const id = pairId(alice.uid, bob.uid);
    await alice.client.sendChat(roomId, id, "hi");
    await bob.client.leaveRoom(roomId);
    await alice.client.leaveRoom(roomId);
    expect((await get(ref(alice.db, chatPath(roomId, id)))).exists()).toBe(false);
  });

  it("a Member can't delete the Pair Chats while the Room lives", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    await expect(update(ref(people[0].db), { [`pairChats/${roomId}`]: null })).rejects.toThrow(/permission/i);
  });
});

describe("Group Chat", () => {
  it("current Members write and read it; others can't", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "carol");
    const [alice, , carol] = people;
    await alice.client.sendChat(roomId, GROUP_CHAT, "hello all");
    const v = await carol.see(roomId, (v) => v.groupChat?.seq === 1);
    expect(v.groupChat!.messages![0]).toMatchObject({ text: "hello all" });
    await carol.client.leaveRoom(roomId);
    await expect(carol.client.sendChat(roomId, GROUP_CHAT, "hi")).rejects.toThrow(/permission/i);
    await expect(get(ref(carol.db, chatPath(roomId, GROUP_CHAT)))).rejects.toThrow(/permission/i);
  });
});

describe("Unread", () => {
  it("sending marks the chat read for me; markRead stores seq per Member", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const id = pairId(alice.uid, bob.uid);
    await alice.client.sendChat(roomId, id, "hi");
    await alice.see(roomId, (v) => v.lastRead[id] === 1);
    await bob.see(roomId, (v) => v.lastRead[id] === undefined);
    await bob.client.markRead(roomId, id, 1);
    await bob.see(roomId, (v) => v.lastRead[id] === 1);
    await expect(update(ref(bob.db), { [`rooms/${roomId}/members/${alice.uid}/lastRead/${id}`]: 0 })).rejects.toThrow(/permission/i);
  });
});
