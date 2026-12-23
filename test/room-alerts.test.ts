import { describe, expect, it } from "vitest";
import { ONLINE_GAP, roomAlerts, type AlertPrefs } from "../src/room-alerts";
import type { MemberView, RoomView } from "../src/view-model";

const all: AlertPrefs = { online: true, break: true, invite: true, letter: true };
const NOW = 10 * ONLINE_GAP;
const member = (uid: string, over: Partial<MemberView> = {}) =>
  ({ uid, name: uid.toUpperCase(), isMe: uid === "me", presence: "online", timer: { phase: "none", leftMs: 0, focusMin: 25, breakMin: 5 }, ...over }) as MemberView;
const view = (members: MemberView[], invitations: RoomView["invitations"] = []) => ({ members, invitations, letters: [] as RoomView["letters"] }) as RoomView;
const onBreak = (endsAt: number, joinedBreakOf?: string) => ({ timer: { phase: "break" as const, endsAt, leftMs: 1, focusMin: 25, breakMin: 5, joinedBreakOf } });

describe("roomAlerts", () => {
  it("says nothing on the first view", () => {
    expect(roomAlerts(null, view([member("me"), member("a")]), all, NOW)).toEqual([]);
  });

  it("alerts when someone comes Online after a long gap, not after a dropped connection", () => {
    const back = view([member("me"), member("a")]);
    expect(roomAlerts(view([member("me"), member("a", { presence: "offline", lastSeen: NOW - ONLINE_GAP })]), back, all, NOW)).toEqual(["A is Online"]);
    expect(roomAlerts(view([member("me"), member("a", { presence: "offline", lastSeen: NOW - 1000 })]), back, all, NOW)).toEqual([]);
  });

  it("alerts on a new Break, joined or not, and on a new Invitation only once", () => {
    const before = view([member("me"), member("a"), member("b")]);
    const after = view([member("me"), member("a", onBreak(5)), member("b", onBreak(5, "a"))], [{ host: "a", hostName: "A", endsAt: 5 }]);
    expect(roomAlerts(before, after, all, NOW)).toEqual(["A invites you to a Break", "B started a Break"]);
    expect(roomAlerts(after, after, all, NOW)).toEqual([]);
    expect(roomAlerts(before, after, { ...all, invite: false }, NOW)).toEqual(["A started a Break", "B started a Break"]);
  });

  it("stays quiet for kinds that are off, and about me", () => {
    const before = view([member("me"), member("a", { presence: "offline" })]);
    const after = view([member("me", onBreak(5)), member("a")]);
    expect(roomAlerts(before, after, { online: false, break: true, invite: false, letter: false }, NOW)).toEqual([]);
  });
});
