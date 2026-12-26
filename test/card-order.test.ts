// Who goes first of the cards over the Room (card-order.ts): the end of a Focus, the Inbox, a saved seat, the next
// round, the Break offers, and the tour after all of them.
import { describe, expect, it } from "vitest";
import { endCard, offerCards, tourCalm } from "../src/card-order";

const MIN = 60_000, NOW = 100 * MIN;
type Member = Parameters<typeof offerCards>[0]["members"][number];
const m = (uid: string, over: Partial<Member> = {}): Member => ({ uid, name: uid, isMe: uid === "bob", presence: "online", sittings: {}, timer: { phase: "break", leftMs: 5 * MIN }, ...over });
const bob = m("bob", { timer: { phase: "none", leftMs: 0 } });
const atPool = m("alice", { sittings: { pool: ["a1"] } });
const focusing = m("cara", { focusSince: NOW - MIN, timer: { phase: "focus", leftMs: 20 * MIN } });
const look = (members: Member[], over: Partial<Parameters<typeof offerCards>[0]> = {}) =>
  offerCards({ members, seat: () => "lobby", following: null, playing: false, inGame: false, walking: false, looking: true, endFirst: false, answers: {}, now: NOW, answeredRounds: [], noEnd: false, invitations: [{ host: "alice" }, { host: "dan" }], ...over });

describe("the end of a Focus", () => {
  const at = (over: Partial<Parameters<typeof endCard>[0]> = {}) => endCard({ pending: true, gameScreen: false, inboxOpen: false, focusing: false, ...over });
  it("holds its place unless a game screen is over the Room", () => {
    expect(at()).toEqual({ first: true, shown: true, inboxMayOpen: false, inboxDue: false });
    expect(at({ gameScreen: true })).toMatchObject({ first: false, inboxMayOpen: true, inboxDue: true });
    expect(at({ pending: false })).toMatchObject({ first: false, inboxMayOpen: true, inboxDue: true });
  });
  it("isn't drawn over an Inbox card being read, which stays", () => {
    expect(at({ inboxOpen: true })).toMatchObject({ first: true, shown: false, inboxMayOpen: true });
  });
  it("leaves a held Inbox card waiting through a Focus", () => {
    expect(at({ pending: false, focusing: true }).inboxDue).toBe(false);
  });
});

describe("the cards after it", () => {
  it("are a saved seat first, which takes the next round's place and the Break offers'", () => {
    const r = look([atPool, focusing, bob]);
    expect(r.seats.map((c) => c.game)).toEqual(["pool"]);
    expect(r.round).toBeUndefined();
    expect(r.breaks).toEqual([]);
  });

  it("are else the next round, with the Break offers beside it", () => {
    const r = look([focusing, bob]);
    expect(r.seats).toEqual([]);
    expect(r.round?.host).toBe("cara");
    expect(r.breaks.map((i) => i.host)).toEqual(["alice", "dan"]);
    expect(r.breaksShown).toBe(true);
  });

  it("don't offer the Break of someone whose seat I turned down", () => {
    const r = look([atPool, bob], { answers: { a1: "no" } });
    expect(r.breaks.map((i) => i.host)).toEqual(["dan"]);
  });

  it("all wait behind the end of a Focus", () => {
    const r = look([atPool, focusing, bob], { endFirst: true });
    expect([r.seats, r.round, r.breaksShown]).toEqual([[], undefined, false]);
  });

  it("let a new seat be heard behind the end card only if I'm elsewhere", () => {
    expect(look([atPool, bob], { endFirst: true }).fresh).toEqual([]);
    expect(look([atPool, bob], { endFirst: true, looking: false }).fresh).toHaveLength(1);
    expect(look([atPool, bob], { walking: true }).fresh).toEqual([]);
  });

  it("say only a friend's Focus over a game", () => {
    expect(look([focusing, bob], { inGame: true }).round).toMatchObject({ yes: "Join", no: "Play on" });
  });
});

describe("the tour", () => {
  const calm = (over: Partial<Parameters<typeof tourCalm>[0]> = {}) => tourCalm({ endFirst: false, popup: false, sheet: false, inGame: false, gameScreen: false, fishing: false, ...over });
  it("starts only with nothing else up", () => {
    expect(calm()).toBe(true);
    for (const k of ["endFirst", "popup", "sheet", "inGame", "gameScreen", "fishing"] as const) expect(calm({ [k]: true })).toBe(false);
  });
});
