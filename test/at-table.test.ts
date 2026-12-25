import { afterEach, describe, expect, it, vi } from "vitest";
import { advance, roomWith, signInAs, type Person } from "./memory-people";
import { TUNING } from "../src/pool/physics";
import { nextStep, shotsOf, standingOf, type RawPool } from "../src/pool/play";
import { stateOf } from "../src/pool/sim";
import { matchStrip, type StripShow } from "../src/team-match-ui";
import { OFFLINE_GRACE_MS, SETTLE_MS, stripOf, tableWatch, type Seated, type Team } from "../src/team-match";

const MIN = 60_000;
const everyone = () => true;

/** Who is at the pool table, as `p`'s screen sees it, once it matches `pred`. */
const table = (p: Person, roomId: string, pred: (uids: string[]) => boolean) =>
  p.see(roomId, (v) => pred(v.members.filter((m) => m.tables.includes("pool")).map((m) => m.uid).sort())).then((v) => v.members.filter((m) => m.tables.includes("pool")).map((m) => m.uid));

/** A started match, everyone on a team sitting at the table. */
async function match(teams: Record<string, Team>, watchers: string[] = []) {
  const { roomId, joinKey, people } = await roomWith(...Object.keys(teams), ...watchers);
  const by = Object.fromEntries(people.map((p) => [p.name, p])) as Record<string, Person>;
  const stand: Record<string, () => Promise<void>> = {};
  for (const p of people) {
    p.client.connect(roomId, "desktop");
    if (!teams[p.name]) continue;
    await p.client.choosePoolTeam(roomId, teams[p.name]);
    stand[p.name] = p.client.sitAtTable(roomId, "pool");
  }
  await by[Object.keys(teams)[0]].client.startPool(roomId, everyone);
  const seated = Object.keys(teams).map((n) => by[n].uid);
  await table(people[0], roomId, (u) => u.length === seated.length);
  return { roomId, joinKey, by, stand };
}

/** Looks twice, `SETTLE_MS` apart: a seat given up is gone by the second look. */
const settled = async (see: () => Promise<(uid: string) => boolean>) => (await see(), advance(SETTLE_MS + 1), see());

/** A screen that watches the table, as the launcher does: who can take a turn now. */
function screen(p: Person, roomId: string) {
  const watch = tableWatch("pool");
  return async () => {
    const v = await p.see(roomId, () => true);
    const here = watch(v.members, p.client.now());
    return (uid: string) => here.has(uid);
  };
}

describe("who counts as at the table", () => {
  const m = (uid: string, o: Partial<Seated> = {}): Seated => ({ uid, tables: ["pool"], presence: "online", timer: { phase: "none" }, ...o });

  it("is whoever sits there, and nobody on a Focus or at the other game", () => {
    const watch = tableWatch("pool");
    expect([...watch([m("a"), m("b", { tables: ["flick"] }), m("c", { timer: { phase: "focus" } }), m("d", { presence: "away" })], 0)]).toEqual(["a", "d"]);
  });

  it("drops someone who walks off, once the drop of a connection could have shown", () => {
    const watch = tableWatch("pool");
    watch([m("a")], 0);
    expect([...watch([m("a", { tables: [] })], 1000)]).toEqual(["a"]);
    expect([...watch([m("a", { tables: [] })], 1001 + SETTLE_MS)]).toEqual([]);
  });

  it("keeps a dropped connection's seat for the offline grace, and no longer", () => {
    const watch = tableWatch("pool");
    watch([m("a")], 0);
    const gone = m("a", { tables: [], presence: "offline", lastSeen: 1000 });
    expect([...watch([gone], 1000)]).toEqual(["a"]);
    expect([...watch([gone], 1000 + OFFLINE_GRACE_MS)]).toEqual(["a"]);
    expect([...watch([gone], 1001 + OFFLINE_GRACE_MS)]).toEqual([]);
  });

  it("keeps the seat when the server clears it before the connection", () => {
    const watch = tableWatch("pool");
    watch([m("a")], 0);
    expect([...watch([m("a", { tables: [] })], 1000)]).toEqual(["a"]);
    // The connection is gone a moment later, and lastSeen not stamped yet.
    expect([...watch([m("a", { tables: [], presence: "offline", lastSeen: 0 })], 1100)]).toEqual(["a"]);
    expect([...watch([m("a", { tables: [], presence: "offline", lastSeen: 1100 })], 1000 + OFFLINE_GRACE_MS)]).toEqual(["a"]);
  });

  it("gives no grace to someone it never saw sitting", () => {
    expect([...tableWatch("pool")([m("a", { tables: [], presence: "offline", lastSeen: 1000 })], 1500)]).toEqual([]);
  });
});

describe("the strip", () => {
  const onBreak = (leftMs: number) => ({ phase: "break" as const, leftMs, endsAt: 500_000 });
  const none = { phase: "none" as const, leftMs: 0 };
  const base = { running: true, playing: true, paused: false, timer: onBreak(5 * MIN) };

  it("warns in the Break's last minute, until Play on", () => {
    expect(stripOf(base)).toBeNull();
    expect(stripOf({ ...base, timer: onBreak(MIN) })).toBe("warn");
    expect(stripOf({ ...base, timer: onBreak(MIN), playOn: 500_000 })).toBeNull();
    // A Break that was lengthened warns again.
    expect(stripOf({ ...base, timer: onBreak(MIN), playOn: 200_000 })).toBe("warn");
  });

  it("says the Break is over, and that the match waits when a team has left", () => {
    expect(stripOf({ ...base, timer: none })).toBe("over");
    expect(stripOf({ ...base, paused: true })).toBe("left");
    expect(stripOf({ ...base, timer: none, paused: true })).toBe("left");
  });

  it("changes nothing for someone who isn't in a match", () => {
    expect(stripOf({ ...base, running: false, timer: none })).toBeNull();
    expect(stripOf({ ...base, playing: false, timer: onBreak(MIN) })).toBeNull();
    expect(stripOf({ ...base, playing: false, timer: none })).toBeNull();
  });
});

describe("the record of who is at the table", () => {
  it("is seen by the others, survives a second tab closing, and goes when the last one stands", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const second = await signInAs("alice");
    const one = alice.client.sitAtTable(roomId, "pool");
    const two = second.client.sitAtTable(roomId, "pool");
    await table(bob, roomId, (u) => u.length === 1);
    await one();
    expect(await table(bob, roomId, () => true)).toEqual([alice.uid]);
    await two();
    expect(await table(bob, roomId, (u) => u.length === 0)).toEqual([]);
  });

  it("clears when the connection drops, and is written again when it is back", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    alice.client.sitAtTable(roomId, "pool");
    await table(bob, roomId, (u) => u.length === 1);
    alice.store.goOffline();
    await table(bob, roomId, (u) => u.length === 0);
    alice.store.goOnline();
    await table(bob, roomId, (u) => u.length === 1);
  });

  it("goes with a Member who leaves the Room", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    alice.client.sitAtTable(roomId, "pool");
    await table(bob, roomId, (u) => u.length === 1);
    await alice.client.leaveRoom(roomId);
    expect(await bob.store.get(`rooms/${roomId}/atTable`)).toBeNull();
  });

  it("isn't needed of a Room without one", async () => {
    const { roomId, people } = await roomWith("alice");
    expect((await people[0].see(roomId, () => true)).members[0].tables).toEqual([]);
  });
});

describe("Add 5 minutes", () => {
  const timerOf = (p: Person, roomId: string) => p.store.get(`rooms/${roomId}/timers/${p.uid}`);

  it("lengthens my Break and nobody else's, though I joined theirs", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startBreak(roomId);
    await bob.client.joinBreak(roomId, alice.uid);
    await bob.client.setBreakActivity(roomId, "pool");
    const hers = await timerOf(alice, roomId);
    const mine = await timerOf(bob, roomId);
    await bob.client.addBreakTime(roomId, "pool");
    expect(await timerOf(alice, roomId)).toEqual(hers);
    expect(await timerOf(bob, roomId)).toEqual({ ...mine, endsAt: mine.endsAt + 5 * MIN });
  });

  it("starts 5 minutes at the game once the Break has run out, and keeps my lengths", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    await alice.client.startBreak(roomId, "pool");
    advance(6 * MIN);
    await alice.client.addBreakTime(roomId, "pool");
    const t = await timerOf(alice, roomId);
    expect(t).toMatchObject({ phase: "break", activity: "pool", breakMin: 5, focusMin: 25 });
    expect(t.endsAt - alice.client.now()).toBeGreaterThan(5 * MIN - 100);
    expect(t.endsAt - alice.client.now()).toBeLessThanOrEqual(5 * MIN);
  });

  it("works on a joined Break whose host has left the Room, without naming them", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startBreak(roomId, "pool");
    await bob.client.joinBreak(roomId, alice.uid, "pool");
    await alice.client.leaveRoom(roomId);
    const mine = await timerOf(bob, roomId);
    await bob.client.addBreakTime(roomId, "pool");
    const after = await timerOf(bob, roomId);
    expect(after.endsAt).toBe(mine.endsAt + 5 * MIN);
    expect(after.joinedBreakOf).toBeUndefined();
  });

  it("works on a Break that a Focus rolled into", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    await alice.client.startFocus(roomId);
    advance(26 * MIN);
    const end = (await alice.see(roomId, (v) => v.members[0].timer.phase === "break")).members[0].timer.endsAt!;
    await alice.client.addBreakTime(roomId, "tower");
    expect(await timerOf(alice, roomId)).toMatchObject({ phase: "break", activity: "tower", endsAt: end + 5 * MIN });
  });
});

describe("the Character of someone whose Break ran out at the table", () => {
  it("stays at the Arcade until they leave it", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    for (const p of people) p.client.connect(roomId, "desktop");
    await alice.client.startBreak(roomId, "pool");
    const stand = alice.client.sitAtTable(roomId, "pool");
    const hers = (v: { members: { uid: string }[] }) => v.members.find((m) => m.uid === alice.uid)!;
    const playing = hers(await bob.see(roomId, (v) => v.members.some((m) => m.tables.length > 0))) as Seated & { where: unknown; heldAtTable: boolean };
    advance(6 * MIN);
    const held = hers(await bob.see(roomId, () => true)) as typeof playing;
    expect(held).toMatchObject({ heldAtTable: true, timer: { phase: "none" }, where: playing.where });
    await stand();
    expect(hers(await bob.see(roomId, (v) => !v.members.some((m) => m.tables.length)))).toMatchObject({ heldAtTable: false, activity: "couch" });
  });
});

describe("leaving a match and coming back", () => {
  it("pauses it, with no step for anyone, and goes on from the same state", async () => {
    const { roomId, by, stand } = await match({ alice: "red", bob: "blue" });
    const see = screen(by.alice, roomId);
    await see();
    await stand.bob();
    await table(by.alice, roomId, (u) => u.length === 1);
    const before = await stateOf(by.alice, roomId);
    const late = before.turn!.at + 10 * MIN;
    expect(nextStep(before, by.alice.uid, await settled(see), late)).toBeNull();
    by.bob.client.sitAtTable(roomId, "pool");
    await table(by.alice, roomId, (u) => u.length === 2);
    expect(await stateOf(by.bob, roomId)).toEqual(before);
    await by.alice.client.poolShoot(roomId, before, { ang: 0, pw: 50 }, await see());
    expect(shotsOf(await stateOf(by.bob, roomId))).toHaveLength(1);
  });

  it("doesn't call the match off for a minute Offline", async () => {
    const { roomId, by } = await match({ alice: "red", bob: "blue" });
    const see = screen(by.alice, roomId);
    await see();
    by.bob.store.goOffline();
    await by.alice.see(roomId, (v) => v.members.some((m) => m.uid === by.bob.uid && m.presence === "offline" && !m.tables.length));
    expect((await see())(by.bob.uid)).toBe(true);
    advance(MIN);
    const here = await see();
    expect(here(by.bob.uid)).toBe(false);
    const s = await stateOf(by.alice, roomId);
    expect(nextStep(s, by.alice.uid, here, by.alice.client.now())).toBeNull();
    await by.alice.client.skipPoolTurn(roomId, s, here, by.alice.client.now());
    expect(await stateOf(by.alice, roomId)).toEqual(s);
  });

  it("doesn't time out the shooter for the wait, once the other team is back", async () => {
    const { roomId, by } = await match({ alice: "red", bob: "blue", cara: "red" });
    const s = await stateOf(by.alice, roomId);
    const late = s.turn!.at + 10 * MIN;
    expect(nextStep(s, by.cara.uid, everyone, late, late)).toBeNull();
    expect(nextStep(s, by.cara.uid, everyone, late + TUNING.turnMs + 1, late)).toBe("skip");
  });

  it("takes a shot that lands as the other team leaves, and waits for them", async () => {
    const { roomId, by, stand } = await match({ alice: "red", bob: "blue" });
    const s = await stateOf(by.alice, roomId);
    await stand.bob();
    await table(by.alice, roomId, (u) => u.length === 1);
    await by.alice.client.poolShoot(roomId, s, { ang: 0, pw: 1 }, (u) => u === by.alice.uid);
    const after = await stateOf(by.alice, roomId);
    expect(after).toMatchObject({ phase: "play", turn: { k: 1, kicker: by.bob.uid } });
    expect(after.abandoned).toBeUndefined();
  });
});

describe("three and four at the table", () => {
  it("passes the turn to a teammate who is there, and pauses only when a whole team is gone", async () => {
    const { roomId, by, stand } = await match({ alice: "red", bob: "blue", cara: "red", dev: "blue" });
    const see = screen(by.bob, roomId);
    await see();
    await stand.alice();
    await table(by.bob, roomId, (u) => u.length === 3);
    let s = await stateOf(by.bob, roomId);
    expect(s.turn!.kicker).toBe(by.alice.uid);
    let here = await settled(see);
    expect(nextStep(s, by.bob.uid, here, by.bob.client.now())).toBe("skip");
    await by.bob.client.skipPoolTurn(roomId, s, here, by.bob.client.now());
    s = await stateOf(by.bob, roomId);
    expect(s.turn!.kicker).toBe(by.cara.uid);
    await stand.cara();
    await table(by.bob, roomId, (u) => u.length === 2);
    here = await settled(see);
    expect(nextStep(s, by.bob.uid, here, by.bob.client.now() + 10 * MIN)).toBeNull();
    expect((await stateOf(by.bob, roomId)).phase).toBe("play");
  });
});

describe("ending it", () => {
  const ended = (s: RawPool) => expect(s).toMatchObject({ phase: "over", abandoned: true });

  it("lets only one of two players who end at once count", async () => {
    const { roomId, by } = await match({ alice: "red", bob: "blue" });
    const both = await Promise.allSettled([by.alice.client.endPool(roomId, true), by.bob.client.endPool(roomId, true)]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    ended(await stateOf(by.alice, roomId));
  });

  it("refuses the shot of a player whose opponent ended the match meanwhile", async () => {
    const { roomId, by } = await match({ alice: "red", bob: "blue" });
    const s = await stateOf(by.alice, roomId);
    await by.bob.client.endPool(roomId, true);
    await expect(by.alice.client.poolShoot(roomId, s, { ang: 0, pw: 50 }, everyone)).rejects.toThrow();
    const after = await stateOf(by.alice, roomId);
    ended(after);
    expect(standingOf(after).outcomes).toHaveLength(0);
  });

  it("doesn't block a new match when everyone has left", async () => {
    const { roomId, by, stand } = await match({ alice: "red", bob: "blue" }, ["cara"]);
    await stand.alice();
    await stand.bob();
    await table(by.cara, roomId, (u) => u.length === 0);
    advance(MIN);
    await by.cara.client.endPool(roomId, true);
    await by.cara.client.openPoolLobby(roomId);
    expect((await stateOf(by.cara, roomId)).phase).toBe("lobby");
  });
});

/** There is no DOM here, so a stand-in covers what the strip touches. */
class El {
  [key: string]: any;
  children: (El | string)[] = [];
  private text = "";
  private on: Record<string, (e: unknown) => void> = {};
  constructor(public tag: string) {}
  addEventListener(type: string, fn: (e: unknown) => void) { this.on[type] = fn; }
  click() { this.on.click({ currentTarget: this }); }
  setAttribute(name: string, v: string) { this[name] = v; }
  append(...kids: (El | string)[]) { this.children.push(...kids); }
  replaceChildren(...kids: (El | string)[]) { this.children = kids; }
  get textContent(): string { return this.text + this.children.map((c) => (typeof c === "string" ? c : c.textContent)).join(""); }
  set textContent(t: string) { this.text = t; this.children = []; }
}

describe("\"Add 5 minutes\" that fails", () => {
  afterEach(() => void (vi.unstubAllGlobals(), vi.restoreAllMocks()));

  it("tells the player, until the time is added", async () => {
    vi.stubGlobal("document", { createElement: (tag: string) => new El(tag) });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const strip = matchStrip({ over: "Your Break is over.", addTime: () => Promise.reject(new Error("refused")) });
    const el = strip.el as unknown as El;
    const [say, row] = el.children as El[];
    const show: StripShow = { timer: { phase: "none", leftMs: 0, focusMin: 25, breakMin: 5 }, running: true, playing: true, gone: [], canEnd: false };
    strip.update(show);
    const press = async () => ((row.children[0] as El).click(), await new Promise((r) => setTimeout(r)));
    await press();
    expect(say.textContent).toBe("Your 5 minutes weren't added. Try again in a moment.");
    // It stays through the next look, and goes once the timer moves.
    strip.update(show);
    expect(say.textContent).toBe("Your 5 minutes weren't added. Try again in a moment.");
    strip.update({ ...show, timer: { ...show.timer, phase: "break", leftMs: 30_000, endsAt: 500_000 } });
    expect(say.textContent).toBe("Your Break ends in 1 minute.");
  });
});
