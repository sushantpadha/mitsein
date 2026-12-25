import { get, ref, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs, type Person } from "./people";
import { playOut, redPots, stateOf, type Player } from "../src/pool/sim";
import { poolView, shotsOf, type RawTurn } from "../src/pool/play";

const denied = /permission/i;
const everyone = () => true;
const base = (roomId: string) => `pool/${roomId}`;

/** Alice and Cara are red, Bob is blue, Dev is in the Room but not playing. The match is started. */
async function started() {
  const { roomId, people } = await roomWith("alice", "bob", "cara", "dev");
  const [alice, bob, cara, dev] = people;
  await alice.client.choosePoolTeam(roomId, "red");
  await cara.client.choosePoolTeam(roomId, "red");
  await bob.client.choosePoolTeam(roomId, "blue");
  await alice.client.startPool(roomId, everyone);
  const turn = (await stateOf(alice, roomId)).turn!;
  const by = (uid: string) => people.find((p) => p.uid === uid)!;
  const shooter = by(turn.kicker);
  const teammate = people.find((p) => p !== shooter && p !== bob && p !== dev)!;
  return { roomId, people, alice, bob, cara, dev, turn, shooter, teammate };
}

/** A shot the rules accept, for the turn: the cue ball and one ball left, the rest potted. */
const shotBody = (turn: RawTurn, over: Record<string, unknown> = {}) => ({
  team: "red",
  kicker: turn.kicker,
  ang: 120,
  pw: 55,
  pos: { 0: { x: 380, y: 400 }, 3: { x: 900, y: 300 } },
  potted: { 1: 1, 2: 2 },
  ...over,
});
/** The write a shooter makes: the shot and the turn moving on to `next`. */
const shoot = (roomId: string, turn: RawTurn, next: string, shot: object = shotBody(turn), moved: Record<string, unknown> = {}) => ({
  [`${base(roomId)}/state/shots/${turn.k}`]: shot,
  [`${base(roomId)}/state/turn`]: { n: turn.n + 1, k: turn.k + 1, kicker: next, at: serverTimestamp(), ...moved },
});

/** Makes the turn look a minute old, as only the emulator's owner can. */
async function age(roomId: string) {
  const url = `http://127.0.0.1:9000/${base(roomId)}/state/turn/at.json?ns=demo-mitsein-default-rtdb`;
  const res = await fetch(url, { method: "PUT", headers: { Authorization: "Bearer owner" }, body: String(Date.now() - 60_000) });
  expect(res.ok).toBe(true);
}

describe("the lobby's rules", () => {
  it("each Member picks only their own team, and a stranger picks none and reads nothing", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const stranger = await signInAs("mallory");
    await alice.client.choosePoolTeam(roomId, "red");
    await expect(set(ref(bob.db, `${base(roomId)}/state/teams/${alice.uid}`), "blue")).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `${base(roomId)}/state/teams/${bob.uid}`), "green")).rejects.toThrow(denied);
    await expect(set(ref(stranger.db, `${base(roomId)}/state/teams/${stranger.uid}`), "blue")).rejects.toThrow(denied);
    await expect(get(ref(stranger.db, `${base(roomId)}/state`))).rejects.toThrow(denied);
    await bob.client.choosePoolTeam(roomId, "blue");
    expect((await stateOf(alice, roomId)).teams).toEqual({ [alice.uid]: "red", [bob.uid]: "blue" });
  });

  it("only someone on a team starts it, with shot 0 for one of that team", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "cara");
    const [alice, bob, cara] = people;
    await alice.client.choosePoolTeam(roomId, "red");
    await bob.client.choosePoolTeam(roomId, "blue");
    const turn = { n: 0, k: 0, kicker: alice.uid, at: serverTimestamp() };
    const start = (p: Person, t: object) => update(ref(p.db), { [`${base(roomId)}/state/phase`]: "play", [`${base(roomId)}/state/turn`]: t });
    await expect(start(cara, turn)).rejects.toThrow(denied);
    await expect(start(alice, { ...turn, k: 3 })).rejects.toThrow(denied);
    await expect(start(alice, { ...turn, kicker: cara.uid })).rejects.toThrow(denied);
    await expect(start(alice, { ...turn, extra: 1 })).rejects.toThrow(denied);
    await expect(update(ref(alice.db), { [`${base(roomId)}/state/phase`]: "play" })).rejects.toThrow(denied);
    await start(alice, turn);
  });

  it("teams are frozen once it is on, and nobody rewrites the state whole", async () => {
    const { roomId, bob, dev, alice } = await started();
    await expect(set(ref(bob.db, `${base(roomId)}/state/teams/${bob.uid}`), "red")).rejects.toThrow(denied);
    await expect(set(ref(dev.db, `${base(roomId)}/state/teams/${dev.uid}`), "red")).rejects.toThrow(denied);
    await expect(set(ref(dev.db, `${base(roomId)}/state`), { phase: "lobby" })).rejects.toThrow(denied);
    await expect(alice.client.openPoolLobby(roomId)).rejects.toThrow();
  });
});

describe("only the shooter shoots", () => {
  it("the shooter's shot is stored and the turn moves on in the same write", async () => {
    const { roomId, turn, shooter, teammate, bob } = await started();
    await update(ref(shooter.db), shoot(roomId, turn, bob.uid));
    const s = await stateOf(bob, roomId);
    expect(shotsOf(s)).toHaveLength(1);
    expect(s.turn).toMatchObject({ n: 1, k: 1, kicker: bob.uid });
    expect(poolView(s, teammate.uid).phase).toBe("play");
  });

  it("nobody else can write the shot: not a teammate, not the other team, not a spectator, not a stranger", async () => {
    const { roomId, turn, teammate, bob, dev } = await started();
    const stranger = await signInAs("mallory");
    for (const p of [teammate, bob, dev, stranger]) {
      await expect(update(ref(p.db), shoot(roomId, turn, bob.uid))).rejects.toThrow(denied);
      await expect(set(ref(p.db), null)).rejects.toThrow();
      await expect(set(ref(p.db, `${base(roomId)}/state/shots/${turn.k}`), shotBody(turn, { kicker: p.uid }))).rejects.toThrow(denied);
    }
    expect(shotsOf(await stateOf(bob, roomId))).toHaveLength(0);
  });

  it("a turn moves on only with its shot recorded", async () => {
    const { roomId, turn, shooter, teammate, bob } = await started();
    const bare = { n: turn.n + 1, k: turn.k + 1, kicker: bob.uid, at: serverTimestamp() };
    for (const p of [shooter, teammate]) await expect(set(ref(p.db, `${base(roomId)}/state/turn`), bare)).rejects.toThrow(denied);
    // A shot on its own, with the turn left where it is, is refused too.
    await expect(set(ref(shooter.db, `${base(roomId)}/state/shots/${turn.k}`), shotBody(turn))).rejects.toThrow(denied);
    expect((await stateOf(bob, roomId)).turn).toMatchObject({ n: 0, k: 0 });
  });

  it("the shot is for this turn only: its own number, once, from its own team", async () => {
    const { roomId, turn, shooter, bob, teammate } = await started();
    const other = [teammate, bob].find((p) => p.uid !== turn.kicker)!;
    await expect(update(ref(shooter.db), { ...shoot(roomId, turn, bob.uid), [`${base(roomId)}/state/shots/${turn.k}`]: null, [`${base(roomId)}/state/shots/${turn.k + 1}`]: shotBody(turn) })).rejects.toThrow(denied);
    await expect(update(ref(shooter.db), shoot(roomId, turn, bob.uid, shotBody(turn, { team: "blue" })))).rejects.toThrow(denied);
    await expect(update(ref(shooter.db), shoot(roomId, turn, bob.uid, shotBody(turn, { kicker: other.uid })))).rejects.toThrow(denied);
    await expect(update(ref(shooter.db), shoot(roomId, turn, bob.uid, shotBody(turn, { stray: 1 })))).rejects.toThrow(denied);
    await update(ref(shooter.db), shoot(roomId, turn, bob.uid));
    // The turn has moved on: the same write again is refused, and so is a second shot at k 0.
    await expect(update(ref(shooter.db), shoot(roomId, turn, bob.uid))).rejects.toThrow(denied);
    await expect(set(ref(shooter.db, `${base(roomId)}/state/shots/${turn.k}`), shotBody(turn))).rejects.toThrow(denied);
  });

  it("the same shooter may shoot again, a teammate may not take it, and 16 balls fit", async () => {
    const { roomId, turn, shooter, teammate } = await started();
    const rack = Object.fromEntries(Array.from({ length: 16 }, (_, i) => [i, { x: 400 + i * 100, y: 300 + i * 40 }]));
    await update(ref(shooter.db), shoot(roomId, turn, shooter.uid, shotBody(turn, { pos: rack, potted: {}, first: 1 })));
    const s = await stateOf(shooter, roomId);
    expect(s.turn).toMatchObject({ k: 1, kicker: shooter.uid });
    const again = s.turn!;
    await expect(update(ref(teammate.db), shoot(roomId, again, teammate.uid))).rejects.toThrow(denied);
    await update(ref(shooter.db), shoot(roomId, again, shooter.uid));
    expect(shotsOf(await stateOf(shooter, roomId))).toHaveLength(2);
  });

  it("a match is capped at 300 shots", async () => {
    const { roomId, turn, shooter, bob } = await started();
    const put = async (path: string, v: number) => expect((await fetch(`http://127.0.0.1:9000/${base(roomId)}/state/turn/${path}.json?ns=demo-mitsein-default-rtdb`, { method: "PUT", headers: { Authorization: "Bearer owner" }, body: String(v) })).ok).toBe(true);
    await put("k", 299);
    const last = { ...turn, k: 299 };
    await update(ref(shooter.db), shoot(roomId, last, shooter.uid));
    await put("k", 300);
    await expect(update(ref(shooter.db), shoot(roomId, { ...turn, k: 300 }, shooter.uid))).rejects.toThrow(denied);
  });

  it("the turn moves one step, to someone on a team", async () => {
    const { roomId, turn, shooter, bob, dev } = await started();
    for (const moved of [{ n: turn.n + 2 }, { k: turn.k + 2 }, { n: turn.n }, { k: turn.k }]) await expect(update(ref(shooter.db), shoot(roomId, turn, bob.uid, shotBody(turn), moved))).rejects.toThrow(denied);
    // The next shooter has to be on a team: a spectator, a stranger's id or nothing at all isn't.
    await expect(update(ref(shooter.db), shoot(roomId, turn, dev.uid))).rejects.toThrow(denied);
    await expect(update(ref(shooter.db), shoot(roomId, turn, "nobody"))).rejects.toThrow(denied);
    await expect(update(ref(shooter.db), shoot(roomId, turn, bob.uid, shotBody(turn), { at: 1 + Date.now() + 60_000 }))).rejects.toThrow(denied);
    await update(ref(shooter.db), shoot(roomId, turn, bob.uid));
  });

  it("sizes, types and positions are checked", async () => {
    const { roomId, turn, shooter, bob } = await started();
    const ball = (x: number, y: number) => ({ x, y });
    const bad: [string, Record<string, unknown>][] = [
      ["a ball past the right cushion", { pos: { 0: ball(380, 400), 3: ball(2371, 300) } }],
      ["a ball past the left cushion", { pos: { 0: ball(29, 400) } }],
      ["a ball below the table", { pos: { 0: ball(380, 1171) } }],
      ["a ball off the top", { pos: { 0: ball(380, -5) } }],
      ["a fractional position", { pos: { 0: ball(380.5, 400) } }],
      ["a position that is text", { pos: { 0: { x: "380", y: 400 } } }],
      ["no cue ball", { pos: { 3: ball(900, 300) } }],
      ["a ball with no y", { pos: { 0: { x: 380 } } }],
      ["a ball with a stray field", { pos: { 0: { x: 380, y: 400, z: 1 } } }],
      ["a seventeenth ball", { pos: { 0: ball(380, 400), 16: ball(900, 300) } }],
      ["a ball named with text", { pos: { 0: ball(380, 400), cue: ball(900, 300) } }],
      ["no balls at all", { pos: null }],
      ["an angle of 3600", { ang: 3600 }],
      ["a negative angle", { ang: -1 }],
      ["a fractional angle", { ang: 1.5 }],
      ["no power", { pw: 0 }],
      ["too much power", { pw: 101 }],
      ["a power that is text", { pw: "50" }],
      ["a potted ball that is not a ball", { potted: { 16: 1 } }],
      ["a potted ball in true form", { potted: { 1: true } }],
      ["a potted order of 0", { potted: { 1: 0 } }],
      ["a potted order of 17", { potted: { 1: 17 } }],
      ["a first ball of 0", { first: 0 }],
      ["a first ball of 16", { first: 16 }],
      ["a cue ball placed off the table", { cue: ball(2371, 400) }],
      ["a cue ball with a stray field", { cue: { x: 400, y: 400, z: 1 } }],
      ["a potted ball marked false", { potted: { 1: false } }],
      ["a potted ball still on the table", { potted: { 3: 1 } }],
    ];
    for (const [what, over] of bad) {
      await expect(update(ref(shooter.db), shoot(roomId, turn, bob.uid, shotBody(turn, over))), what).rejects.toThrow(denied);
    }
    expect(shotsOf(await stateOf(bob, roomId))).toHaveLength(0);
    // The cue ball may be potted (it goes back to its start), and a table can be cleared.
    await update(ref(shooter.db), shoot(roomId, turn, bob.uid, shotBody(turn, { pos: { 0: ball(380, 400) }, potted: { 0: 1, 1: 2, 2: 3, 3: 4 }, first: 3, cue: ball(400, 600) })));
    expect(shotsOf(await stateOf(bob, roomId))).toHaveLength(1);
  });

  it("the shots and the turn can't be cleared mid-match, nor the state", async () => {
    const { roomId, turn, shooter, bob, dev } = await started();
    await update(ref(shooter.db), shoot(roomId, turn, bob.uid));
    for (const p of [shooter, bob, dev]) {
      await expect(set(ref(p.db, `${base(roomId)}/state/shots/0`), null)).rejects.toThrow(denied);
      await expect(set(ref(p.db, `${base(roomId)}/state/shots`), null)).rejects.toThrow(denied);
      await expect(set(ref(p.db, `${base(roomId)}/state/turn`), null)).rejects.toThrow(denied);
      await expect(set(ref(p.db, `${base(roomId)}/state`), null)).rejects.toThrow(denied);
    }
  });

  it("a shot that wins the match ends it in the same write, and only the shooter's does", async () => {
    const { roomId, turn, shooter, dev } = await started();
    // The end: the shooter records the shot and goes to 'over' without moving the turn.
    const over = { [`${base(roomId)}/state/shots/${turn.k}`]: shotBody(turn), [`${base(roomId)}/state/phase`]: "over" };
    await expect(update(ref(dev.db), over)).rejects.toThrow(denied);
    await update(ref(shooter.db), over);
    expect((await stateOf(dev, roomId)).phase).toBe("over");
  });
});

/** `p` at the table, as their open screen says. */
const sit = (roomId: string, p: Person) => set(ref(p.db, `rooms/${roomId}/atTable/pool/${p.uid}/tab`), true);

describe("stuck turns", () => {
  it("a shooter who is Offline can be skipped, by one step, and never twice at once", async () => {
    const { roomId, turn, shooter, teammate, bob } = await started();
    await bob.client.connect(roomId, "desktop").markActive();
    await sit(roomId, shooter);
    const next = { n: turn.n + 1, k: turn.k, kicker: teammate.uid, at: serverTimestamp() };
    await expect(set(ref(bob.db, `${base(roomId)}/state/turn`), { ...next, n: turn.n + 2 })).rejects.toThrow(denied);
    await expect(set(ref(teammate.db, `${base(roomId)}/state/turn`), { ...next, k: turn.k + 1 })).rejects.toThrow(denied);
    await set(ref(teammate.db, `${base(roomId)}/state/turn`), next);
    // The same skip again, from the old turn, is refused: it has already moved.
    await expect(set(ref(bob.db, `${base(roomId)}/state/turn`), next)).rejects.toThrow(denied);
    expect((await stateOf(shooter, roomId)).turn).toMatchObject({ n: turn.n + 1, kicker: teammate.uid });
  });

  it("nobody can hand the turn on while the shooter is Online and in time", async () => {
    const { roomId, turn, shooter, teammate, bob } = await started();
    await shooter.client.connect(roomId, "desktop").markActive();
    await sit(roomId, shooter);
    const next = { n: turn.n + 1, k: turn.k, kicker: teammate.uid, at: serverTimestamp() };
    for (const p of [teammate, bob, shooter]) await expect(set(ref(p.db, `${base(roomId)}/state/turn`), next)).rejects.toThrow(denied);
  });

  it("a shooter who starts a Focus can be skipped, though connected", async () => {
    const { roomId, turn, shooter, teammate } = await started();
    await shooter.client.connect(roomId, "desktop").markActive();
    await sit(roomId, shooter);
    const next = { n: turn.n + 1, k: turn.k, kicker: teammate.uid, at: serverTimestamp() };
    await expect(set(ref(teammate.db, `${base(roomId)}/state/turn`), next)).rejects.toThrow(denied);
    await shooter.client.startFocus(roomId);
    await set(ref(teammate.db, `${base(roomId)}/state/turn`), next);
  });

  it("a spectator or a stranger can't hand it on even when it is stale; a team Member can", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "cara", "dev");
    const [alice, bob, cara, dev] = people;
    await alice.client.choosePoolTeam(roomId, "red");
    await cara.client.choosePoolTeam(roomId, "red");
    await bob.client.choosePoolTeam(roomId, "blue");
    const stranger = await signInAs("mallory");
    // A match whose first turn began a minute ago.
    const first = { n: 0, k: 0, kicker: alice.uid, at: serverTimestamp() };
    const begin = (turn: object) => update(ref(alice.db), { [`${base(roomId)}/state/phase`]: "play", [`${base(roomId)}/state/turn`]: turn });
    await expect(begin({ ...first, at: Date.now() - 60_000 })).rejects.toThrow(denied);
    await begin(first);
    await age(roomId);
    for (const p of [alice, cara, bob]) await p.client.connect(roomId, "desktop").markActive();
    const next = { n: 1, k: 0, kicker: cara.uid, at: serverTimestamp() };
    for (const p of [dev, stranger]) await expect(set(ref(p.db, `${base(roomId)}/state/turn`), next)).rejects.toThrow(denied);
    // Nor can the other team take the turn for itself.
    await expect(set(ref(bob.db, `${base(roomId)}/state/turn`), { ...next, kicker: bob.uid })).rejects.toThrow(denied);
    await set(ref(bob.db, `${base(roomId)}/state/turn`), next);
  });

  it("a Member on a team can end it; a spectator or a stranger cannot while the turn is fresh, but can once it is stale", async () => {
    const { roomId, dev, cara, teammate } = await started();
    const stranger = await signInAs("mallory");
    for (const p of [stranger, dev]) await expect(set(ref(p.db, `${base(roomId)}/state/phase`), "over")).rejects.toThrow(denied);
    await expect(update(ref(dev.db), { [`${base(roomId)}/state/phase`]: "over", [`${base(roomId)}/state/abandoned`]: true })).rejects.toThrow(denied);
    await expect(dev.client.endPool(roomId, true)).rejects.toThrow(denied);
    await (teammate ?? cara).client.endPool(roomId, true);
    expect(await stateOf(dev, roomId)).toMatchObject({ phase: "over", abandoned: true });

    // A stale one, which nobody plays on, any Member can end.
    const { roomId: r2, people } = await roomWith("alice", "bob", "dev");
    const [alice, bob, dev2] = people;
    await alice.client.choosePoolTeam(r2, "red");
    await bob.client.choosePoolTeam(r2, "blue");
    await update(ref(alice.db), { [`${base(r2)}/state/phase`]: "play", [`${base(r2)}/state/turn`]: { n: 0, k: 0, kicker: alice.uid, at: serverTimestamp() } });
    await age(r2);
    await dev2.client.endPool(r2, true);
    expect(await stateOf(alice, r2)).toMatchObject({ phase: "over", abandoned: true });
  });
});

describe("a finished match", () => {
  it("clears and starts again only when over, keeping the teams", async () => {
    const { roomId, people, alice } = await started();
    await alice.client.endPool(roomId, true);
    await people[3].client.openPoolLobby(roomId);
    const s = await stateOf(alice, roomId);
    expect(s.phase).toBe("lobby");
    expect(s.shots).toBeUndefined();
    expect(s.turn).toBeUndefined();
    expect(Object.keys(s.teams ?? {})).toHaveLength(3);
  });
});

describe("when the Room goes", () => {
  it("the match goes when the last Member leaves, and not before", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.choosePoolTeam(roomId, "red");
    await alice.client.leaveRoom(roomId);
    expect((await get(ref(bob.db, `${base(roomId)}/state/phase`))).val()).toBe("lobby");
    await expect(set(ref(bob.db, base(roomId)), null)).rejects.toThrow(denied);
    await bob.client.leaveRoom(roomId);
    const res = await fetch(`http://127.0.0.1:9000/${base(roomId)}.json?ns=demo-mitsein-default-rtdb`, { headers: { Authorization: "Bearer owner" } });
    expect(await res.json()).toBeNull();
  });
});

describe("one real round trip", () => {
  it("2v1 plays through to a winner on the emulators, the same on every screen", async () => {
    const { roomId, people } = await started();
    const players = people.slice(0, 3) as Player[];
    const end = await playOut(players, roomId, everyone, redPots);
    expect(end.phase).toBe("over");
    for (const p of people) expect(poolView(await stateOf(p, roomId), p.uid)).toMatchObject({ winner: "red", phase: "over" });
    await people[3].client.openPoolLobby(roomId);
    expect((await stateOf(people[0], roomId)).phase).toBe("lobby");
  }, 60_000);
});
