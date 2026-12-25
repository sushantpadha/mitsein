import { describe, expect, it } from "vitest";
import { barTargets, barTime } from "../src/game-bar";

const who = (uid: string, o: { phase?: string; activity?: string; tables?: string[]; presence?: string } = {}) =>
  ({ uid, name: uid, isMe: uid === "me", presence: o.presence ?? "online", tables: o.tables ?? [], activity: o.activity, timer: { phase: o.phase ?? "none", leftMs: 0 } }) as unknown as Parameters<typeof barTargets>[0][number];
const to = (members: ReturnType<typeof who>[], game: string, picked: string | null) => barTargets(members, game, picked).map((m) => m.uid);

describe("the bar under a game", () => {
  it("sends to everyone else in this game", () => {
    const members = [who("me", { tables: ["pool"] }), who("bob", { tables: ["pool"] }), who("cara", { phase: "break", activity: "pool" }), who("dev", { phase: "break", activity: "couch" })];
    expect(to(members, "pool", "dev")).toEqual(["bob", "cara"]);
  });

  it("sends to the one picked in the Send tab with nobody else in it", () => {
    const members = [who("me"), who("bob", { tables: ["pool"], presence: "offline" }), who("cara")];
    expect(to(members, "pool", "cara")).toEqual(["cara"]);
    expect(to(members, "pool", null)).toEqual([]);
  });

  it("shows my Break's time left, and that it is over", () => {
    expect(barTime({ phase: "break", leftMs: 4 * 60_000 + 58_001 })).toBe("4:59");
    expect(barTime({ phase: "none", leftMs: 0 })).toBe("Break over");
  });
});
