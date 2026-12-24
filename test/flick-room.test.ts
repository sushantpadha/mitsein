import { describe, expect, it } from "vitest";
import { roomWith } from "./memory-people";
import { act, blueScores, playOut, redScores, simulate, stateOf, wobbly, type Choose, type Player } from "../src/flick/sim";
import { flickView, isAvailable, nextStep, OFFLINE_GRACE_MS, outcomesOf, shotsOf, standingOf, turnAfter, winnerOf, type RawFlick, type RawShot } from "../src/flick/play";
import { fromStored, kickoff, roll, toStored, TUNING, type Body } from "../src/flick/physics";
import type { Team } from "../src/team-match";

const everyone = () => true;
const lobby = async (teams: Record<string, Team>, seatOrder = Object.keys(teams)) => {
  const { roomId, people } = await roomWith(...seatOrder);
  for (const p of people) if (teams[p.name]) await p.client.chooseFlickTeam(roomId, teams[p.name]);
  return { roomId, people: people as (Player & { name: string })[], by: Object.fromEntries(people.map((p) => [p.name, p])) as Record<string, Player & { name: string }> };
};
/** A stored flick: who, which player, the table it left (the kick-off layout unless said) and who scored. */
const shot = (team: Team, kicker: string, goal?: Team, pos: Body[] = kickoff()): RawShot => ({ team, kicker, pid: team === "red" ? 1 : 4, ang: 0, pw: 50, pos: toStored(pos), ...(goal ? { goal } : {}) });

describe("a football match in the lobby", () => {
  it("opens when someone picks a team, and starts with red flicking", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue", cara: "red" });
    await expect(by.alice.client.startFlick(roomId, (u) => u === by.alice.uid)).rejects.toThrow();
    await by.alice.client.startFlick(roomId, everyone);
    const s = await stateOf(by.bob, roomId);
    expect(s.phase).toBe("play");
    expect(s.turn).toMatchObject({ n: 0, k: 0, kicker: by.alice.uid });
    expect(flickView(s, by.bob.uid)).toMatchObject({ up: "red", myShot: false, waitingFor: by.alice.uid, score: { red: 0, blue: 0 } });
    // Teams are frozen once it is on.
    await expect(by.bob.client.openFlickLobby(roomId)).rejects.toThrow();
  });
});

describe("the rules, derived from the stored flicks", () => {
  const a = "a", b = "b";
  const mk = (...shots: RawShot[]): RawFlick => ({ phase: "play", teams: { [a]: "red", [b]: "blue" }, shots: shots as unknown as RawFlick["shots"] });
  const quiet = (n: number, from: Team = "red") => Array.from({ length: n }, (_, i) => ((from === "red") === (i % 2 === 0) ? shot("red", a) : shot("blue", b)));

  it("starts at the kick-off with nothing scored, and the teams alternate flick for flick", () => {
    expect(standingOf(mk()).table).toEqual(kickoff());
    expect(standingOf(mk()).up).toBe("red");
    const o = outcomesOf(mk(...quiet(3)));
    expect(o.map((x) => x.next)).toEqual(["blue", "red", "blue"]);
    expect(o.every((x) => !x.goal && x.note === "")).toBe(true);
  });

  it("a flick leaves the table where it ended", () => {
    const moved = kickoff().map((x) => (x.id === 0 ? { ...x, x: 140.5, y: 20.1 } : x));
    const st = standingOf(mk(shot("red", a, undefined, moved)));
    expect(st.table).toEqual(moved);
    expect(outcomesOf(mk(shot("red", a, undefined, moved)))[0]).toMatchObject({ before: kickoff(), ended: moved, after: moved });
  });

  it("a goal counts for the team that scored, resets the table, and the team that conceded flicks first", () => {
    const into = kickoff().map((x) => (x.id === 0 ? { ...x, x: 245, y: 68 } : x));
    const [o] = outcomesOf(mk(shot("red", a, "red", into)));
    expect(o).toMatchObject({ goal: "red", score: { red: 1, blue: 0 }, next: "blue", after: kickoff(), ended: into });
    expect(o.note).toMatch(/Goal for Red/);
  });

  it("an own goal is the other team's, and the team that put it in flicks first again", () => {
    const [o] = outcomesOf(mk(shot("red", a, "blue")));
    expect(o).toMatchObject({ goal: "blue", score: { red: 0, blue: 1 }, next: "red" });
    expect(o.note).toMatch(/own net/);
  });

  it("the first team to three goals wins", () => {
    const st = standingOf(mk(shot("red", a, "red"), shot("blue", b, "blue"), shot("red", a, "red"), shot("blue", b), shot("red", a, "red")));
    expect(st).toMatchObject({ winner: "red", up: null, score: { red: 3, blue: 1 } });
    expect(standingOf(mk(shot("red", a, "red"), shot("blue", b, "blue"), shot("red", a, "red"))).winner).toBeNull();
  });

  it("after 120 flicks the team ahead wins, and a level score goes on until the next goal", () => {
    expect(winnerOf({ red: 2, blue: 1 }, TUNING.softCap - 1)).toBeNull();
    expect(winnerOf({ red: 2, blue: 1 }, TUNING.softCap)).toBe("red");
    expect(winnerOf({ red: 1, blue: 2 }, TUNING.softCap + 7)).toBe("blue");
    expect(winnerOf({ red: 2, blue: 2 }, TUNING.softCap)).toBeNull();
    expect(winnerOf({ red: 3, blue: 0 }, 5)).toBe("red");
  });
  it("is level at 120: it says the next goal wins, and the next goal does", () => {
    const log = [shot("red", a, "red"), shot("blue", b, "blue"), ...quiet(TUNING.softCap - 2, "red")];
    const level = standingOf(mk(...log));
    expect(level).toMatchObject({ flicks: TUNING.softCap, winner: null, sudden: true });
    expect(outcomesOf(mk(...log)).at(-1)!.note).toMatch(/next goal wins/);
    expect(standingOf(mk(...log, shot("red", a, "red")))).toMatchObject({ winner: "red", score: { red: 2, blue: 1 } });
    expect(standingOf(mk(...log, shot("red", a, "blue")))).toMatchObject({ winner: "blue" });
  });
  it("is won at 120 by the team ahead", () => {
    const log = [shot("red", a, "red"), ...quiet(TUNING.softCap - 1, "blue")];
    expect(standingOf(mk(...log))).toMatchObject({ flicks: TUNING.softCap, winner: "red" });
    expect(standingOf(mk(...log.slice(0, -1))).winner).toBeNull();
  });

  it("players in a team take turns, and the order is the same on every screen", () => {
    const three: RawFlick = { phase: "play", teams: { a: "red", b: "blue", c: "blue", d: "red" }, shots: [] };
    const st = (...x: RawShot[]): RawFlick => ({ ...three, shots: x as unknown as RawFlick["shots"] });
    const first = turnAfter(st(), everyone)!;
    expect(first.team).toBe("red");
    const second = turnAfter(st(shot("red", first.kicker)), everyone)!;
    expect(second.team).toBe("blue");
    const third = turnAfter(st(shot("red", first.kicker), shot("blue", second.kicker)), everyone)!;
    expect(third).toMatchObject({ team: "red" });
    expect(third.kicker).not.toBe(first.kicker);
    const fourth = turnAfter(st(shot("red", first.kicker), shot("blue", second.kicker), shot("red", third.kicker)), everyone)!;
    expect(fourth.kicker).not.toBe(second.kicker);
  });

  it("a team that scored doesn't flick again: the other team restarts, whoever is next in it", () => {
    const three: RawFlick = { phase: "play", teams: { a: "red", b: "blue", c: "blue" }, shots: [shot("red", "a", "red")] as unknown as RawFlick["shots"] };
    expect(turnAfter(three, everyone)).toMatchObject({ team: "blue" });
  });
});

describe("playing it through", () => {
  const cases: [string, Record<string, Team>, Choose, Team][] = [
    ["1v1", { alice: "red", bob: "blue" }, redScores, "red"],
    ["2v1", { alice: "red", bob: "blue", cara: "red" }, blueScores, "blue"],
    ["2v2", { alice: "red", bob: "blue", cara: "red", dev: "blue" }, redScores, "red"],
  ];
  for (const [name, teams, choose, winner] of cases) {
    it(`${name} plays through to a winner, the same on every screen`, async () => {
      const { roomId, people } = await lobby(teams);
      await people[0].client.startFlick(roomId, everyone);
      const end = await playOut(people, roomId, everyone, choose);
      expect(end.phase).toBe("over");
      expect(end.abandoned).toBeUndefined();
      expect(standingOf(end).winner).toBe(winner);
      for (const p of people) expect(flickView(await stateOf(p, roomId), p.uid)).toMatchObject({ winner, phase: "over" });
      // Everyone on a team flicked (the rotation).
      for (const p of people) expect(shotsOf(end).some((x) => x.kicker === p.uid)).toBe(true);
    }, 30_000);
  }

  it("stores a flick's player, aim, strength and where everything ended, which replay to the same table", async () => {
    const { roomId, people } = await lobby({ alice: "red", bob: "blue" });
    await people[0].client.startFlick(roomId, everyone);
    expect(await act(people[0], roomId, everyone, () => ({ pid: 2, aim: { ang: 30, pw: 80 } }))).toBe(true);
    const s = await stateOf(people[1], roomId);
    const [x] = shotsOf(s);
    expect(x).toMatchObject({ team: "red", kicker: people[0].uid, pid: 2, ang: 30, pw: 80 });
    expect(fromStored(x.pos)).toEqual(roll(kickoff(), { pid: 2, ang: 30, pw: 80 }).bodies);
    // The turn moved on to blue in the same write.
    expect(s.turn).toMatchObject({ n: 1, k: 1, kicker: people[1].uid });
  });

  it("only the flicker's flick goes through, once", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue" });
    await by.alice.client.startFlick(roomId, everyone);
    const s = await stateOf(by.bob, roomId);
    await expect(by.bob.client.flickShoot(roomId, s, 4, { ang: 0, pw: 50 }, everyone)).rejects.toThrow();
    await by.alice.client.flickShoot(roomId, s, 1, { ang: 0, pw: 50 }, everyone);
    await expect(by.alice.client.flickShoot(roomId, s, 1, { ang: 0, pw: 50 }, everyone)).rejects.toThrow();
  });

  it("a match of ordinary players ends well inside the cap", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const r = simulate({ a: "red", b: "blue", c: "red" }, wobbly({ ang: 60, pw: 10, seed }));
      expect(r.winner, `seed ${seed}`).not.toBeNull();
      expect(r.flicks).toBeLessThan(TUNING.maxFlicks);
    }
  });
});

describe("nobody gets stuck", () => {
  it("skips a flicker who goes Offline and plays on with the rest of the team", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue", cara: "red" });
    await by.alice.client.startFlick(roomId, everyone);
    const offline = (u: string) => u !== by.alice.uid;
    expect(nextStep(await stateOf(by.bob, roomId), by.bob.uid, offline, by.bob.client.now())).toBe("skip");
    expect(await act(by.bob, roomId, offline, redScores)).toBe(true);
    expect((await stateOf(by.bob, roomId)).turn).toMatchObject({ k: 0, n: 1, kicker: by.cara.uid });
    const end = await playOut([by.bob, by.cara], roomId, offline, redScores);
    expect(end.abandoned).toBeUndefined();
    expect(shotsOf(end).every((x) => x.kicker !== by.alice.uid)).toBe(true);
  }, 30_000);

  it("waits for a slow Online flicker when nobody can take over", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue" });
    await by.alice.client.startFlick(roomId, everyone);
    const s = await stateOf(by.bob, roomId);
    const late = s.turn!.at + TUNING.turnMs + 1;
    expect(nextStep(s, by.bob.uid, everyone, late)).toBe("skip");
    await by.bob.client.skipFlickTurn(roomId, s, everyone, late);
    expect((await stateOf(by.bob, roomId)).turn).toMatchObject({ n: 0, kicker: by.alice.uid });
  });

  it("hands a flicker who is online but past 45 s to the next in the team", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue", cara: "red" });
    await by.alice.client.startFlick(roomId, everyone);
    const s = await stateOf(by.bob, roomId);
    await by.bob.client.skipFlickTurn(roomId, s, everyone, s.turn!.at + TUNING.turnMs + 1);
    expect((await stateOf(by.bob, roomId)).turn).toMatchObject({ n: 1, k: 0, kicker: by.cara.uid, out: { [by.alice.uid]: true } });
  });

  it("ends a match whose team is left empty, with no winner", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue" });
    await by.alice.client.startFlick(roomId, everyone);
    const gone = (u: string) => u !== by.bob.uid;
    expect(nextStep(await stateOf(by.alice, roomId), by.alice.uid, gone, by.alice.client.now())).toBe("abandon");
    await act(by.alice, roomId, gone, redScores);
    const s = await stateOf(by.alice, roomId);
    expect(s).toMatchObject({ phase: "over", abandoned: true });
    expect(flickView(s, by.alice.uid).winner).toBeNull();
  });

  it("calls a match off at 200 flicks with no winner", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue" });
    await by.alice.client.startFlick(roomId, everyone);
    // 199 quiet flicks already taken, as the log would hold them, and the 200th is Blue's.
    const quiet = Object.fromEntries(Array.from({ length: TUNING.maxFlicks - 1 }, (_, k) => [k, shot(k % 2 ? "blue" : "red", k % 2 ? by.bob.uid : by.alice.uid)]));
    await by.alice.store.update({ [`flick/${roomId}/state/shots`]: quiet, [`flick/${roomId}/state/turn`]: { n: 199, k: 199, kicker: by.bob.uid, at: by.bob.client.now() } });
    const s = await stateOf(by.bob, roomId);
    expect(standingOf(s).winner).toBeNull();
    await by.bob.client.flickShoot(roomId, s, 4, { ang: 1800, pw: 1 }, everyone);
    const end = await stateOf(by.alice, roomId);
    expect(end).toMatchObject({ phase: "over", abandoned: true });
    expect(shotsOf(end)).toHaveLength(TUNING.maxFlicks);
    expect(flickView(end, by.alice.uid)).toMatchObject({ capped: true, winner: null, phase: "over" });
  });

  it("gives an Offline Member the same 20 s grace as Pool", () => {
    const m = (presence: string, lastSeen?: number) => ({ presence, timer: { phase: "none" }, lastSeen });
    expect(isAvailable(m("offline", 1000), 1000 + OFFLINE_GRACE_MS)).toBe(true);
    expect(isAvailable(m("offline", 1000), 1001 + OFFLINE_GRACE_MS)).toBe(false);
  });
});
