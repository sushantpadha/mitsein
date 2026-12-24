import { get, ref, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs, type Person } from "./people";
import { playOut, redScores, stateOf, type Player } from "../src/shootout/sim";
import { shootoutView, shotsOf, type RawTurn } from "../src/shootout/play";

const denied = /permission/i;
const everyone = () => true;
const base = (roomId: string) => `shootout/${roomId}`;

/** Alice and Cara are red, Bob is blue, Dev is in the Room but not playing. The match is started. */
async function started() {
  const { roomId, people } = await roomWith("alice", "bob", "cara", "dev");
  const [alice, bob, cara, dev] = people;
  await alice.client.chooseShootoutTeam(roomId, "red");
  await cara.client.chooseShootoutTeam(roomId, "red");
  await bob.client.chooseShootoutTeam(roomId, "blue");
  await alice.client.startShootout(roomId, everyone);
  const turn = (await stateOf(alice, roomId)).turn!;
  const by = (uid: string) => people.find((p) => p.uid === uid)!;
  const kicker = by(turn.kicker);
  const keeper = by(turn.keeper);
  const bystander = people.find((p) => p !== kicker && p !== keeper && p !== dev)!;
  return { roomId, people, alice, bob, cara, dev, turn, kicker, keeper, bystander };
}

const kickPicks = (roomId: string, turn: RawTurn, over: Record<string, unknown> = {}) => ({
  [`${base(roomId)}/picks/kick`]: { k: turn.k, col: 0, row: 0, power: 60, ...over },
  [`${base(roomId)}/state/turn/kicked`]: true,
});
const divePicks = (roomId: string, turn: RawTurn, over: Record<string, unknown> = {}) => ({
  [`${base(roomId)}/picks/dive`]: { k: turn.k, col: 2, row: 1, ...over },
  [`${base(roomId)}/state/turn/dived`]: true,
});

describe("the lobby's rules", () => {
  it("takes the shootout as a Break Activity, picked at the Arcade, and only on a Break", async () => {
    const { roomId, people: [alice] } = await roomWith("alice", "bob");
    await alice.client.startBreak(roomId, "arcade");
    await alice.client.setBreakActivity(roomId, "shootout");
    const at = ref(alice.db, `rooms/${roomId}/timers/${alice.uid}/activity`);
    expect((await get(at)).val()).toBe("shootout");
    await expect(set(at, "penalties")).rejects.toThrow(denied);
    await alice.client.startFocus(roomId);
    await expect(set(at, "shootout")).rejects.toThrow(denied);
  });

  it("each Member picks only their own team, and a stranger picks none", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const stranger = await signInAs("mallory");
    await alice.client.chooseShootoutTeam(roomId, "red");
    await expect(set(ref(bob.db, `${base(roomId)}/state/teams/${alice.uid}`), "blue")).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `${base(roomId)}/state/teams/${bob.uid}`), "green")).rejects.toThrow(denied);
    await expect(set(ref(stranger.db, `${base(roomId)}/state/teams/${stranger.uid}`), "blue")).rejects.toThrow(denied);
    await expect(get(ref(stranger.db, `${base(roomId)}/state`))).rejects.toThrow(denied);
    await bob.client.chooseShootoutTeam(roomId, "blue");
    expect((await stateOf(alice, roomId)).teams).toEqual({ [alice.uid]: "red", [bob.uid]: "blue" });
  });

  it("only someone on a team starts it, and the first turn is shot 0", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "cara");
    const [alice, bob, cara] = people;
    await alice.client.chooseShootoutTeam(roomId, "red");
    await bob.client.chooseShootoutTeam(roomId, "blue");
    const turn = { n: 0, k: 0, kicker: alice.uid, keeper: bob.uid, at: serverTimestamp() };
    const start = (p: Person, t: object) => update(ref(p.db), { [`${base(roomId)}/state/phase`]: "play", [`${base(roomId)}/state/turn`]: t });
    await expect(start(cara, turn)).rejects.toThrow(denied);
    await expect(start(alice, { ...turn, k: 3 })).rejects.toThrow(denied);
    await expect(start(alice, { ...turn, kicker: cara.uid })).rejects.toThrow(denied);
    await start(alice, turn);
  });

  it("teams are frozen once it is on", async () => {
    const { roomId, bob, dev } = await started();
    await expect(set(ref(bob.db, `${base(roomId)}/state/teams/${bob.uid}`), "red")).rejects.toThrow(denied);
    await expect(set(ref(dev.db, `${base(roomId)}/state/teams/${dev.uid}`), "red")).rejects.toThrow(denied);
    await expect(set(ref(dev.db, `${base(roomId)}/state`), { phase: "lobby" })).rejects.toThrow(denied);
  });
});

describe("only the Member whose turn it is moves", () => {
  it("the kicker kicks once, and nobody else can write a kick", async () => {
    const { roomId, turn, kicker, keeper, bystander, dev } = await started();
    for (const other of [keeper, bystander, dev]) await expect(update(ref(other.db), kickPicks(roomId, turn))).rejects.toThrow(denied);
    await expect(update(ref(kicker.db), kickPicks(roomId, turn, { k: 1 }))).rejects.toThrow(denied);
    await expect(update(ref(kicker.db), kickPicks(roomId, turn, { col: 3 }))).rejects.toThrow(denied);
    await expect(update(ref(kicker.db), kickPicks(roomId, turn, { row: 2 }))).rejects.toThrow(denied);
    await expect(update(ref(kicker.db), kickPicks(roomId, turn, { power: 101 }))).rejects.toThrow(denied);
    await expect(update(ref(kicker.db), kickPicks(roomId, turn, { extra: 1 }))).rejects.toThrow(denied);
    await kicker.client.shootoutKick(roomId, turn, { col: 1, row: 1, power: 70 });
    // A second kick, to change an aim after seeing the dive, is refused.
    await expect(update(ref(kicker.db), kickPicks(roomId, turn, { col: 2 }))).rejects.toThrow(denied);
    await expect(set(ref(kicker.db, `${base(roomId)}/picks/kick`), { k: turn.k, col: 2, row: 0, power: 70 })).rejects.toThrow(denied);
    expect((await stateOf(kicker, roomId)).turn).toMatchObject({ kicked: true });
  });

  it("the keeper dives once, and nobody else can write a dive", async () => {
    const { roomId, turn, kicker, keeper, bystander, dev } = await started();
    for (const other of [kicker, bystander, dev]) await expect(update(ref(other.db), divePicks(roomId, turn))).rejects.toThrow(denied);
    await expect(update(ref(keeper.db), divePicks(roomId, turn, { k: 4 }))).rejects.toThrow(denied);
    await keeper.client.shootoutDive(roomId, turn, { col: 1, row: 0 });
    await expect(update(ref(keeper.db), divePicks(roomId, turn, { col: 0 }))).rejects.toThrow(denied);
  });

  it("nobody else can mark a pick as in", async () => {
    const { roomId, kicker, keeper, bystander } = await started();
    await expect(set(ref(keeper.db, `${base(roomId)}/state/turn/kicked`), true)).rejects.toThrow(denied);
    await expect(set(ref(bystander.db, `${base(roomId)}/state/turn/dived`), true)).rejects.toThrow(denied);
    await expect(set(ref(kicker.db, `${base(roomId)}/state/turn/dived`), true)).rejects.toThrow(denied);
  });

  it("nobody can hand the turn on while it is held by someone Online and in time", async () => {
    const { roomId, turn, kicker, keeper, bystander } = await started();
    const next = { ...turn, n: turn.n + 1, kicker: bystander.uid, at: serverTimestamp() };
    // Everyone is Offline in these tests until they connect.
    for (const p of [kicker, keeper]) await p.client.connect(roomId, "desktop").markActive();
    await expect(set(ref(bystander.db, `${base(roomId)}/state/turn`), next)).rejects.toThrow(denied);
    await expect(set(ref(keeper.db, `${base(roomId)}/state/turn`), next)).rejects.toThrow(denied);
  });
});

describe("stuck turns", () => {
  it("a kicker who is Offline can be skipped, by one step, and never twice at once", async () => {
    const { roomId, turn, kicker, keeper, bystander } = await started();
    const next = { n: turn.n + 1, k: turn.k, kicker: bystander.uid, keeper: turn.keeper, at: serverTimestamp() };
    const keeperPresence = keeper.client.connect(roomId, "desktop");
    await keeperPresence.markActive();
    const s = await stateOf(kicker, roomId);
    expect(s.turn).toBeDefined();
    await expect(set(ref(bystander.db, `${base(roomId)}/state/turn`), { ...next, n: turn.n + 2 })).rejects.toThrow(denied);
    await expect(set(ref(bystander.db, `${base(roomId)}/state/turn`), { ...next, k: turn.k + 1 })).rejects.toThrow(denied);
    await set(ref(bystander.db, `${base(roomId)}/state/turn`), next);
    // The same skip again, from the old turn, is refused: it has already moved.
    await expect(set(ref(keeper.db, `${base(roomId)}/state/turn`), next)).rejects.toThrow(denied);
    expect((await stateOf(keeper, roomId)).turn).toMatchObject({ n: turn.n + 1, kicker: bystander.uid });
  });

  it("a kicker who starts a Focus can be skipped, though connected", async () => {
    const { roomId, turn, keeper, kicker, bystander } = await started();
    for (const p of [kicker, keeper]) await p.client.connect(roomId, "desktop").markActive();
    const next = { n: turn.n + 1, k: turn.k, kicker: bystander.uid, keeper: turn.keeper, at: serverTimestamp() };
    await expect(set(ref(keeper.db, `${base(roomId)}/state/turn`), next)).rejects.toThrow(denied);
    await kicker.client.startFocus(roomId);
    await set(ref(keeper.db, `${base(roomId)}/state/turn`), next);
  });

  it("a Member on a team can end it; a spectator or a stranger cannot, while the turn is fresh", async () => {
    const { roomId, dev, bystander } = await started();
    const stranger = await signInAs("mallory");
    for (const p of [stranger, dev]) await expect(set(ref(p.db, `${base(roomId)}/state/phase`), "over")).rejects.toThrow(denied);
    await expect(update(ref(dev.db), { [`${base(roomId)}/state/phase`]: "over", [`${base(roomId)}/state/abandoned`]: true })).rejects.toThrow(denied);
    await expect(dev.client.endShootout(roomId, true)).rejects.toThrow(denied);
    await bystander.client.endShootout(roomId, true);
    expect(await stateOf(dev, roomId)).toMatchObject({ phase: "over", abandoned: true });
  });
});

describe("revealed together", () => {
  it("a pick is private to its author until both are in", async () => {
    const { roomId, turn, kicker, keeper, bystander, dev } = await started();
    const read = (p: Person, which: "kick" | "dive") => get(ref(p.db, `${base(roomId)}/picks/${which}`));
    await kicker.client.shootoutKick(roomId, turn, { col: 2, row: 1, power: 70 });
    expect((await read(kicker, "kick")).val()).toMatchObject({ col: 2, row: 1, power: 70 });
    // Neither the keeper (who has yet to dive) nor anyone else can read it yet.
    for (const p of [keeper, bystander, dev]) await expect(read(p, "kick")).rejects.toThrow(denied);
    await keeper.client.shootoutDive(roomId, turn, { col: 0, row: 0 });
    await expect(read(kicker, "dive")).resolves.toBeDefined();
    // Both in: revealed to everyone in the Room.
    for (const p of [kicker, keeper, bystander, dev]) {
      expect((await read(p, "kick")).val()).toMatchObject({ col: 2, row: 1, power: 70 });
      expect((await read(p, "dive")).val()).toMatchObject({ col: 0, row: 0 });
    }
    const stranger = await signInAs("mallory");
    await expect(read(stranger, "kick")).rejects.toThrow(denied);
  });

  it("the keeper's dive stays hidden from the kicker until the kick is in too", async () => {
    const { roomId, turn, kicker, keeper } = await started();
    await keeper.client.shootoutDive(roomId, turn, { col: 1, row: 1 });
    await expect(get(ref(kicker.db, `${base(roomId)}/picks/dive`))).rejects.toThrow(denied);
    expect((await get(ref(keeper.db, `${base(roomId)}/picks/dive`))).val()).toMatchObject({ col: 1, row: 1 });
  });
});

describe("settling a shot", () => {
  it("is refused before both picks are in, when it differs from them, and to a Member not playing", async () => {
    const { roomId, turn, kicker, keeper, bystander, dev } = await started();
    const shot = (over: Record<string, unknown> = {}) => ({ team: "red", kicker: turn.kicker, keeper: turn.keeper, col: 0, row: 0, power: 60, dcol: 2, drow: 1, outcome: "goal", ...over });
    await expect(set(ref(kicker.db, `${base(roomId)}/state/shots/0`), shot())).rejects.toThrow(denied);
    await kicker.client.shootoutKick(roomId, turn, { col: 0, row: 0, power: 60 });
    await expect(set(ref(kicker.db, `${base(roomId)}/state/shots/0`), shot())).rejects.toThrow(denied);
    await keeper.client.shootoutDive(roomId, turn, { col: 2, row: 1 });
    await expect(set(ref(dev.db, `${base(roomId)}/state/shots/0`), shot())).rejects.toThrow(denied);
    await expect(set(ref(bystander.db, `${base(roomId)}/state/shots/0`), shot({ col: 1 }))).rejects.toThrow(denied);
    await expect(set(ref(bystander.db, `${base(roomId)}/state/shots/0`), shot({ dcol: 0 }))).rejects.toThrow(denied);
    await expect(set(ref(bystander.db, `${base(roomId)}/state/shots/0`), shot({ kicker: turn.keeper }))).rejects.toThrow(denied);
    await expect(set(ref(bystander.db, `${base(roomId)}/state/shots/1`), shot())).rejects.toThrow(denied);
    await expect(set(ref(bystander.db, `${base(roomId)}/state/shots/0`), shot({ outcome: "great" }))).rejects.toThrow(denied);
    await set(ref(bystander.db, `${base(roomId)}/state/shots/0`), shot());
    // It stays: a shot is written once.
    await expect(set(ref(kicker.db, `${base(roomId)}/state/shots/0`), shot({ outcome: "saved" }))).rejects.toThrow(denied);
  });

  it("the turn only moves on once both picks are in", async () => {
    const { roomId, turn, bystander, kicker, keeper } = await started();
    for (const p of [kicker, keeper, bystander]) await p.client.connect(roomId, "desktop").markActive();
    const next = { n: turn.n + 1, k: turn.k + 1, kicker: turn.keeper, keeper: turn.kicker, at: serverTimestamp() };
    const withShot = { [`${base(roomId)}/state/shots/${turn.k}`]: { team: "red", kicker: turn.kicker, keeper: turn.keeper, col: 0, row: 0, power: 60, dcol: 0, drow: 1, outcome: "saved" }, [`${base(roomId)}/state/turn`]: next };
    await expect(update(ref(bystander.db), withShot)).rejects.toThrow(denied);
    await kicker.client.shootoutKick(roomId, turn, { col: 0, row: 0, power: 60 });
    await expect(update(ref(bystander.db), withShot)).rejects.toThrow(denied);
    await keeper.client.shootoutDive(roomId, turn, { col: 0, row: 1 });
    await update(ref(bystander.db), withShot);
  });
});

describe("what the rules refuse that fair play would", () => {
  const shotOf = (turn: RawTurn, over: Record<string, unknown> = {}) => ({ team: "red", kicker: turn.kicker, keeper: turn.keeper, col: 0, row: 0, power: 60, dcol: 2, drow: 1, outcome: "goal", ...over });

  it("a turn can't move on without its shot being recorded, which would erase a goal", async () => {
    const { roomId, turn, kicker, keeper, bystander } = await started();
    await kicker.client.shootoutKick(roomId, turn, { col: 0, row: 0, power: 60 });
    await keeper.client.shootoutDive(roomId, turn, { col: 2, row: 1 });
    const next = { n: turn.n + 1, k: turn.k + 1, kicker: turn.keeper, keeper: turn.kicker, at: serverTimestamp() };
    for (const p of [bystander, kicker, keeper]) await expect(set(ref(p.db, `${base(roomId)}/state/turn`), next)).rejects.toThrow(denied);
    // With the shot in the same update it goes through.
    await update(ref(bystander.db), { [`${base(roomId)}/state/shots/0`]: shotOf(turn), [`${base(roomId)}/state/turn`]: next });
    expect(shotsOf(await stateOf(kicker, roomId))).toHaveLength(1);
  });

  it("a turn can move on once its shot is already there", async () => {
    const { roomId, turn, kicker, keeper, bystander } = await started();
    await kicker.client.shootoutKick(roomId, turn, { col: 0, row: 0, power: 60 });
    await keeper.client.shootoutDive(roomId, turn, { col: 2, row: 1 });
    await set(ref(bystander.db, `${base(roomId)}/state/shots/0`), shotOf(turn));
    await set(ref(bystander.db, `${base(roomId)}/state/turn`), { n: turn.n + 1, k: turn.k + 1, kicker: turn.keeper, keeper: turn.kicker, at: serverTimestamp() });
  });

  it("the next kicker and keeper are on different teams, whichever way the turn changes", async () => {
    const { roomId, turn, kicker, keeper, bystander } = await started();
    const sameTeam = { n: turn.n + 1, k: turn.k, kicker: kicker.uid, keeper: bystander.uid, at: serverTimestamp() };
    // A skip, with everyone Offline here so the rules allow it, naming two of red.
    await expect(set(ref(bystander.db, `${base(roomId)}/state/turn`), sameTeam)).rejects.toThrow(denied);
    // Nor may a skip hand the kick to the other team.
    await expect(set(ref(keeper.db, `${base(roomId)}/state/turn`), { ...sameTeam, kicker: keeper.uid })).rejects.toThrow(denied);
    await kicker.client.shootoutKick(roomId, turn, { col: 0, row: 0, power: 60 });
    await keeper.client.shootoutDive(roomId, turn, { col: 2, row: 1 });
    const bad = { n: turn.n + 1, k: turn.k + 1, kicker: kicker.uid, keeper: bystander.uid, at: serverTimestamp() };
    await expect(update(ref(bystander.db), { [`${base(roomId)}/state/shots/0`]: shotOf(turn), [`${base(roomId)}/state/turn`]: bad })).rejects.toThrow(denied);
    expect(shotsOf(await stateOf(kicker, roomId))).toHaveLength(0);
  });

  it("a pick can't be marked as in without it", async () => {
    const { roomId, turn, kicker, keeper } = await started();
    await expect(set(ref(kicker.db, `${base(roomId)}/state/turn/kicked`), true)).rejects.toThrow(denied);
    await expect(set(ref(keeper.db, `${base(roomId)}/state/turn/dived`), true)).rejects.toThrow(denied);
    // Nor with a pick for another shot.
    await expect(update(ref(kicker.db), kickPicks(roomId, turn, { k: 2 }))).rejects.toThrow(denied);
    await expect(update(ref(keeper.db), divePicks(roomId, turn, { k: 2 }))).rejects.toThrow(denied);
    await kicker.client.shootoutKick(roomId, turn, { col: 0, row: 0, power: 60 });
    await keeper.client.shootoutDive(roomId, turn, { col: 1, row: 1 });
    expect(await stateOf(kicker, roomId)).toMatchObject({ turn: { kicked: true, dived: true } });
  });

  it("each Member writes only their own team, whether there is a lobby, none, or the last match is over", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const whole = (uid: string) => ({ phase: "lobby", teams: { [uid]: "red" } });
    // No shootout yet.
    await expect(set(ref(bob.db, `${base(roomId)}/state`), whole(alice.uid))).rejects.toThrow(denied);
    await expect(update(ref(bob.db, `${base(roomId)}/state`), { [`teams/${alice.uid}`]: "red" })).rejects.toThrow(denied);
    await alice.client.chooseShootoutTeam(roomId, "red");
    await bob.client.chooseShootoutTeam(roomId, "blue");
    await alice.client.startShootout(roomId, everyone);
    await alice.client.endShootout(roomId, true);
    // Over.
    await expect(set(ref(bob.db, `${base(roomId)}/state`), whole(alice.uid))).rejects.toThrow(denied);
    await expect(update(ref(bob.db, `${base(roomId)}/state`), { phase: "lobby", [`teams/${alice.uid}`]: "blue" })).rejects.toThrow(denied);
    // Opening the lobby again is allowed and leaves everyone's team alone.
    await bob.client.openShootoutLobby(roomId);
    expect((await stateOf(alice, roomId)).teams).toEqual({ [alice.uid]: "red", [bob.uid]: "blue" });
  });

  it("play starts only with a first turn between a kicker and a keeper on different teams", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "cara");
    const [alice, bob, cara] = people;
    await alice.client.chooseShootoutTeam(roomId, "red");
    await cara.client.chooseShootoutTeam(roomId, "red");
    await bob.client.chooseShootoutTeam(roomId, "blue");
    const turn = (kicker: string, keeper: string) => ({ n: 0, k: 0, kicker, keeper, at: serverTimestamp() });
    const s = (t?: object) => ({ [`${base(roomId)}/state/phase`]: "play", ...(t ? { [`${base(roomId)}/state/turn`]: t } : {}) });
    await expect(update(ref(alice.db), s())).rejects.toThrow(denied);
    await expect(update(ref(alice.db), s(turn(alice.uid, cara.uid)))).rejects.toThrow(denied);
    // A turn without going to play.
    await expect(update(ref(alice.db), { [`${base(roomId)}/state/turn`]: turn(alice.uid, bob.uid) })).rejects.toThrow(denied);
    await update(ref(alice.db), s(turn(alice.uid, bob.uid)));
  });
});

describe("when the Room goes", () => {
  it("the shootout goes when the last Member leaves, and not before", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.chooseShootoutTeam(roomId, "red");
    await alice.client.leaveRoom(roomId);
    expect((await get(ref(bob.db, `${base(roomId)}/state/phase`))).val()).toBe("lobby");
    await expect(set(ref(bob.db, base(roomId)), null)).rejects.toThrow(denied);
    await bob.client.leaveRoom(roomId);
    // Read as the emulator's admin: the Room is gone, so nobody is a Member any more.
    const res = await fetch(`http://127.0.0.1:9000/${base(roomId)}.json?ns=demo-mitsein-default-rtdb`, { headers: { Authorization: "Bearer owner" } });
    expect(await res.json()).toBeNull();
  });
});

describe("one real round trip", () => {
  it("2v1 plays through to a winner on the emulators, the same on every screen", async () => {
    const { roomId, people } = await started();
    const players = people.slice(0, 3) as Player[];
    const end = await playOut(players, roomId, everyone, redScores);
    expect(end.phase).toBe("over");
    expect(shotsOf(end)).toHaveLength(12);
    for (const p of people) expect(shootoutView(await stateOf(p, roomId), p.uid)).toMatchObject({ winner: "red", phase: "over" });
    // Over: the lobby can open again by anyone in the Room, keeping the teams; mid-match it can't.
    await people[3].client.openShootoutLobby(roomId);
    expect((await stateOf(people[0], roomId)).phase).toBe("lobby");
  });
});
