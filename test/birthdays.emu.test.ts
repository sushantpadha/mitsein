import { get, ref, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs } from "./people";

const denied = /permission/i;

describe("birthday rules", () => {
  it("let only its owner set it and only Members read it, until they leave", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const mallory = await signInAs("mallory");
    await alice.client.setBirthday(roomId, "02-29");
    await bob.see(roomId, (v) => v.members.some((m) => m.birthday === "02-29"));
    const all = `rooms/${roomId}/birthdays`, path = `${all}/${alice.uid}`;
    expect((await get(ref(bob.db, path))).val()).toBe("02-29");
    for (const p of [path, all]) await expect(get(ref(mallory.db, p))).rejects.toThrow(denied);
    await expect(set(ref(bob.db, path), "01-01")).rejects.toThrow(denied);
    await expect(set(ref(bob.db, path), null)).rejects.toThrow(denied);
    await expect(set(ref(mallory.db, path), "01-01")).rejects.toThrow(denied);
    await expect(set(ref(mallory.db, `${all}/${mallory.uid}`), "01-01")).rejects.toThrow(denied);
    const mine = ref(alice.db, path);
    for (const bad of ["02-30", "04-31", "06-31", "13-01", "00-01", "01-00", "1-1", "01-01x", "", 101, true, { m: 1 }]) await expect(set(mine, bad)).rejects.toThrow(denied);
    for (const ok of ["01-31", "04-30", "12-31", "02-28"]) await set(mine, ok);
    await alice.client.leaveRoom(roomId);
    expect((await get(ref(bob.db, path))).exists()).toBe(false);
    await expect(set(mine, "01-01")).rejects.toThrow(denied);
  });
});
