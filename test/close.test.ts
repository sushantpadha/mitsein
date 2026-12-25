// Being close: the Couch's shared pick, petting at once, and animals that are named and remember.
import { describe, expect, it } from "vitest";
import { cuddleOn } from "../src/couch";
import { befriend, BOND_DAYS, cleanName, pettingWith, TOGETHER_MS } from "../src/farm/bond";
import { herd } from "../src/farm/herd";
import { STANDS } from "../src/farm/layout";
import type { MemberView } from "../src/view-model";
import { advance, roomWith } from "./memory-people";

describe("The Couch", () => {
  it("shows a pick while two who were on that Break sit there, and never brings an old one back", () => {
    const sitter = (x: number, breakSince: number, pose = "couch") => ({ where: { scene: "room", pose, at: { x, y: 105 } }, breakSince }) as MemberView;
    const pick = { kind: "lean" as const, by: "a", at: 100 };
    expect(cuddleOn(pick, [sitter(60, 50), sitter(75, 80)])).toBe("lean");
    // A third who sits down later is in it too.
    expect(cuddleOn(pick, [sitter(60, 50), sitter(75, 80), sitter(90, 200)])).toBe("lean");
    expect(cuddleOn(pick, [sitter(60, 50)])).toBeNull();
    expect(cuddleOn(pick, [sitter(60, 50), sitter(75, 80, "stand")])).toBeNull();
    expect(cuddleOn(pick, [sitter(60, 200), sitter(75, 80)])).toBeNull();
    expect(cuddleOn({ ...pick, kind: "nap" as never }, [sitter(60, 50), sitter(75, 80)])).toBeNull();
  });
});

describe("Animals that remember", () => {
  it("count a day once, and only ever up", () => {
    expect(befriend(null, 20000)).toEqual({ days: 1, day: 20000 });
    expect(befriend({ days: 1, day: 20000 }, 20000)).toBeUndefined();
    expect(befriend({ days: 4, day: 20000 }, 19999)).toBeUndefined();
    expect(befriend({ days: 4, day: 20000 }, 20009)).toEqual({ days: 5, day: 20009 });
  });

  it("tidy a typed name", () => {
    expect(cleanName("  Sir   Moos-a-lot the Third ")).toBe("Sir Moos-a-lot t");
    expect(cleanName("   ")).toBe("");
  });

  it("tell two pets at once from one after another", () => {
    const pet = (at: number, animal = "cow-1" as const) => ({ animal, kind: "pet" as const, at });
    expect(pettingWith({ a: pet(1000), b: pet(1000 + TOGETHER_MS) }, "a", "cow-1")).toEqual(["b"]);
    expect(pettingWith({ a: pet(1000), b: pet(1001 + TOGETHER_MS) }, "a", "cow-1")).toEqual([]);
    expect(pettingWith({ a: pet(1000), b: { ...pet(1000), kind: "play" as never } }, "a", "cow-1")).toEqual([]);
  });

  it("follow a Member about the Farm once bonded, one on each side", () => {
    // Far from every animal's home.
    const me = { uid: "a", where: { scene: "farm", at: { x: 56, y: 112 } } } as MemberView;
    for (const { home } of Object.values(STANDS)) expect(Math.hypot(64 - home.x, 127 - home.y)).toBeGreaterThan(30);
    const stands = (days: number) => herd("room", [me], 0, { a: { "cow-1": { days, day: 1 }, "hen-1": { days, day: 1 } } });
    expect(stands(BOND_DAYS - 1)["cow-1"].with).toBeUndefined();
    const followed = stands(BOND_DAYS);
    expect([followed["cow-1"].with, followed["hen-1"].with]).toEqual(["a", "a"]);
  });

  it("are named for the whole Room, and count each day of Pet or Play for that Member", async () => {
    const { roomId, people: [alice, bob] } = await roomWith("alice", "bob");
    await alice.client.nameAnimal(roomId, "cow-1", " Biscuit ");
    for (const kind of ["pet", "play", "pet"] as const) await alice.client.playWith(roomId, "cow-1", kind);
    const cow = async (who: typeof alice) => (await who.see(roomId, () => true)).animals.find((a) => a.id === "cow-1")!;
    expect(await cow(alice)).toMatchObject({ name: "Biscuit", bond: 1 });
    expect(await cow(bob)).toMatchObject({ name: "Biscuit", bond: 0 });
    advance(24 * 3_600_000);
    await alice.client.playWith(roomId, "cow-1", "pet");
    expect((await cow(alice)).bond).toBe(2);
    await bob.client.nameAnimal(roomId, "cow-1", "");
    expect((await cow(alice)).name).toBe("Clover");
  });
});
