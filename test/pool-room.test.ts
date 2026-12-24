import { describe, expect, it } from "vitest";
import { roomWith } from "./memory-people";
import { act, bluePots, redPots, playOut, stateOf, type Choose, type Player } from "../src/pool/sim";
import { clearsTable, isAvailable, matchOf, nextStep, OFFLINE_GRACE_MS, pointsOf, poolView, shotsOf, tablesOf, type RawPool, type RawShot } from "../src/pool/play";
import { cleared, fromStored, rack, roll, toStored, TUNING } from "../src/pool/physics";
import { standing, type Team } from "../src/team-match";

const everyone = () => true;
const lobby = async (teams: Record<string, Team>, seatOrder = Object.keys(teams)) => {
  const { roomId, people } = await roomWith(...seatOrder);
  for (const p of people) if (teams[p.name]) await p.client.choosePoolTeam(roomId, teams[p.name]);
  return { roomId, people: people as (Player & { name: string })[], by: Object.fromEntries(people.map((p) => [p.name, p])) as Record<string, Player & { name: string }> };
};
const shot = (team: Team, kicker: string, balls: { id: number; x: number; y: number }[], potted: number[] = []): RawShot => ({
  team,
  kicker,
  ang: 0,
  pw: 50,
  pos: toStored(balls),
  ...(potted.length ? { potted: Object.fromEntries(potted.map((i) => [i, true as const])) } : {}),
});
const cueOnly = [{ id: 0, x: 40, y: 40 }];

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

describe("the table between shots", () => {
  const a = "a", b = "b";
  const mk = (shots: RawShot[]): RawPool => ({ phase: "play", teams: { [a]: "red", [b]: "blue" }, shots: shots as unknown as RawPool["shots"] });

  it("starts as a fresh rack, then carries each shot's balls to the next", () => {
    expect(tablesOf(mk([]))).toEqual([rack()]);
    const left = [{ id: 0, x: 50, y: 20 }, { id: 3, x: 90, y: 30 }];
    const t = tablesOf(mk([shot("red", a, left, [1, 2, 4, 5, 6])]));
    expect(t).toHaveLength(2);
    expect(t[0]).toEqual(rack());
    expect(t[1]).toEqual(left);
  });

  it("scores each ball potted, not the cue ball, and counts a clear", () => {
    const x = shot("red", a, cueOnly, [0, 1, 2, 3, 4, 5, 6]);
    expect(pointsOf(x)).toBe(6);
    expect(clearsTable(x)).toBe(true);
    expect(pointsOf(shot("red", a, [{ id: 0, x: 40, y: 40 }, { id: 2, x: 9, y: 9 }], [0]))).toBe(0);
    expect(clearsTable(shot("red", a, [{ id: 0, x: 40, y: 40 }, { id: 2, x: 9, y: 9 }]))).toBe(false);
  });

  it("sets a fresh rack after the table is cleared, so the team still owed its shot has balls to shoot at", () => {
    const s = mk([shot("red", a, cueOnly, [1, 2, 3, 4, 5, 6])]);
    expect(matchOf(s).shots[0]).toMatchObject({ points: 6, clears: true });
    expect(tablesOf(s)[1]).toEqual(rack());
  });

  it("ends the round after equal shots when a team clears, and the next round starts on a fresh rack", () => {
    const left = [{ id: 0, x: 60, y: 40 }, { id: 6, x: 100, y: 40 }];
    const s = mk([shot("red", a, cueOnly, [1, 2, 3, 4, 5, 6]), shot("blue", b, left, [1, 2, 3, 4, 5])]);
    const st = standing(matchOf(s));
    expect(st.rounds[0]).toMatchObject({ winner: "red", cleared: true });
    expect(st.current?.index).toBe(1);
    // Blue's shot left a ball, but the round is over, so round 2 is a fresh rack.
    expect(tablesOf(s)[2]).toEqual(rack());
  });

  it("a level round after a clear goes to one more shot each, on a fresh rack", () => {
    const s = mk([shot("red", a, cueOnly, [1, 2, 3]), shot("blue", b, cueOnly, [1, 2, 3])]);
    const st = standing(matchOf(s));
    expect(st.current).toMatchObject({ index: 0, suddenDeath: true });
    expect(tablesOf(s)[2]).toEqual(rack());
  });
});

describe("playing it through", () => {
  const cases: [string, Record<string, Team>, Choose, Team][] = [
    ["1v1", { alice: "red", bob: "blue" }, redPots, "red"],
    ["2v1", { alice: "red", bob: "blue", cara: "red" }, bluePots, "blue"],
    ["2v2", { alice: "red", bob: "blue", cara: "red", dev: "blue" }, redPots, "red"],
  ];
  for (const [name, teams, choose, winner] of cases) {
    it(`${name} plays through to a winner, the same on every screen, with equal shots`, async () => {
      const { roomId, people } = await lobby(teams);
      await people[0].client.startPool(roomId, everyone);
      const end = await playOut(people, roomId, everyone, choose);
      expect(end.phase).toBe("over");
      expect(end.abandoned).toBeUndefined();
      const st = standing(matchOf(end));
      expect(st.winner).toBe(winner);
      // Each team has had the same number of shots in every round.
      for (const r of st.rounds.filter((x) => x.winner)) expect(r.shots.red.length).toBe(r.shots.blue.length);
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
    expect(await act(people[0], roomId, everyone, () => ({ ang: 30, pw: 80 }))).toBe(true);
    const s = await stateOf(people[1], roomId);
    const [x] = shotsOf(s);
    expect(x).toMatchObject({ team: "red", kicker: people[0].uid, ang: 30, pw: 80 });
    const again = roll(rack(), { ang: x.ang, pw: x.pw });
    expect(fromStored(x.pos)).toEqual(again.balls);
    expect(Object.keys(x.potted ?? {}).map(Number).sort()).toEqual([...again.potted].sort());
    expect(cleared(fromStored(x.pos))).toBe(false);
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
