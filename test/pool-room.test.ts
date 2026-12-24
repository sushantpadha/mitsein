import { describe, expect, it } from "vitest";
import { roomWith } from "./memory-people";
import { act, bluePots, redPots, playOut, stateOf, type Choose, type Player } from "../src/pool/sim";
import { isAvailable, nextStep, OFFLINE_GRACE_MS, outcomesOf, poolView, shotsOf, standingOf, turnAfter, type RawPool, type RawShot } from "../src/pool/play";
import { fromStored, rack, roll, toStored, TUNING, type Ball } from "../src/pool/physics";
import type { Team } from "../src/team-match";

const everyone = () => true;
const lobby = async (teams: Record<string, Team>, seatOrder = Object.keys(teams)) => {
  const { roomId, people } = await roomWith(...seatOrder);
  for (const p of people) if (teams[p.name]) await p.client.choosePoolTeam(roomId, teams[p.name]);
  return { roomId, people: people as (Player & { name: string })[], by: Object.fromEntries(people.map((p) => [p.name, p])) as Record<string, Player & { name: string }> };
};
/** A stored shot: the table it left (the balls named, plus the white at its start), what fell in order, and the first ball hit. */
const shot = (team: Team, kicker: string, left: number[], potted: number[] = [], first?: number, cue?: { x: number; y: number }, ang = 0): RawShot => ({
  team,
  kicker,
  ang,
  pw: 50,
  pos: toStored([{ id: 0, x: 60, y: 60 }, ...left.filter((i) => i).map((id, n) => ({ id, x: 100 + n * 8, y: 20 + (n % 4) * 25 }))]),
  ...(potted.length ? { potted: Object.fromEntries(potted.map((id, i) => [id, i + 1])) } : {}),
  ...(first !== undefined ? { first } : {}),
  ...(cue ? { cue: { x: cue.x * 10, y: cue.y * 10 } } : {}),
});
const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
const without = (...gone: number[]) => all.filter((i) => !gone.includes(i));

describe("a pool match in the lobby", () => {
  it("opens when someone picks a team, and starts with red shooting", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue", cara: "red" });
    await expect(by.alice.client.startPool(roomId, (u) => u === by.alice.uid)).rejects.toThrow();
    await by.alice.client.startPool(roomId, everyone);
    const s = await stateOf(by.bob, roomId);
    expect(s.phase).toBe("play");
    expect(s.turn).toMatchObject({ n: 0, k: 0, kicker: by.alice.uid });
    expect(poolView(s, by.bob.uid)).toMatchObject({ up: "red", myShot: false, waitingFor: by.alice.uid });
    // Teams are frozen once it is on.
    await expect(by.bob.client.openPoolLobby(roomId)).rejects.toThrow();
  });
});

describe("the rules, derived from the stored shots", () => {
  const a = "a", b = "b";
  const mk = (...shots: RawShot[]): RawPool => ({ phase: "play", teams: { [a]: "red", [b]: "blue" }, shots: shots as unknown as RawPool["shots"] });
  const breakNothing = shot("red", a, all, [], 1);
  /** Red broke, then blue potted the 10: blue has the stripes, red the solids. */
  const grouped = [breakNothing, shot("blue", b, without(10), [10], 10)];

  it("starts as a fresh rack with the table open, and passes the turn after a quiet break", () => {
    expect(standingOf(mk()).table).toEqual(rack());
    const [o] = outcomesOf(mk(breakNothing));
    expect(o).toMatchObject({ foul: null, again: false, next: "blue", inHand: false, assigned: null });
    expect(standingOf(mk(breakNothing)).open).toBe(true);
  });

  it("a pot on the break keeps the table open and the same player shooting", () => {
    const [o] = outcomesOf(mk(shot("red", a, without(12), [12], 1)));
    expect(o).toMatchObject({ again: true, next: "red", assigned: null });
    expect(standingOf(mk(shot("red", a, without(12), [12], 1))).groups).toEqual({});
  });

  it("the first legal pot after the break gives a group, and the other team the other", () => {
    const st = standingOf(mk(...grouped));
    expect(st.groups).toEqual({ blue: "stripe", red: "solid" });
    expect(st.open).toBe(false);
    expect(outcomesOf(mk(...grouped))[1]).toMatchObject({ assigned: "stripe", again: true, next: "blue" });
  });

  it("potting only the other group's ball, or nothing, passes the turn", () => {
    const o = outcomesOf(mk(...grouped, shot("blue", b, without(10, 3), [3], 10)))[2];
    expect(o).toMatchObject({ foul: null, again: false, next: "red" });
    expect(outcomesOf(mk(...grouped, shot("blue", b, without(10), [], 11)))[2]).toMatchObject({ foul: null, again: false, next: "red" });
  });

  it("a wrong first ball, a lost white or no hit is a foul, and the other team has the white in hand", () => {
    for (const x of [shot("blue", b, without(10), [], 3), shot("blue", b, without(10), [], 8), shot("blue", b, without(10), [], undefined), shot("blue", b, without(10, 11), [0, 11], 11)]) {
      const o = outcomesOf(mk(...grouped, x))[2];
      expect(o.foul, JSON.stringify(x)).toBeTruthy();
      expect(o).toMatchObject({ again: false, next: "red", inHand: true });
      expect(o.note).toMatch(/Foul/);
    }
    // A pot of your own with a foul still hands the turn over.
    expect(outcomesOf(mk(...grouped, shot("blue", b, without(10, 11), [11], 3)))[2]).toMatchObject({ again: false, next: "red", inHand: true });
  });

  it("on an open table only the 8 is a wrong first ball", () => {
    expect(outcomesOf(mk(breakNothing, shot("blue", b, all, [], 9)))[1].foul).toBeNull();
    expect(outcomesOf(mk(breakNothing, shot("blue", b, all, [], 8)))[1].foul).toMatch(/8/);
  });

  it("the white ball goes where the other team put it, and the shot is taken from there", () => {
    const o = outcomesOf(mk(...grouped, shot("blue", b, without(10), [], 3), shot("red", a, without(10), [], 3, { x: 70, y: 30 })))[3];
    expect(o.before.find((x) => x.id === 0)).toMatchObject({ x: 70, y: 30 });
    expect(o.foul).toBeNull();
  });

  /** Red has the solids and none are left: blue then red's shot at the 8. */
  const solidsGone = [...grouped, shot("blue", b, [8, 9, 11, 12, 13, 14, 15], [1, 2, 3, 4, 5, 6, 7], 9)];
  it("potting the 8 wins once your group is gone and there is no foul", () => {
    const st = standingOf(mk(...solidsGone, shot("red", a, [9, 11, 12, 13, 14, 15], [8], 8)));
    expect(st.winner).toBe("red");
  });
  it("potting the 8 too soon, or with a foul, loses", () => {
    expect(standingOf(mk(...grouped, shot("red", a, without(10, 8), [8], 8))).winner).toBe("blue");
    expect(standingOf(mk(...solidsGone, shot("red", a, [9, 11, 12, 13, 14, 15], [8, 0], 8))).winner).toBe("blue");
    expect(standingOf(mk(...solidsGone, shot("red", a, [9, 11, 12, 13, 14, 15], [8], 9))).winner).toBe("blue");
  });
  it("an 8 on the break goes back to its spot and decides nothing", () => {
    const st = standingOf(mk(shot("red", a, without(8), [8], 1)));
    expect(st.winner).toBeNull();
    expect(st.table.some((x: Ball) => x.id === 8)).toBe(true);
  });

  it("the same player shoots again after a legal pot, else the other team's players take turns", () => {
    const three: RawPool = { phase: "play", teams: { a: "red", b: "blue", c: "blue", d: "red" }, shots: [] };
    const next = (s: RawPool) => turnAfter(s, everyone)!;
    const st = (...x: RawShot[]): RawPool => ({ ...three, shots: x as unknown as RawPool["shots"] });
    expect(next(st(shot("red", "a", without(12), [12], 1)))).toMatchObject({ team: "red", kicker: "a" });
    const first = next(st(shot("red", "a", all, [], 1)));
    expect(first.team).toBe("blue");
    const second = next(st(shot("red", "a", all, [], 1), shot("blue", first.kicker, all, [], 1)));
    expect(second).toMatchObject({ team: "red" });
    const third = next(st(shot("red", "a", all, [], 1), shot("blue", first.kicker, all, [], 1), shot("red", second.kicker, all, [], 1)));
    expect(third.team).toBe("blue");
    expect(third.kicker).not.toBe(first.kicker);
  });
});

describe("playing it through", () => {
  const cases: [string, Record<string, Team>, Choose, Team][] = [
    ["1v1", { alice: "red", bob: "blue" }, redPots, "red"],
    ["2v1", { alice: "red", bob: "blue", cara: "red" }, bluePots, "blue"],
    ["2v2", { alice: "red", bob: "blue", cara: "red", dev: "blue" }, redPots, "red"],
  ];
  for (const [name, teams, choose, winner] of cases) {
    it(`${name} plays through to a winner, the same on every screen, `, async () => {
      const { roomId, people } = await lobby(teams);
      await people[0].client.startPool(roomId, everyone);
      const end = await playOut(people, roomId, everyone, choose);
      expect(end.phase).toBe("over");
      expect(end.abandoned).toBeUndefined();
      expect(standingOf(end).winner).toBe(winner);
      for (const p of people) {
        const v = poolView(await stateOf(p, roomId), p.uid);
        expect(v.winner).toBe(winner);
        expect(v.phase).toBe("over");
      }
      // Everyone on a team shot (the rotation).
      const shots = shotsOf(end);
      for (const p of people) expect(shots.some((x) => x.kicker === p.uid)).toBe(true);
    }, 30_000);
  }

  it("stores a shot's aim, power, balls and what fell, which replay to the same table", async () => {
    const { roomId, people } = await lobby({ alice: "red", bob: "blue" });
    await people[0].client.startPool(roomId, everyone);
    expect(await act(people[0], roomId, everyone, () => ({ aim: { ang: 30, pw: 80 } }))).toBe(true);
    const s = await stateOf(people[1], roomId);
    const [x] = shotsOf(s);
    expect(x).toMatchObject({ team: "red", kicker: people[0].uid, ang: 30, pw: 80 });
    const again = roll(rack(), { ang: x.ang, pw: x.pw });
    expect(fromStored(x.pos)).toEqual(again.balls);
    expect(Object.keys(x.potted ?? {}).map(Number).sort()).toEqual([...again.potted].sort());
    expect(x.first).toBe(again.first);
    // The turn moved on to blue in the same write.
    expect(s.turn).toMatchObject({ n: 1, k: 1, kicker: people[1].uid });
  });

  it("only the shooter's shot goes through", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue" });
    await by.alice.client.startPool(roomId, everyone);
    const s = await stateOf(by.bob, roomId);
    await expect(by.bob.client.poolShoot(roomId, s, { ang: 0, pw: 50 }, everyone)).rejects.toThrow();
    await by.alice.client.poolShoot(roomId, s, { ang: 0, pw: 50 }, everyone);
    // A second shot on the same turn is refused: the turn has moved on.
    await expect(by.alice.client.poolShoot(roomId, s, { ang: 0, pw: 50 }, everyone)).rejects.toThrow();
  });
});

describe("nobody gets stuck", () => {
  it("skips a shooter who goes Offline and plays on with the rest of the team", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue", cara: "red" });
    await by.alice.client.startPool(roomId, everyone);
    const offline = (u: string) => u !== by.alice.uid;
    expect(nextStep(await stateOf(by.bob, roomId), by.bob.uid, offline, by.bob.client.now())).toBe("skip");
    expect(await act(by.bob, roomId, offline, redPots)).toBe(true);
    expect((await stateOf(by.bob, roomId)).turn).toMatchObject({ k: 0, n: 1, kicker: by.cara.uid });
    const end = await playOut([by.bob, by.cara], roomId, offline, redPots);
    expect(end.abandoned).toBeUndefined();
    expect(shotsOf(end).every((x) => x.kicker !== by.alice.uid)).toBe(true);
  }, 30_000);

  it("waits for a slow Online shooter when nobody can take over", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue" });
    await by.alice.client.startPool(roomId, everyone);
    const s = await stateOf(by.bob, roomId);
    // Alice is here but slow, and she is red's only Member: nothing to do, and she isn't dropped.
    const late = s.turn!.at + TUNING.turnMs + 1;
    expect(nextStep(s, by.bob.uid, everyone, late)).toBe("skip");
    await by.bob.client.skipPoolTurn(roomId, s, everyone, late);
    expect((await stateOf(by.bob, roomId)).turn).toMatchObject({ n: 0, kicker: by.alice.uid });
  });

  it("hands a shooter who is online but past 45 s to the next in the team", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue", cara: "red" });
    await by.alice.client.startPool(roomId, everyone);
    const s = await stateOf(by.bob, roomId);
    const late = s.turn!.at + TUNING.turnMs + 1;
    await by.bob.client.skipPoolTurn(roomId, s, everyone, late);
    const t = (await stateOf(by.bob, roomId)).turn!;
    expect(t).toMatchObject({ n: 1, k: 0, kicker: by.cara.uid, out: { [by.alice.uid]: true } });
  });

  it("ends a match whose team is left empty, with no winner", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue" });
    await by.alice.client.startPool(roomId, everyone);
    const gone = (u: string) => u !== by.bob.uid;
    expect(nextStep(await stateOf(by.alice, roomId), by.alice.uid, gone, by.alice.client.now())).toBe("abandon");
    await act(by.alice, roomId, gone, redPots);
    const s = await stateOf(by.alice, roomId);
    expect(s).toMatchObject({ phase: "over", abandoned: true });
    expect(poolView(s, by.alice.uid).winner).toBeNull();
  });

  it("gives an Offline Member the same 20 s grace as the shootout", () => {
    const m = (presence: string, lastSeen?: number) => ({ presence, timer: { phase: "none" }, lastSeen });
    expect(isAvailable(m("offline", 1000), 1000 + OFFLINE_GRACE_MS)).toBe(true);
    expect(isAvailable(m("offline", 1000), 1001 + OFFLINE_GRACE_MS)).toBe(false);
  });
});
