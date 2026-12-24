import { describe, expect, it } from "vitest";
import { canStart, emptyTeams, isAvailable, matchStep, nextTeam, OFFLINE_GRACE_MS, pickShooter, pickTurn, rosters, standing, type Match, type Shot, type Team } from "../src/team-match";

const config = { perRound: 3, roundsToWin: 2 };
const lobby = (red: string[], blue: string[]) => ({ ...Object.fromEntries(red.map((u) => [u, "red" as Team])), ...Object.fromEntries(blue.map((u) => [u, "blue" as Team])) });
const match = (red: string[], blue: string[], shots: Shot[] = []): Match => ({ config, roster: rosters(lobby(red, blue)), shots });
const everyone = () => true;

/** Plays the match out, `score(team, n)` saying what the n-th shot of the whole match scored. Returns the match. */
function play(red: string[], blue: string[], score: (team: Team, n: number) => number, available: (u: string) => boolean = everyone) {
  const m = match(red, blue);
  for (let n = 0; n < 200 && !standing(m).over; n++) {
    const turn = pickTurn(m, available);
    if (!turn) throw new Error("no turn");
    m.shots.push({ ...turn, points: score(turn.team, n) });
  }
  return m;
}

describe("the lobby", () => {
  it("lists each team in uid order", () => {
    expect(rosters({ c: "red", a: "blue", b: "red" })).toEqual({ red: ["b", "c"], blue: ["a"] });
  });
  it("starts with one on each team, even uneven, and not with an empty team", () => {
    expect(canStart(lobby(["a", "b", "c"], ["d"]))).toBe(true);
    expect(canStart(lobby(["a"], ["b"]))).toBe(true);
    expect(canStart(lobby(["a", "b"], []))).toBe(false);
    expect(canStart({})).toBe(false);
  });
  it("counts only available Members when asked", () => {
    expect(canStart(lobby(["a"], ["b"]), (u) => u !== "b")).toBe(false);
  });
});

describe("rounds", () => {
  it("each team takes 3 shots, red first, alternating", () => {
    const m = match(["a"], ["b"]);
    const order: Team[] = [];
    for (let i = 0; i < 6; i++) {
      const t = nextTeam(m)!;
      order.push(t);
      m.shots.push({ team: t, kicker: t === "red" ? "a" : "b", keeper: t === "red" ? "b" : "a", points: 0 });
    }
    expect(order).toEqual(["red", "blue", "red", "blue", "red", "blue"]);
  });

  it("the second round starts with the other team", () => {
    const m = play(["a"], ["b"], (team) => (team === "red" ? 1 : 0));
    // Red won round 1 and round 2.
    const s = standing(m);
    expect(s.rounds[1].starter).toBe("blue");
    expect(s.rounds[0].starter).toBe("red");
  });

  it("a tied round goes to one more shot each, until one team is ahead", () => {
    // 3-3 after 3 each, then both score, then red misses.
    const m = match(["a"], ["b"]);
    const take = (team: Team, points: number) => m.shots.push({ team, kicker: team === "red" ? "a" : "b", keeper: team === "red" ? "b" : "a", points });
    for (let i = 0; i < 3; i++) (take("red", 1), take("blue", 1));
    expect(standing(m).current).toMatchObject({ suddenDeath: true });
    expect(standing(m).current?.winner).toBeUndefined();
    expect(nextTeam(m)).toBe("red");
    take("red", 1);
    expect(nextTeam(m)).toBe("blue");
    take("blue", 1);
    expect(standing(m).current?.suddenDeath).toBe(true);
    take("red", 0);
    take("blue", 1);
    const s = standing(m);
    expect(s.wins).toEqual({ red: 0, blue: 1 });
    expect(s.rounds[0].winner).toBe("blue");
    expect(s.current?.index).toBe(1);
    expect(s.over).toBe(false);
  });

  it("is best of 3: two round wins end it, and a third round is played if they split", () => {
    // Red wins round 1, blue round 2, red round 3 (rounds are 6 shots each).
    const m = play(["a"], ["b"], (team, n) => ((n < 6 && team === "red") || (n >= 6 && n < 12 && team === "blue") || (n >= 12 && team === "red") ? 1 : 0));
    const s = standing(m);
    expect(s.rounds.map((r) => r.winner)).toEqual(["red", "blue", "red"]);
    expect(s.winner).toBe("red");
    expect(s.over).toBe(true);
    expect(m.shots).toHaveLength(18);
  });

  it("ends as soon as a team has two round wins, with no third round", () => {
    const m = play(["a"], ["b"], (team) => (team === "blue" ? 1 : 0));
    expect(standing(m).winner).toBe("blue");
    expect(m.shots).toHaveLength(12);
    expect(nextTeam(m)).toBeNull();
    expect(pickTurn(m, everyone)).toBeNull();
  });

  it("takes the points a game says, so 5 shots a round works for pool", () => {
    const m: Match = { config: { perRound: 5, roundsToWin: 2 }, roster: rosters(lobby(["a"], ["b"])), shots: [] };
    for (let i = 0; i < 10; i++) m.shots.push({ team: i % 2 ? "blue" : "red", kicker: i % 2 ? "b" : "a", keeper: i % 2 ? "a" : "b", points: i % 2 ? 0 : 2 });
    expect(standing(m).wins).toEqual({ red: 1, blue: 0 });
  });
});

describe("whose turn", () => {
  const sims = [
    ["1v1", ["a"], ["b"]],
    ["2v2", ["a", "b"], ["c", "d"]],
    ["3v1", ["a", "b", "c"], ["d"]],
  ] as const;
  for (const [name, red, blue] of sims) {
    it(`${name} plays through to a winner, rotating fairly`, () => {
      const m = play([...red], [...blue], (team, n) => (n % 3 === 0 ? 1 : team === "red" ? 1 : 0));
      const s = standing(m);
      expect(s.winner).not.toBeNull();
      expect(s.over).toBe(true);
      // Within a team nobody takes two more kicks, or two more dives, than anyone else.
      for (const team of ["red", "blue"] as const) {
        const kicks = m.shots.filter((x) => x.team === team);
        const counts = m.roster[team].map((u) => kicks.filter((k) => k.kicker === u).length);
        expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
        const dives = m.shots.filter((x) => x.team !== team);
        const saves = m.roster[team].map((u) => dives.filter((k) => k.keeper === u).length);
        expect(Math.max(...saves) - Math.min(...saves)).toBeLessThanOrEqual(1);
      }
    });
  }

  it("the same team gives the same kicker order on every screen", () => {
    const a = play(["x", "y", "z"], ["p", "q"], () => 1);
    const b = play(["z", "y", "x"], ["q", "p"], () => 1);
    expect(a.shots.map((s) => s.kicker)).toEqual(b.shots.map((s) => s.kicker));
  });

  it("3v1: the lone player keeps the goal and takes every kick", () => {
    const m = play(["a", "b", "c"], ["d"], () => 1);
    expect(m.shots.filter((s) => s.team === "blue").every((s) => s.kicker === "d")).toBe(true);
    expect(m.shots.filter((s) => s.team === "red").every((s) => s.keeper === "d")).toBe(true);
  });

  it("passes over someone who isn't available, and brings them back when they are", () => {
    const m = match(["a", "b", "c"], ["d"]);
    expect(pickTurn(m, (u) => u !== "a")).toMatchObject({ team: "red", kicker: "b", keeper: "d" });
    m.shots.push({ team: "red", kicker: "b", keeper: "d", points: 0 });
    m.shots.push({ team: "blue", kicker: "d", keeper: "c", points: 0 });
    // a and c have had none; c comes after b, then a.
    expect(pickTurn(m, everyone)).toMatchObject({ team: "red", kicker: "c" });
    expect(pickTurn(m, (u) => u !== "c")).toMatchObject({ team: "red", kicker: "a" });
  });

  it("no turn when a team has nobody available, and it says which", () => {
    const m = match(["a", "b"], ["c"]);
    const gone = (u: string) => u !== "c";
    expect(emptyTeams(m, gone)).toEqual(["blue"]);
    expect(pickTurn(m, gone)).toBeNull();
    expect(emptyTeams(m, (u) => u === "z")).toEqual(["red", "blue"]);
    expect(emptyTeams(m, everyone)).toEqual([]);
  });
});

describe("a table cleared early (pool)", () => {
  const pool = { perRound: 5, roundsToWin: 2 };
  const solo = (shots: [Team, number, boolean?][]): Match => ({
    config: pool,
    roster: rosters(lobby(["a"], ["b"])),
    shots: shots.map(([team, points, clears]) => ({ team, kicker: team === "red" ? "a" : "b", points, ...(clears ? { clears: true as const } : {}) })),
  });

  it("a clear alone does not end the round: the other team still has its shot", () => {
    const m = solo([["red", 3, true]]);
    expect(standing(m).current).toMatchObject({ index: 0, cleared: true });
    expect(standing(m).rounds[0].winner).toBeUndefined();
    expect(nextTeam(m)).toBe("blue");
  });

  it("ends the round after equal shots, before the fifth, with the higher score winning", () => {
    const m = solo([["red", 3, true], ["blue", 1]]);
    const s = standing(m);
    expect(s.rounds[0]).toMatchObject({ winner: "red", cleared: true });
    expect(s.wins).toEqual({ red: 1, blue: 0 });
    expect(s.current).toMatchObject({ index: 1, starter: "blue" });
    expect(nextTeam(m)).toBe("blue");
  });

  it("ends it when the second team clears, once shots are equal", () => {
    const m = solo([["red", 1], ["blue", 6, true]]);
    expect(standing(m).rounds[0].winner).toBe("blue");
  });

  it("is level after the clear: one more shot each, not another full round", () => {
    const m = solo([["red", 2, true], ["blue", 2]]);
    const s = standing(m);
    expect(s.current).toMatchObject({ index: 0, suddenDeath: true, cleared: false });
    expect(s.rounds[0].winner).toBeUndefined();
    // The extra shots decide it after equal shots, even though each team has had fewer than 5.
    m.shots.push({ team: "red", kicker: "a", points: 0 }, { team: "blue", kicker: "b", points: 1 });
    expect(standing(m).rounds[0]).toMatchObject({ winner: "blue", suddenDeath: true });
  });

  it("without a clear a round still takes 5 shots each", () => {
    const m = solo([["red", 1], ["blue", 0], ["red", 1], ["blue", 0], ["red", 1], ["blue", 0], ["red", 1], ["blue", 0]]);
    expect(standing(m).current).toMatchObject({ index: 0, cleared: false });
    m.shots.push({ team: "red", kicker: "a", points: 1 }, { team: "blue", kicker: "b", points: 0 });
    expect(standing(m).rounds[0].winner).toBe("red");
  });

  it("a clear never leaves a team a shot short, and rounds keep alternating who starts", () => {
    const m = solo([["red", 3, true], ["blue", 0], ["blue", 4, true], ["red", 0]]);
    const s = standing(m);
    expect(s.rounds.filter((r) => r.winner).map((r) => [r.winner, r.shots.red.length, r.shots.blue.length])).toEqual([["red", 1, 1], ["blue", 1, 1]]);
    expect(s.current?.index).toBe(2);
    expect(nextTeam(m)).toBe("red");
  });

  it("two cleared rounds win the match", () => {
    const m = solo([["red", 2, true], ["blue", 0], ["blue", 0], ["red", 3, true]]);
    expect(standing(m)).toMatchObject({ winner: "red", over: true });
  });
});

describe("a shooter with no keeper", () => {
  it("rotates within the team and says who is up", () => {
    const m = match(["a", "b"], ["c"]);
    expect(pickShooter(m, everyone)).toEqual({ team: "red", kicker: "a" });
    m.shots.push({ team: "red", kicker: "a", points: 0 }, { team: "blue", kicker: "c", points: 0 });
    expect(pickShooter(m, everyone)).toEqual({ team: "red", kicker: "b" });
    expect(pickShooter(m, (u) => u !== "b")).toEqual({ team: "red", kicker: "a" });
    expect(pickShooter(m, (u) => u !== "c")).toBeNull();
  });
});

describe("who is here and what any screen does", () => {
  const here = (presence: string, phase = "none", lastSeen?: number) => ({ presence, timer: { phase }, lastSeen });
  it("counts a Member who just went Offline for 20 s, never one on a Focus", () => {
    expect(isAvailable(here("offline", "none", 1000), 1000 + OFFLINE_GRACE_MS)).toBe(true);
    expect(isAvailable(here("offline", "none", 1000), 1001 + OFFLINE_GRACE_MS)).toBe(false);
    expect(isAvailable(here("online", "focus"), 0)).toBe(false);
    expect(isAvailable(undefined, 0)).toBe(false);
  });
  it("lets a player end a decided or empty match at once, and a watcher only once it is stale", () => {
    const over = match(["a"], ["b"], play(["a"], ["b"], (t) => (t === "red" ? 1 : 0)).shots);
    const o = { turnAt: 1000, staleMs: 45_000, available: everyone };
    expect(matchStep(over, { ...o, player: true, now: 1001 })).toBe("end");
    expect(matchStep(over, { ...o, player: false, now: 1001 })).toBeNull();
    expect(matchStep(over, { ...o, player: false, now: 1001 + 45_000 })).toBe("end");
    const live = match(["a"], ["b"]);
    expect(matchStep(live, { ...o, player: true, now: 1001 })).toBe("go");
    expect(matchStep(live, { ...o, player: false, now: 1001 })).toBeNull();
    expect(matchStep(live, { ...o, player: true, now: 1001, available: (u) => u === "a" })).toBe("abandon");
  });
});
