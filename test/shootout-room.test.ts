import { describe, expect, it } from "vitest";
import { advance, roomWith } from "./memory-people";
import { act, blueScores, playOut, redScores, stateOf, type Choose, type Player } from "../src/shootout/sim";
import { TUNING } from "../src/shootout/kick";
import { isAvailable, matchOf, nextStep, OFFLINE_GRACE_MS, shootoutView, shotsOf } from "../src/shootout/play";
import { standing, type Team } from "../src/team-match";

const everyone = () => true;

/** A room of people, put on teams. `teams` is each person's team, by name. */
async function lobby(teams: Record<string, Team>, seatOrder = Object.keys(teams)) {
  const { roomId, people } = await roomWith(...seatOrder);
  for (const p of people) if (teams[p.name]) await p.client.chooseShootoutTeam(roomId, teams[p.name]);
  return { roomId, people: people as Player[] & { name: string }[], by: Object.fromEntries(people.map((p) => [p.name, p])) as Record<string, Player & { name: string }> };
}

describe("a shootout in the lobby", () => {
  it("opens when someone picks a team, and everyone sees who is on which", async () => {
    const { roomId, people } = await lobby({ alice: "red", bob: "blue", cara: "blue" });
    const s = await stateOf(people[0], roomId);
    expect(s.phase).toBe("lobby");
    const v = shootoutView(s, people[2].uid);
    expect(v.teams).toEqual({ red: [people[0].uid], blue: [people[1].uid, people[2].uid].sort() });
    expect(v.mine).toBe("blue");
  });

  it("won't start without a Member on each team, and leaving a team opens it again", async () => {
    const { roomId, people } = await lobby({ alice: "red", bob: "red" });
    await expect(people[0].client.startShootout(roomId, everyone)).rejects.toThrow();
    await people[1].client.chooseShootoutTeam(roomId, "blue");
    await people[1].client.chooseShootoutTeam(roomId, null);
    await expect(people[0].client.startShootout(roomId, everyone)).rejects.toThrow();
  });

  it("won't start on a team whose Members aren't available", async () => {
    const { roomId, people } = await lobby({ alice: "red", bob: "blue" });
    await expect(people[0].client.startShootout(roomId, (u) => u === people[0].uid)).rejects.toThrow();
  });

  it("starts with red's turn, and teams are frozen after", async () => {
    const { roomId, people } = await lobby({ alice: "red", bob: "blue", cara: "red" });
    await people[0].client.startShootout(roomId, everyone);
    const s = await stateOf(people[1], roomId);
    expect(s.phase).toBe("play");
    expect(shootoutView(s, people[1].uid).up).toBe("red");
    expect(s.turn).toMatchObject({ n: 0, k: 0, keeper: people[1].uid });
    await expect(people[1].client.openShootoutLobby(roomId)).rejects.toThrow();
  });
});

describe("playing it through", () => {
  const cases: [string, Record<string, Team>, Choose, Team][] = [
    ["1v1", { alice: "red", bob: "blue" }, redScores, "red"],
    ["2v2", { alice: "red", bob: "blue", cara: "red", dev: "blue" }, blueScores, "blue"],
    ["3v1", { alice: "red", bob: "red", cara: "red", dev: "blue" }, redScores, "red"],
  ];
  for (const [name, teams, choose, winner] of cases) {
    it(`${name} plays through to a winner, the same on every screen`, async () => {
      const { roomId, people } = await lobby(teams);
      await people[0].client.startShootout(roomId, everyone);
      const end = await playOut(people, roomId, everyone, choose);
      expect(end.phase).toBe("over");
      expect(end.abandoned).toBeUndefined();
      // Two rounds of three each, the winner leading both; the loser never scored.
      expect(shotsOf(end)).toHaveLength(12);
      for (const p of people) {
        const v = shootoutView(await stateOf(p, roomId), p.uid);
        expect(v.winner).toBe(winner);
        expect(v.standing.wins[winner]).toBe(2);
        expect(v.phase).toBe("over");
      }
      // Everyone on a team kicked and kept.
      const shots = shotsOf(end);
      for (const p of people) {
        expect(shots.some((x) => x.kicker === p.uid)).toBe(true);
        expect(shots.some((x) => x.keeper === p.uid)).toBe(true);
      }
    });
  }

  it("a level round goes to one more kick each", async () => {
    const { roomId, people } = await lobby({ alice: "red", bob: "blue" });
    await people[0].client.startShootout(roomId, everyone);
    // Everyone scores, so round 1 is level at 3-3. In the extra kick each, red is saved and blue scores.
    const choose: Choose = (owe, view) => (owe === "kick" ? { col: 0, row: 0, power: 60 } : view.turn!.k === 6 ? { col: 0, row: 0 } : { col: 2, row: 1 });
    for (let i = 0; i < 100 && !standing(matchOf(await stateOf(people[0], roomId))).rounds[0].winner; i++) for (const p of people) await act(p, roomId, everyone, choose);
    const s = standing(matchOf(await stateOf(people[0], roomId)));
    expect(s.rounds[0].shots.red).toHaveLength(4);
    expect(s.rounds[0].shots.blue).toHaveLength(4);
    expect(s.rounds[0].winner).toBe("blue");
    expect(s.over).toBe(false);
  });

  it("a shot's outcome follows the power: too hard goes over, soft is easy to reach", async () => {
    const { roomId, people } = await lobby({ alice: "red", bob: "blue" });
    await people[0].client.startShootout(roomId, everyone);
    // Red kicks too hard (over), blue kicks soft into the keeper's reach next to the dive, then red hits the sweet spot.
    await playOut(people, roomId, everyone, (owe, view) => {
      if (owe === "dive") return { col: 0, row: 0 };
      return view.turn!.k === 0 ? { col: 0, row: 0, power: 100 } : view.turn!.k === 1 ? { col: 1, row: 0, power: 10 } : { col: 0, row: 0, power: 60 };
    }).catch(() => undefined);
    const s = await stateOf(people[0], roomId);
    const [a, b, c] = shotsOf(s);
    expect(a).toMatchObject({ team: "red", outcome: "over" });
    expect(b).toMatchObject({ team: "blue", outcome: "saved" });
    expect(c).toMatchObject({ team: "red", outcome: "saved" });
  });
});

describe("nobody gets stuck", () => {
  it("skips a kicker who goes Offline and plays on with the rest of the team", async () => {
    const { roomId, people, by } = await lobby({ alice: "red", bob: "blue", cara: "red" });
    await by.alice.client.startShootout(roomId, everyone);
    const first = (await stateOf(by.bob, roomId)).turn!;
    expect(first.kicker).toBe(by.alice.uid);
    const offline = (u: string) => u !== by.alice.uid;
    // Bob sees alice gone and hands the turn on: cara kicks.
    expect(nextStep(await stateOf(by.bob, roomId), by.bob.uid, offline, by.bob.client.now())).toBe("skip");
    expect(await act(by.bob, roomId, offline, redScores)).toBe(true);
    const next = (await stateOf(by.bob, roomId)).turn!;
    expect(next).toMatchObject({ k: 0, n: 1, kicker: by.cara.uid, keeper: by.bob.uid });
    // The match finishes without alice.
    const end = await playOut([by.bob, by.cara], roomId, offline, redScores);
    expect(end.abandoned).toBeUndefined();
    expect(shotsOf(end).every((s) => s.kicker !== by.alice.uid)).toBe(true);
  });

  it("skips someone who starts a Focus, the same way", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue", cara: "blue" });
    await by.alice.client.startShootout(roomId, everyone);
    // Red kicks first and blue keeps: the keeper is whoever is first in line by uid.
    const keeper = (await stateOf(by.alice, roomId)).turn!.keeper;
    const focusing = (u: string) => u !== keeper;
    expect(nextStep(await stateOf(by.alice, roomId), by.alice.uid, focusing, by.alice.client.now())).toBe("skip");
    await act(by.alice, roomId, focusing, redScores);
    const turn = (await stateOf(by.alice, roomId)).turn!;
    expect(turn.keeper).not.toBe(keeper);
    expect(turn.n).toBe(1);
  });

  it("keeps a pick that is already in when the other Member is skipped", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue", cara: "blue" });
    await by.alice.client.startShootout(roomId, everyone);
    const s0 = await stateOf(by.alice, roomId);
    await by.alice.client.shootoutKick(roomId, s0.turn!, { col: 1, row: 1, power: 60 });
    const keeper = s0.turn!.keeper;
    const gone = (u: string) => u !== keeper;
    await act(by.alice, roomId, gone, redScores);
    const s1 = await stateOf(by.alice, roomId);
    expect(s1.turn).toMatchObject({ kicked: true, kicker: by.alice.uid });
    expect(s1.turn!.keeper).not.toBe(keeper);
    const end = await playOut([by.alice, by.bob, by.cara], roomId, everyone, redScores);
    expect(shotsOf(end)[0]).toMatchObject({ col: 1, row: 1, power: 60 });
  });

  it("hands on to someone else when an online Member times out, and doesn't ask them again for that shot", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue", cara: "red" });
    await by.alice.client.startShootout(roomId, everyone);
    const s0 = await stateOf(by.alice, roomId);
    expect(nextStep(s0, by.alice.uid, everyone, by.alice.client.now())).toBeNull();
    advance(TUNING.turnMs + 1000);
    expect(nextStep(s0, by.alice.uid, everyone, by.alice.client.now())).toBe("skip");
    await act(by.cara, roomId, everyone, redScores);
    const s1 = await stateOf(by.alice, roomId);
    expect(s1.phase).toBe("play");
    expect(s1.turn).toMatchObject({ n: 1, kicker: by.cara.uid });
    expect(s1.turn!.out).toMatchObject({ [by.alice.uid]: true });
  });

  it("a slow but online player in a 1v1 holds the match up rather than ending it", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue" });
    await by.alice.client.startShootout(roomId, everyone);
    const s0 = await stateOf(by.alice, roomId);
    advance(TUNING.turnMs + 1000);
    expect(nextStep(s0, by.bob.uid, everyone, by.bob.client.now())).toBe("skip");
    await act(by.bob, roomId, everyone, redScores);
    expect(await stateOf(by.bob, roomId)).toEqual(s0);
    // They can still kick, and the match goes on.
    expect(await act(by.alice, roomId, everyone, redScores)).toBe(true);
    // Those playing can call it off.
    await by.bob.client.endShootout(roomId, true);
    expect((await stateOf(by.bob, roomId)).phase).toBe("over");
  });

  it("a Member only watching ends a stuck match only once its turn has waited too long", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue" }, ["alice", "bob", "cara"]);
    await by.alice.client.startShootout(roomId, everyone);
    const s = await stateOf(by.cara, roomId);
    const nobody = () => false;
    expect(nextStep(s, by.cara.uid, nobody, by.cara.client.now())).toBeNull();
    expect(nextStep(s, by.alice.uid, nobody, by.alice.client.now())).toBe("abandon");
    advance(TUNING.turnMs + 1000);
    expect(nextStep(s, by.cara.uid, nobody, by.cara.client.now())).toBe("abandon");
  });

  it("ends with no winner when a team is left empty, seen even by someone only watching", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue", cara: "red" });
    await by.alice.client.startShootout(roomId, everyone);
    const nobodyRed = (u: string) => u === by.bob.uid;
    // Dev, a Member not playing, would also see it: here bob is the one to notice.
    expect(nextStep(await stateOf(by.bob, roomId), by.bob.uid, nobodyRed, by.bob.client.now())).toBe("abandon");
    await act(by.bob, roomId, nobodyRed, redScores);
    const s = await stateOf(by.bob, roomId);
    expect(s.phase).toBe("over");
    const v = shootoutView(s, by.bob.uid);
    expect(v.winner).toBeNull();
    expect(v.abandoned).toBe(true);
  });

  it("a match someone left half-way is ended by whoever is still there", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue" });
    await by.alice.client.startShootout(roomId, everyone);
    await act(by.alice, roomId, everyone, redScores);
    await act(by.bob, roomId, everyone, redScores);
    await act(by.alice, roomId, everyone, redScores);
    const gone = (u: string) => u === by.alice.uid;
    expect(nextStep(await stateOf(by.alice, roomId), by.alice.uid, gone, by.alice.client.now())).toBe("abandon");
  });

  it("only one of two racing settlers lands, and the match is not doubled", async () => {
    const { roomId, by } = await lobby({ alice: "red", bob: "blue" });
    await by.alice.client.startShootout(roomId, everyone);
    const s0 = await stateOf(by.alice, roomId);
    await by.alice.client.shootoutKick(roomId, s0.turn!, { col: 0, row: 0, power: 60 });
    await by.bob.client.shootoutDive(roomId, s0.turn!, { col: 2, row: 1 });
    const s1 = await stateOf(by.alice, roomId);
    const results = await Promise.allSettled([by.alice.client.settleShootout(roomId, s1, everyone), by.bob.client.settleShootout(roomId, s1, everyone)]);
    expect(results.filter((r) => r.status === "fulfilled" && r.value).length).toBe(1);
    expect(shotsOf(await stateOf(by.alice, roomId))).toHaveLength(1);
  });
});

describe("who counts as here", () => {
  const m = (presence: string, phase = "break", lastSeen?: number) => ({ presence, lastSeen, timer: { phase } });
  it("gives Offline a short grace, but a Focus counts at once", () => {
    expect(isAvailable(m("online"), 1000)).toBe(true);
    expect(isAvailable(m("away"), 1000)).toBe(true);
    expect(isAvailable(m("offline", "none", 1000), 1000 + OFFLINE_GRACE_MS)).toBe(true);
    expect(isAvailable(m("offline", "none", 1000), 1001 + OFFLINE_GRACE_MS)).toBe(false);
    expect(isAvailable(m("offline"), 1000)).toBe(false);
    expect(isAvailable(m("online", "focus"), 1000)).toBe(false);
    expect(isAvailable(m("offline", "focus", 990), 1000)).toBe(false);
    expect(isAvailable(undefined, 1000)).toBe(false);
  });
});

describe("playing again", () => {
  it("opens a fresh lobby with the same teams, and its picks are cleared", async () => {
    const { roomId, people, by } = await lobby({ alice: "red", bob: "blue" });
    await by.alice.client.startShootout(roomId, everyone);
    await playOut(people, roomId, everyone, redScores);
    await by.bob.client.openShootoutLobby(roomId);
    const s = await stateOf(by.bob, roomId);
    expect(s.phase).toBe("lobby");
    expect(s.shots).toBeUndefined();
    expect(s.teams).toEqual({ [by.alice.uid]: "red", [by.bob.uid]: "blue" });
    expect(await by.alice.store.get(`shootout/${roomId}/picks`)).toBeNull();
    await by.alice.client.startShootout(roomId, everyone);
    expect((await stateOf(by.bob, roomId)).turn).toMatchObject({ k: 0, n: 0 });
  });

  it("leaving the Room as its last Member clears the shootout", async () => {
    const { roomId, by } = await lobby({ alice: "red" }, ["alice"]);
    expect(await by.alice.store.get(`shootout/${roomId}/state/phase`)).toBe("lobby");
    await by.alice.client.leaveRoom(roomId);
    expect(await by.alice.store.get(`shootout/${roomId}`)).toBeNull();
  });
});
