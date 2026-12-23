// The Letters rules, as the attacker. The emulator's clock can't be moved, so a Letter that has already opened is put
// there with the emulator's admin token, which skips the rules.
import { get, ref, remove, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { emulatorConfig } from "../src/dev";
import { roomWith, signInAs, type Person } from "./people";

const denied = /permission/i;
const H = 3_600_000;
const id = "a".repeat(20), other = "b".repeat(20);
const ns = new URL(emulatorConfig.databaseURL).hostname.split(".")[0];

async function asAdmin(path: string, value: unknown) {
  const res = await fetch(`http://127.0.0.1:9000/${path}.json?ns=${ns}`, { method: "PUT", headers: { Authorization: "Bearer owner" }, body: JSON.stringify(value) });
  expect(res.ok).toBe(true);
}
const box = (roomId: string, reader: Person) => `letters/${roomId}/${reader.uid}`;
/** A Letter from `from` to `to` that opened a second ago. */
async function opened(roomId: string, from: Person, to: Person, key = other) {
  await asAdmin(`${box(roomId, to)}/envelopes/${key}`, { from: from.uid, sentAt: Date.now() - 10 * H, opensAt: Date.now() - 1000 });
  await asAdmin(`${box(roomId, to)}/bodies/${key}`, { text: "opened" });
}
/** The raw two-part write a send is, with anything overridden. */
function send(who: Person, roomId: string, to: Person, key = id, envelope: object = {}, body: unknown = { text: "secret" }, also: object = {}) {
  return update(ref(who.db), {
    [`${box(roomId, to)}/envelopes/${key}`]: { from: who.uid, sentAt: serverTimestamp(), opensAt: Date.now() + 5 * H, ...envelope },
    [`${box(roomId, to)}/bodies/${key}`]: body,
    ...also,
  });
}
const read = (who: Person, path: string) => get(path ? ref(who.db, path) : ref(who.db));

async function three() {
  const { roomId, joinKey, people } = await roomWith("alice", "bob", "cara");
  const [alice, bob, cara] = people;
  return { roomId, joinKey, alice, bob, cara, mallory: await signInAs("mallory") };
}

describe("Letter rules", () => {
  it("a round trip: sent with a thing from the Pantry, seen coming, read once open, deleted", async () => {
    const { roomId, alice, bob } = await three();
    await alice.client.plant(roomId, 0, "carrot");
    const crop: string = (await alice.store.get(`rooms/${roomId}/plots/0`)).id;
    await set(ref(alice.db, `rooms/${roomId}/focusTotal`), 100);
    await alice.client.harvest(roomId, 0, crop);
    expect(await alice.client.sendLetter(roomId, bob.uid, "for you", crop)).toBe("sent");
    const coming = await bob.see(roomId, (v) => v.letters.length === 1 && !v.pantry.length);
    const sent = coming.letters[0].id;
    expect(sent).not.toBe(crop);
    expect(coming.letters[0]).toMatchObject({ from: alice.uid, arrived: false });
    expect(await bob.client.readLetter(roomId, sent)).toBe("early");
    await expect(read(bob, `${box(roomId, bob)}/bodies/${sent}`)).rejects.toThrow(denied);
    expect(await alice.client.sendLetter(roomId, bob.uid, "again", crop)).toBe("item-gone");

    await opened(roomId, alice, bob);
    expect(await bob.client.readLetter(roomId, other)).toEqual({ text: "opened" });
    await bob.see(roomId, (v) => v.letters.some((l) => l.id === other && l.read));
    await bob.client.deleteLetter(roomId, other);
    await bob.client.deleteLetter(roomId, other);
    await bob.client.deleteLetter(roomId, sent);
    await bob.see(roomId, (v) => !v.letters.length);
  });

  it("refuse the body before it opens, to everyone, by any path", async () => {
    const { roomId, alice, bob, cara, mallory } = await three();
    await send(alice, roomId, bob);
    const paths = ["", "letters", `letters/${roomId}`, box(roomId, bob), `${box(roomId, bob)}/bodies`, `${box(roomId, bob)}/bodies/${id}`, `${box(roomId, bob)}/bodies/${id}/text`];
    for (const who of [bob, alice, cara, mallory]) for (const path of paths) await expect(read(who, path), `${who.name} ${path}`).rejects.toThrow(denied);
    expect((await read(bob, `${box(roomId, bob)}/envelopes`)).val()[id].from).toBe(alice.uid);
  });

  it("show it to the reader alone, opened or not", async () => {
    const { roomId, alice, bob, cara, mallory } = await three();
    await send(alice, roomId, bob);
    await opened(roomId, alice, bob);
    expect((await read(bob, `${box(roomId, bob)}/bodies/${other}`)).val()).toEqual({ text: "opened" });
    await set(ref(bob.db, `${box(roomId, bob)}/read/${other}`), true);
    for (const who of [alice, cara, mallory])
      for (const path of ["envelopes", `envelopes/${other}`, `envelopes/${id}`, `envelopes/${other}/opensAt`, `bodies/${other}`, `bodies/${id}`, "read"])
        await expect(read(who, `${box(roomId, bob)}/${path}`), `${who.name} ${path}`).rejects.toThrow(denied);
    // Not even the reader gets the whole list of bodies.
    await expect(read(bob, `${box(roomId, bob)}/bodies`)).rejects.toThrow(denied);
    await expect(set(ref(alice.db, `${box(roomId, bob)}/read/${other}`), true)).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `${box(roomId, bob)}/read/${other}`), "yes")).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `${box(roomId, bob)}/read/${"c".repeat(20)}`), true)).rejects.toThrow(denied);
  });

  it("let nobody move the opening, or change, recreate or split a sent Letter", async () => {
    const { roomId, alice, bob, cara, mallory } = await three();
    await send(alice, roomId, bob);
    const b = box(roomId, bob), past = Date.now() - 1000;
    for (const who of [bob, alice, cara, mallory]) {
      await expect(set(ref(who.db, `${b}/envelopes/${id}/opensAt`), past)).rejects.toThrow(denied);
      await expect(update(ref(who.db, `${b}/envelopes/${id}`), { opensAt: past })).rejects.toThrow(denied);
      await expect(set(ref(who.db, `${b}/envelopes/${id}`), { from: who.uid, sentAt: serverTimestamp(), opensAt: Date.now() + 5 * H })).rejects.toThrow(denied);
      await expect(set(ref(who.db, `${b}/bodies/${id}/text`), "changed")).rejects.toThrow(denied);
      await expect(set(ref(who.db, `${b}/bodies/${id}`), { text: "changed" })).rejects.toThrow(denied);
      // One half without the other.
      await expect(remove(ref(who.db, `${b}/envelopes/${id}`))).rejects.toThrow(denied);
      await expect(remove(ref(who.db, `${b}/bodies/${id}`))).rejects.toThrow(denied);
      await expect(remove(ref(who.db, `${b}/bodies/${id}/text`))).rejects.toThrow(denied);
      await expect(send(who, roomId, bob)).rejects.toThrow(denied);
    }
    for (const who of [alice, cara, mallory]) {
      await expect(update(ref(who.db), { [`${b}/envelopes/${id}`]: null, [`${b}/bodies/${id}`]: null })).rejects.toThrow(denied);
      await expect(remove(ref(who.db, b))).rejects.toThrow(denied);
      await expect(remove(ref(who.db, `letters/${roomId}`))).rejects.toThrow(denied);
    }
    // The reader may delete it whole. What was in it is gone, and the id can't come back already open.
    await update(ref(bob.db), { [`${b}/envelopes/${id}`]: null, [`${b}/bodies/${id}`]: null });
    await expect(set(ref(bob.db, `${b}/envelopes/${id}`), { from: alice.uid, sentAt: serverTimestamp(), opensAt: past })).rejects.toThrow(denied);
    await expect(send(alice, roomId, bob, id, { opensAt: past })).rejects.toThrow(denied);
    await expect(send(bob, roomId, bob, id)).rejects.toThrow(denied);
    await expect(send(bob, roomId, bob, id, { from: alice.uid })).rejects.toThrow(denied);
  });

  it("take only a whole Letter, from me, between Members, stamped now, in shape", async () => {
    const { roomId, alice, bob, cara, mallory } = await three();
    const b = box(roomId, bob);
    const envelope = { from: alice.uid, sentAt: serverTimestamp(), opensAt: Date.now() + 5 * H };
    await expect(set(ref(alice.db, `${b}/envelopes/${id}`), envelope)).rejects.toThrow(denied);
    await expect(set(ref(alice.db, `${b}/bodies/${id}`), { text: "hi" })).rejects.toThrow(denied);
    const bad: [string, object, unknown?][] = [
      ["another's name", { from: cara.uid }],
      ["sent earlier", { sentAt: Date.now() - 60_000 }],
      ["opens at once", { opensAt: Date.now() }],
      ["opens in the past", { opensAt: Date.now() - H }],
      ["under four hours", { opensAt: Date.now() + 4 * H - 60_000 }],
      ["over three days", { opensAt: Date.now() + 73 * H }],
      ["no opening", { opensAt: null }],
      ["text as opening", { opensAt: "soon" }],
      ["an extra field", { peek: true }],
      ["no words", {}, { text: "" }],
      ["too long", {}, { text: "x".repeat(501) }],
      ["a number", {}, { text: 5 }],
      ["no text", {}, { note: "hi" }],
      ["a bare string", {}, "hi"],
      ["an extra body field", {}, { text: "hi", more: "x" }],
    ];
    for (const [name, env, body] of bad) await expect(send(alice, roomId, bob, id, env, body ?? { text: "hi" }), name).rejects.toThrow(denied);
    await expect(send(alice, roomId, bob, "short")).rejects.toThrow(denied);
    await expect(send(mallory, roomId, bob)).rejects.toThrow(denied);
    await expect(send(alice, roomId, mallory)).rejects.toThrow(denied);
    await send(alice, roomId, bob, id, {}, { text: "x".repeat(500) });
  });

  it("tie what is enclosed to the Pantry item that leaves in the same write", async () => {
    const { roomId, alice, bob, cara } = await three();
    const pantry = `rooms/${roomId}/pantry/${id}`;
    const stored = { kind: "carrot", by: alice.uid, at: Date.now() - H };
    await asAdmin(pantry, stored);
    const item = { id, ...stored };
    const gone = { [pantry]: null };
    const tried = (what: object, also: object = gone) => send(alice, roomId, bob, other, {}, { text: "hi", item: what }, also);
    await expect(tried(item, {}), "left in the Pantry").rejects.toThrow(denied);
    await expect(tried({ ...item, id: other }), "another item's id").rejects.toThrow(denied);
    await expect(tried({ ...item, kind: "sunflower" })).rejects.toThrow(denied);
    await expect(tried({ ...item, by: bob.uid })).rejects.toThrow(denied);
    await expect(tried({ ...item, at: stored.at - 1 })).rejects.toThrow(denied);
    await expect(tried({ ...item, size: 99 })).rejects.toThrow(denied);
    await expect(tried({ ...item, extra: "x" })).rejects.toThrow(denied);
    await expect(tried({ id, kind: "carrot" })).rejects.toThrow(denied);
    await expect(tried({ id }), "only an id").rejects.toThrow(denied);
    await expect(tried({ id: `${id}/kind` }), "a path for an id").rejects.toThrow(denied);
    await expect(tried({ ...item, id: "c".repeat(20) }, {}), "never in the Pantry").rejects.toThrow(denied);
    await tried(item);
    expect((await read(alice, pantry)).val()).toBeNull();
    await expect(send(alice, roomId, cara, id, {}, { text: "hi", item }, gone), "used once").rejects.toThrow(denied);
  });

  it("tell the reader nothing by what they may delete, sealed as the app sends them", async () => {
    const { roomId, alice, bob } = await three();
    const pantry = `rooms/${roomId}/pantry/${id}`;
    await asAdmin(pantry, { kind: "carrot", by: alice.uid, at: Date.now() - H });
    await alice.client.sendLetter(roomId, bob.uid, "with", id);
    await alice.client.sendLetter(roomId, bob.uid, "without");
    const b = box(roomId, bob);
    const sent = Object.keys((await read(bob, `${b}/envelopes`)).val());
    expect(sent).toHaveLength(2);
    expect(sent).not.toContain(id);
    // Naming every part the reader knows of, whether or not there is an item, is refused alike.
    for (const key of sent)
      for (const parts of [["text"], ["item"], ["text", "item"], ["text", "item/id", "item/kind", "item/by", "item/at"]]) {
        const changes = { [`${b}/envelopes/${key}`]: null, ...Object.fromEntries(parts.map((p) => [`${b}/bodies/${key}/${p}`, null])) };
        await expect(update(ref(bob.db), changes), parts.join()).rejects.toThrow(denied);
      }
    for (const key of sent) await bob.client.deleteLetter(roomId, key);
    expect((await read(bob, `${b}/envelopes`)).val()).toBeNull();
  });

  it("keep a fish's size with it", async () => {
    const { roomId, alice, bob } = await three();
    const pantry = `rooms/${roomId}/pantry/${id}`;
    const stored = { kind: "pike", by: alice.uid, at: Date.now() - H, size: 23 };
    await asAdmin(pantry, stored);
    const tried = (item: object) => send(alice, roomId, bob, id, {}, { text: "hi", item }, { [pantry]: null });
    await expect(tried({ id, kind: stored.kind, by: stored.by, at: stored.at })).rejects.toThrow(denied);
    await expect(tried({ id, ...stored, size: 24 })).rejects.toThrow(denied);
    await tried({ id, ...stored });
  });

  it("lose the Letters to a Member who leaves, and all of them with the Room, and nothing else", async () => {
    const { roomId, joinKey, alice, bob, cara } = await three();
    await send(alice, roomId, bob);
    await send(bob, roomId, alice, other);
    // Only the last Member, and only together with the Room.
    await expect(remove(ref(alice.db, `letters/${roomId}`))).rejects.toThrow(denied);
    await bob.client.leaveRoom(roomId);
    await expect(read(bob, `${box(roomId, bob)}/envelopes`)).rejects.toThrow(denied);
    // Back again: nothing is waiting, and what was sent stays put.
    await bob.client.joinRoom(joinKey);
    expect((await read(bob, `${box(roomId, bob)}/envelopes`)).val()).toBeNull();
    expect((await read(alice, `${box(roomId, alice)}/envelopes`)).val()).toHaveProperty(other);
    await bob.client.leaveRoom(roomId);
    await cara.client.leaveRoom(roomId);
    await expect(remove(ref(alice.db, `letters/${roomId}`))).rejects.toThrow(denied);
    // A Letter left for someone who has gone, as an older build would leave one.
    await opened(roomId, alice, cara);
    await alice.client.leaveRoom(roomId);
    const left = await fetch(`http://127.0.0.1:9000/letters/${roomId}.json?ns=${ns}`, { headers: { Authorization: "Bearer owner" } });
    expect(await left.json()).toBeNull();
  });

  it("keep a Member's time zone their own", async () => {
    const { roomId, alice, bob } = await three();
    await set(ref(bob.db, `rooms/${roomId}/members/${bob.uid}/tz`), "Asia/Kolkata");
    await expect(set(ref(alice.db, `rooms/${roomId}/members/${bob.uid}/tz`), "UTC")).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `rooms/${roomId}/members/${bob.uid}/tz`), "not a zone")).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `rooms/${roomId}/members/${bob.uid}/tz`), "x".repeat(65))).rejects.toThrow(denied);
  });
});
