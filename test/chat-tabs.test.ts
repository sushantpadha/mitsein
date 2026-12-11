import { describe, expect, it } from "vitest";
import type { RawChat, RawRoom } from "../src/room-client";
import { chatMessages, chatTabs, roomView } from "../src/view-model";

const view = (uids: string[], extra: Partial<RawRoom> = {}, lastRead: Record<string, number> = {}) => {
  const room = {
    meta: { name: "R", createdAt: 0, joinKey: "k" },
    desks: uids,
    members: Object.fromEntries(uids.map((u, i) => [u, { desk: String(i), joinedAt: 0, ...(u === "a" ? { lastRead } : {}) }])),
    ...extra,
  } as RawRoom;
  const profiles = Object.fromEntries(uids.map((u) => [u, { name: u.toUpperCase(), character: undefined as any }]));
  return roomView({ room, profiles }, "a", 0);
};
const chat = (...texts: string[]): RawChat => ({ seq: texts.length, messages: texts.map((text) => ({ from: "b", text, at: 1 })) });
const labels = (tabs: { label: string; archived: boolean }[]) => tabs.map((t) => (t.archived ? `(${t.label})` : t.label));

describe("chat tabs", () => {
  it("2 Members: one Pair Chat, no Group", () => {
    expect(labels(chatTabs(view(["a", "b"]), "a", {}, {}))).toEqual(["B"]);
  });

  it("3 Members: a Pair Chat per other Member, then Group", () => {
    expect(labels(chatTabs(view(["a", "b", "c"]), "a", {}, {}))).toEqual(["B", "C", "Group"]);
  });

  it("back to 2 Members, Group stays only if someone wrote in it; the departed pair is archived and last", () => {
    expect(labels(chatTabs(view(["a", "b"], {}, { a_c: 0 }), "a", {}, { c: "Carol" }))).toEqual(["B", "(Carol)"]);
    expect(labels(chatTabs(view(["a", "b"], { chat: { group: chat("hi") } }, { a_c: 0 }), "a", {}, { c: "Carol" }))).toEqual(["B", "Group", "(Carol)"]);
  });

  it("1 Member: no tabs", () => {
    expect(chatTabs(view(["a"]), "a", {}, {})).toEqual([]);
  });

  it("unread while seq is past lastRead", () => {
    const tabs = (read: number) => chatTabs(view(["a", "b"], {}, { a_b: read }), "a", { a_b: chat("x", "y") }, {});
    expect(tabs(1)[0].unread).toBe(true);
    expect(tabs(2)[0].unread).toBe(false);
  });

  it("messages come oldest first across the ring's wrap", () => {
    const messages = Array.from({ length: 20 }, (_, i) => ({ from: "b", text: `m${i < 3 ? i + 21 : i + 1}`, at: 1 }));
    expect(chatMessages({ seq: 23, messages }).map((m) => m.text)).toEqual(Array.from({ length: 20 }, (_, i) => `m${i + 4}`));
  });
});
