import { describe, expect, it } from "vitest";
import { choresBetween, cookSounds } from "../src/garden/chores";
import { dropped } from "../src/garden/cooking";
import type { RoomView } from "../src/view-model";

const cook = (uid: string, isMe = false) => ({ uid, isMe, where: { pose: "cook" }, cooking: { spot: 0, at: 100 } });
const idle = (uid: string, isMe = false) => ({ uid, isMe, where: { pose: "stand" } });
const view = (members: object[], pantry: object[] = []) => ({ roomId: "r", members, pantry, plots: [] }) as unknown as RoomView;
const soup = (by: string, at = 200) => ({ id: "d", kind: "dish-garden-soup", by, at });

describe("Cooking sounds", () => {
  it("plays none on the first view", () => {
    const v = view([cook("bob")], [soup("bob")]);
    expect(cookSounds(undefined, v)).toEqual([]);
    expect(cookSounds(v, v)).toEqual([]);
    expect(choresBetween(v, v)).toEqual([]);
  });
  it("plays stirring and the finished Dish once", () => {
    const a = view([idle("bob")]), b = view([cook("bob")]), c = view([cook("bob")], [soup("bob")]);
    expect(cookSounds(a, b)).toEqual([{ sound: "stir", by: "bob" }]);
    expect(cookSounds(b, b)).toEqual([]);
    expect(cookSounds(b, c)).toEqual([{ sound: "ready", by: "bob" }]);
    expect(cookSounds(c, c)).toEqual([]);
  });
  it("leaves my own Dish to its card, and skips an old or unseen cook's", () => {
    const mine = view([cook("me", true)]);
    expect(cookSounds(mine, view([cook("me", true)], [soup("me")]))).toEqual([]);
    expect(cookSounds(view([cook("bob")]), view([cook("bob")], [soup("bob", 50)]))).toEqual([]);
    expect(cookSounds(view([idle("bob")]), view([idle("bob")], [soup("bob")]))).toEqual([]);
  });
  it("drops only when something new goes in the pot", () => {
    expect(dropped(new Set(), new Set(["a"]))).toBe(true);
    expect(dropped(new Set(["a", "b"]), new Set(["a"]))).toBe(false);
  });
});
