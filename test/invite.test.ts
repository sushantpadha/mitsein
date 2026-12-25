import { describe, expect, it } from "vitest";
import { canTell, cleanName, inviteHeadline, inviteLink, invitePlaces, readHash, roomLink, tellMessage, tellText } from "../src/invite";
import { roomWith, signInAs } from "./memory-people";

const BASE = "https://example.org/mitsein/";
const KEY = "k7Qp9dXmR2sv";
const hashOf = (link: string) => link.slice(link.indexOf("#"));
/** The route as builds before this one read it. */
const oldRoute = (hash: string) => hash.match(/^#\/(j|r)\/([^/?]+)/)?.slice(1);

describe("the name in an invite link", () => {
  it.each(["Alice", "Zoë", "अनन्या", "محمد", "さくら", "O'Brien", "Jo 🐙", "👩‍👩‍👧", "🏴󠁧󠁢󠁳󠁣󠁴󠁿", "می‌شود", "a".repeat(20), "🐙".repeat(20)])("shows %s", (name) => {
    expect(cleanName(name)).toBe(name);
  });

  it.each([
    ["nothing", ""],
    ["spaces", "   "],
    ["over 20 letters", "a".repeat(21)],
    ["a new line", "Al\nice"],
    ["a control character", "Al\u0000ice"],
    ["a direction override", "Al\u202Eice"],
    ["a direction isolate", "\u2067Alice"],
    ["a direction mark", "Alice\u200F"],
    ["only invisible characters", "\u200B\u3164"],
    ["only a joiner", "\u200D"],
    ["a lone surrogate", "Al\uD800"],
    ["a pile of accents", "a" + "\u0301".repeat(200)],
  ])("refuses %s", (_, name) => {
    expect(cleanName(name)).toBeNull();
  });
});

describe("invite links", () => {
  it("carry the sender's first name, and old builds still find the key", () => {
    const link = inviteLink(BASE, KEY, "Alice Moreau");
    expect(link).toBe(`${BASE}#/j/${KEY}?from=Alice`);
    expect(readHash(hashOf(link))).toEqual({ kind: "j", id: KEY, from: "Alice" });
    expect(oldRoute(hashOf(link))).toEqual(["j", KEY]);
  });

  it.each([null, undefined, "", "  ", "Bartholomewmaximilian Smith"])("has no name for %j", (name) => {
    expect(inviteLink(BASE, KEY, name)).toBe(`${BASE}#/j/${KEY}`);
    expect(readHash(`#/j/${KEY}`)).toEqual({ kind: "j", id: KEY, from: null });
  });

  it("round-trips any script", () => {
    for (const name of ["अनन्या", "محمد", "🐙", "A&B=C?#%"]) expect(readHash(hashOf(inviteLink(BASE, KEY, name))).from).toBe(name);
  });

  it.each([
    [`#/j/${KEY}?from=Alice&fbclid=abc`, "Alice"],
    [`#/j/${KEY}?from=Alice?utm_source=chat`, "Alice"],
    [`#/j/${KEY}?fbclid=abc&from=Alice`, "Alice"],
    [`#/j/${KEY}?fbclid=abc`, null],
    [`#/j/${KEY}%3Ffrom%3DAlice`, "Alice"],
    [`#/j/${KEY}%3Ffrom%3DZo%25C3%25AB%26x%3D1`, "Zoë"],
    [`#/j/${KEY}.`, null],
    [`#/j/${KEY}?from=%E2%80`, null],
    [`#/j/${KEY}?from=Al%E2%80%AEice`, null],
    [`#/j/${KEY}?from=`, null],
  ])("keeps the key in %s", (hash, from) => {
    expect(readHash(hash)).toEqual({ kind: "j", id: KEY, from });
  });

  it("reads Room links and other addresses", () => {
    expect(readHash("#/r/-OabC_12")).toEqual({ kind: "r", id: "-OabC_12", from: null });
    expect(readHash("#/home")).toEqual({ kind: null, id: "", from: null });
    expect(readHash("")).toEqual({ kind: null, id: "", from: null });
  });

  it("names who saved the Desk", () => {
    expect(inviteHeadline("Alice")).toEqual(["Alice", " saved you a Desk"]);
    expect(inviteHeadline(null)).toEqual(["A friend", " saved you a Desk"]);
  });
});

describe("where the invite shows", () => {
  it("is in the strip while alone, moves once someone joins, and goes at four", async () => {
    const { roomId, joinKey, people } = await roomWith("alice");
    const [alice] = people;
    const places = async (n: number) => invitePlaces(await alice.see(roomId, (v) => v.members.length === n));
    expect(await places(1)).toEqual({ strip: true, cards: true, settings: 3, plus: false });

    const bob = await signInAs("bob");
    await bob.client.joinRoom(joinKey);
    // Bob hasn't connected, so they are Offline: still joined.
    expect((await alice.see(roomId, (v) => v.members.length === 2)).members[1].presence).toBe("offline");
    expect(await places(2)).toEqual({ strip: false, cards: false, settings: 2, plus: true });

    await bob.client.leaveRoom(roomId);
    expect(await places(1)).toEqual({ strip: true, cards: true, settings: 3, plus: false });

    for (const name of ["bob", "carol", "dev"]) await (await signInAs(name)).client.joinRoom(joinKey);
    expect(await places(4)).toEqual({ strip: false, cards: false, settings: 0, plus: false });
  });

  it("shows nowhere before the Room has arrived", () => {
    expect(invitePlaces({ members: [] })).toEqual({ strip: false, cards: false, settings: 0, plus: false });
  });
});

describe("telling an offline friend", () => {
  it("builds a Room link and message without an invite key", () => {
    const link = roomLink(BASE, "room-123");
    expect(link).toBe(`${BASE}#/r/room-123`);
    expect(readHash(hashOf(link))).toEqual({ kind: "r", id: "room-123", from: null });
    expect(tellText("Our Room")).toBe("I'm in Our Room on Mitsein. Come join me when you're free.");
    expect(tellText("   ")).toBe("I'm in our Room on Mitsein. Come join me when you're free.");
    expect(tellMessage("Our Room", link)).toBe(`I'm in Our Room on Mitsein. Come join me when you're free. ${link}`);
  });

  it("shows only when the friend you are sending to is offline", () => {
    expect(canTell(undefined)).toBe(false);
    expect(canTell({ isMe: true, presence: "offline" })).toBe(false);
    expect(canTell({ isMe: false, presence: "online" })).toBe(false);
    expect(canTell({ isMe: false, presence: "away" })).toBe(false);
    expect(canTell({ isMe: false, presence: "offline" })).toBe(true);
  });

  it("tracks a real friend going online and offline", async () => {
    const { roomId, joinKey, people } = await roomWith("alice");
    const [alice] = people;
    const bob = await signInAs("bob");
    await bob.client.joinRoom(joinKey);

    const before = await alice.see(roomId, (v) => v.members.length === 2);
    expect(canTell(before.members.find((m) => m.uid === bob.uid))).toBe(true);

    const conn = bob.client.connect(roomId, "phone");
    await conn.markActive();
    const online = await alice.see(roomId, (v) => v.members.find((m) => m.uid === bob.uid)?.presence === "online");
    expect(canTell(online.members.find((m) => m.uid === bob.uid))).toBe(false);

    await conn.disconnect();
    const offline = await alice.see(roomId, (v) => v.members.find((m) => m.uid === bob.uid)?.presence === "offline");
    expect(canTell(offline.members.find((m) => m.uid === bob.uid))).toBe(true);
  });
});
