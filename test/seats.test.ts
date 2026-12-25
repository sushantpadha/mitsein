// The saved seat (#117): who gets a card, when it goes, and who Desk Hop waits for.
import { describe, expect, it } from "vitest";
import { advance, roomWith } from "./memory-people";
import { decline, HOP_WAIT_MS, hopWait, savedFor, seatCards, sitAnswer, waitingAt, type Answers, type Seatable } from "../src/seats";
import { savedTeam, type TableGame } from "../src/team-match";

type Over = Partial<Seatable> & { at?: Partial<Record<TableGame, string[]>>; phase?: "none" | "focus" | "break" };
const m = (uid: string, { at = {}, phase = "break", ...o }: Over = {}): Seatable => ({
  uid,
  name: uid[0].toUpperCase() + uid.slice(1),
  isMe: uid === "bob",
  presence: "online",
  timer: { phase, leftMs: phase === "none" ? 0 : 60_000 },
  sittings: at,
  ...o,
});
const look = (members: Seatable[], answers: Answers = {}, o: Partial<Parameters<typeof seatCards>[0]> = {}) =>
  seatCards({ members, seat: () => "lobby", following: null, playing: false, answers, ...o });
const texts = (r: ReturnType<typeof look>) => r.cards.map((c) => c.text);
const bob = (o: Over = {}) => m("bob", { phase: "none", ...o });
const alice = (o: Over = {}) => m("alice", { at: { pool: ["a1"] }, ...o });

describe("the card", () => {
  it("names the game a partner opened, once per sitting", () => {
    const first = look([alice(), bob()]);
    expect(texts(first)).toEqual(["Alice saved you a seat at the Pool table."]);
    expect(first.fresh).toEqual(first.cards);
    const again = look([alice(), bob()], first.answers);
    expect(texts(again)).toEqual(texts(first));
    expect(again.fresh).toEqual([]);
    expect(texts(look([alice({ at: { flick: ["a2"] } }), bob()]))).toEqual(["Alice saved you a seat at the Football table."]);
    expect(texts(look([alice({ at: { hop: ["a3"] } }), bob()]))).toEqual(["Alice saved you a spot in Desk Hop."]);
  });

  it("is one per table, with everyone there on it", () => {
    const cara = m("cara", { at: { pool: ["c1"] } });
    expect(texts(look([alice(), cara, bob()]))).toEqual(["Alice and Cara are at the Pool table."]);
  });

  it("comes one at a time: the next once the first is answered", () => {
    const cara = m("cara", { at: { flick: ["c1"] } });
    const first = look([alice(), cara, bob()]);
    expect(texts(first)).toEqual(["Alice saved you a seat at the Pool table."]);
    // The hidden one is neither heard nor read out, and its Break isn't offered beside the card.
    expect(first.fresh).toEqual(first.cards);
    expect(first.answers.c1).toBeUndefined();
    const next = look([alice(), cara, bob()], decline(first.answers, first.cards[0]).answers);
    expect(texts(next)).toEqual(["Cara saved you a seat at the Football table."]);
    expect(next.fresh).toEqual(next.cards);
    // One already up isn't pushed off by a table that fills later.
    const later = look([cara, bob()]);
    expect(texts(look([alice(), cara, bob()], later.answers))).toEqual(texts(later));
  });

  it("waits for my walk to end, unless it is already up", () => {
    const walking = look([alice(), bob()], {}, { walking: true });
    expect(walking.cards).toEqual([]);
    expect(walking.fresh).toEqual([]);
    const up = look([alice(), bob()], walking.answers);
    expect(up.fresh).toHaveLength(1);
    expect(look([alice(), bob()], up.answers, { walking: true }).cards).toHaveLength(1);
  });

  it("says Not now only to those who haven't had it for this sitting", () => {
    const first = look([alice(), bob()]);
    const said = decline(first.answers, first.cards[0]).answers;
    const joined = look([alice(), m("cara", { at: { pool: ["c1"] } }), bob()], said);
    expect(texts(joined)).toEqual(["Alice and Cara are at the Pool table."]);
    expect(decline(joined.answers, joined.cards[0]).tell).toEqual(["cara"]);
  });

  it("waits out my Focus, and comes when it ends if they're still there", () => {
    const focused = look([alice(), bob({ phase: "focus" })]);
    expect(focused.cards).toEqual([]);
    expect(focused.fresh).toEqual([]);
    expect(look([alice(), bob()], focused.answers).fresh).toHaveLength(1);
  });

  it("is only for someone who is really there with a seat to give", () => {
    for (const them of [alice({ presence: "offline" }), alice({ phase: "focus" }), alice({ phase: "none" }), alice({ at: {} })]) expect(look([them, bob()]).cards).toEqual([]);
  });

  it("goes by the match: none once it runs without me, one while it waits for me", () => {
    expect(look([alice(), bob()], {}, { seat: () => null }).cards).toEqual([]);
    expect(look([alice({ phase: "none" }), bob()], {}, { seat: () => "mine" }).cards).toHaveLength(1);
  });

  it("goes when I sit down, and doesn't come back as I leave", () => {
    const seen = look([alice(), bob()]).answers;
    const sat = look([alice(), bob({ phase: "break", at: { pool: ["b1"] } })], seen);
    expect(sat.cards).toEqual([]);
    expect(look([alice(), bob({ phase: "break" })], sat.answers).cards).toEqual([]);
    // A Focus took me from the table, not me: it may ask again after.
    const focus = look([alice(), bob({ phase: "focus" })], sat.answers);
    expect(look([alice(), bob()], focus.answers).cards).toHaveLength(1);
  });

  it("stays away after Not now, for that sitting only", () => {
    const first = look([alice(), bob()]);
    const { answers, tell } = decline(first.answers, first.cards[0]);
    expect(tell).toEqual(["alice"]);
    // A second tap says nothing more.
    expect(decline(answers, first.cards[0]).tell).toEqual([]);
    const after = look([alice(), bob()], answers);
    expect(after.cards).toEqual([]);
    // Nor is "Join Alice's Break" offered in its place.
    expect(after.held).toEqual(new Set(["alice"]));
    // A reload keeps the answer, and so does a Focus.
    const reloaded = JSON.parse(JSON.stringify(look([alice(), bob({ phase: "focus" })], answers).answers)) as Answers;
    expect(look([alice(), bob()], reloaded).cards).toEqual([]);
    // Her second tab is the same sitting, and stays so when the first one closes.
    const both = look([alice({ at: { pool: ["a1", "a2"] } }), bob()], answers);
    expect(both.cards).toEqual([]);
    expect(look([alice({ at: { pool: ["a2"] } }), bob()], both.answers).cards).toEqual([]);
    // She opens the game again later.
    expect(look([alice({ at: { pool: ["a9"] } }), bob()], answers).fresh).toHaveLength(1);
  });

  it("stays away after Sit down, before my seat has landed", () => {
    const first = look([alice(), bob()]);
    expect(look([alice(), bob()], sitAnswer(first.answers, first.cards[0])).cards).toEqual([]);
  });

  it("isn't shown for someone I follow, who walks me there, even as we follow each other", () => {
    expect(look([alice(), bob()], {}, { following: "alice" }).cards).toEqual([]);
    expect(look([alice(), bob()], {}, { following: "alice" }).answers).toEqual({});
  });

  it("doesn't ask again after I stop following someone whose table I sat at", () => {
    const sat = look([alice(), bob({ phase: "break", at: { pool: ["b1"] } })], {}, { following: "alice" });
    expect(look([alice(), bob({ phase: "break" })], sat.answers).cards).toEqual([]);
  });

  it("shows neither of two who Follow each other a card, or asks either again", () => {
    const a = m("alice", { at: { pool: ["a1"] }, isMe: false }), b = m("bob", { isMe: true });
    expect(look([a, b], {}, { following: "alice" }).cards).toEqual([]);
    expect(look([{ ...a, isMe: true, sittings: {} }, { ...b, isMe: false, sittings: { pool: ["b1"] } }], {}, { following: "bob" }).cards).toEqual([]);
  });

  it("isn't shown over a match or a run I'm playing", () => {
    const busy = look([alice(), bob({ phase: "break", at: { flick: ["b1"] } })], {}, { playing: true });
    expect(busy.cards).toEqual([]);
    expect(busy.fresh).toEqual([]);
  });

  it("reaches both of us when we each open a different game at the same moment", () => {
    const a = m("alice", { at: { pool: ["a1"] }, isMe: false }), b = m("bob", { at: { flick: ["b1"] }, isMe: true });
    expect(texts(look([a, b]))).toEqual(["Alice saved you a seat at the Pool table."]);
    expect(texts(look([{ ...a, isMe: true }, { ...b, isMe: false }]))).toEqual(["Bob saved you a seat at the Football table."]);
  });

  it("isn't shown to either of us when we both open the same game at once", () => {
    expect(look([alice(), bob({ phase: "break", at: { pool: ["b1"] } })]).cards).toEqual([]);
  });
});

describe("the Arcade list", () => {
  it("says who is waiting at a game, team or no team", () => {
    const members = [alice(), bob()];
    expect(waitingAt(members, "pool", "lobby").map((x) => x.name)).toEqual(["Alice"]);
    expect(waitingAt(members, "flick", "lobby")).toEqual([]);
    expect(waitingAt(members, "pool", null)).toEqual([]);
  });
});

describe("the saved seat in the lobby", () => {
  it("is on the empty team, Blue while both are", () => {
    expect(savedTeam({})).toBe("blue");
    expect(savedTeam({ alice: "red" })).toBe("blue");
    expect(savedTeam({ alice: "blue" })).toBe("red");
    expect(savedTeam({ alice: "red", cara: "red", dev: "blue" })).toBe("blue");
  });

  it("is for those who could still sit down, with how long a Focus has left", () => {
    const members = [m("alice", { at: { pool: ["a1"] }, isMe: true }), m("bob", { isMe: false, phase: "focus", timer: { phase: "focus", leftMs: 11 * 60_000 + 1 } }), m("cara", { isMe: false, presence: "offline" })];
    expect(savedFor(members, "pool", { alice: "red" })).toEqual({ names: ["Bob"], notes: ["Bob is in a Focus for 12 more minutes. They’ll see this when it ends."] });
    expect(savedFor(members, "pool", { bob: "blue" }).names).toEqual([]);
    expect(savedFor([m("alice", { isMe: true }), m("bob", { isMe: false, phase: "focus", timer: { phase: "focus", leftMs: 40_000 } })], "pool", {}).notes).toEqual(["Bob is in a Focus for 1 more minute. They’ll see this when it ends."]);
    expect(savedFor([m("alice", { isMe: true }), m("bob", { isMe: false, at: { pool: ["b1"] } })], "pool", {}).names).toEqual([]);
  });
});

describe("Desk Hop's wait for a partner", () => {
  const me = (o: Over = {}) => m("alice", { isMe: true, at: { hop: ["a1"] }, ...o });
  const them = (o: Over = {}) => m("bob", { isMe: false, ...o });
  const wait = (members: Seatable[], waited = 0) => hopWait(members, waited);

  it("waits for nobody when alone, or when they're Offline or in a Focus", () => {
    expect(wait([me()])).toBe("start");
    expect(wait([me(), them({ presence: "offline" })])).toBe("start");
    expect(wait([me(), them({ phase: "focus" })])).toBe("start");
  });

  it("waits up to 20 seconds for a partner who could come", () => {
    expect(wait([me(), them()])).toBe("wait");
    expect(wait([me(), them({ phase: "none" })], HOP_WAIT_MS - 1)).toBe("wait");
    expect(wait([me(), them()], HOP_WAIT_MS)).toBe("start");
  });

  it("is started by one screen once we're both there: whoever sat first", () => {
    const second = them({ at: { hop: ["a2"] } });
    expect(wait([me(), second])).toBe("start");
    expect(wait([{ ...me(), isMe: false }, { ...second, isMe: true }])).toBe("wait");
    // Theirs never started it: don't wait for ever.
    expect(wait([{ ...me(), isMe: false }, { ...second, isMe: true }], HOP_WAIT_MS)).toBe("start");
    // Mine isn't written yet.
    expect(wait([me({ at: {} }), second])).toBe("wait");
  });
});

describe("in a Room", () => {
  const room = async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [a, b] = people;
    a.client.connect(roomId, "desktop");
    b.client.connect(roomId, "desktop");
    return { roomId, a, b };
  };

  it("has a new sitting each time a game is opened", async () => {
    const { roomId, a, b } = await room();
    await a.client.startBreak(roomId, "pool");
    const stand = a.client.sitAtTable(roomId, "pool");
    const sittings = async () => (await b.see(roomId, (v) => !!v.members.find((x) => x.uid === a.uid)!.sittings.pool)).members.find((x) => x.uid === a.uid)!.sittings.pool!;
    const [one] = await sittings();
    await stand();
    await b.see(roomId, (v) => !v.members.find((x) => x.uid === a.uid)!.sittings.pool);
    a.client.sitAtTable(roomId, "pool");
    expect((await sittings())[0]).not.toBe(one);
  });

  it("brings me in from the Garden to my own Break's end, not theirs", async () => {
    const { roomId, b } = await room();
    await b.client.startBreak(roomId);
    await b.client.walkTo(roomId, { scene: "garden", x: 72, y: 118 });
    const out = await b.see(roomId, (v) => v.members.find((x) => x.isMe)!.where.scene === "garden");
    const ends = out.members.find((x) => x.isMe)!.timer.endsAt;
    advance(60_000);
    await b.client.setBreakActivity(roomId, "pool");
    const back = await b.see(roomId, (v) => v.members.find((x) => x.isMe)!.where.scene === "room");
    expect(back.members.find((x) => x.isMe)!.timer.endsAt).toBe(ends);
  });

  it("offers nobody's Break during my Focus", async () => {
    const { roomId, a, b } = await room();
    await a.client.startBreak(roomId);
    await b.see(roomId, (v) => v.invitations.length === 1);
    await b.client.startFocus(roomId);
    await b.see(roomId, (v) => v.members.find((x) => x.isMe)!.timer.phase === "focus" && v.invitations.length === 0);
  });
});
