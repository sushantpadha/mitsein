import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { barKinds, barTargets, barTime, gameBar } from "../src/game-bar";
import { TAP_GUARD_MS } from "../src/seat-cards";
import { Doc, type Node } from "./mini-dom";

const who = (uid: string, o: { phase?: string; activity?: string; tables?: string[]; presence?: string } = {}) =>
  ({ uid, name: uid, isMe: uid === "me", presence: o.presence ?? "online", tables: o.tables ?? [], activity: o.activity, timer: { phase: o.phase ?? "none", leftMs: 0 } }) as unknown as Parameters<typeof barTargets>[0][number];
const to = (members: ReturnType<typeof who>[], game: string, picked: string | null) => barTargets(members, game, picked).map((m) => m.uid);

describe("the bar under a game", () => {
  it("sends to everyone else in this game", () => {
    const members = [who("me", { tables: ["pool"] }), who("bob", { tables: ["pool"] }), who("cara", { phase: "break", activity: "pool" }), who("dev", { phase: "break", activity: "couch" })];
    expect(to(members, "pool", "dev")).toEqual(["bob", "cara"]);
  });

  it("sends to the one picked in the Send tab with nobody else in it", () => {
    const members = [who("me"), who("bob", { tables: ["pool"], presence: "offline" }), who("cara")];
    expect(to(members, "pool", "cara")).toEqual(["cara"]);
    expect(to(members, "pool", null)).toEqual([]);
  });

  it("shows my Break's time left, and that it is over", () => {
    expect(barTime({ phase: "break", leftMs: 4 * 60_000 + 58_001 })).toBe("4:59");
    expect(barTime({ phase: "none", leftMs: 0 })).toBe("Break over");
  });
});

describe("the bar's buttons", () => {
  let now = 0;
  beforeEach(() => {
    now = 10_000;
    vi.useFakeTimers();
    vi.spyOn(performance, "now").mockImplementation(() => now);
  });
  afterEach(() => (vi.useRealTimers(), vi.restoreAllMocks(), vi.unstubAllGlobals()));

  function bar() {
    const doc = new Doc();
    vi.stubGlobal("document", doc);
    const sent: string[] = [], chats: boolean[] = [];
    const b = gameBar({ send: (k) => sent.push(k), chat: (on) => chats.push(on) });
    const el = b.el as unknown as Node;
    doc.body.append(el);
    const buttons = el.querySelectorAll("[data-kind]");
    const chat = el.querySelector(".game-bar-chat")!;
    const show = (o: Partial<Parameters<typeof b.update>[0]> = {}) => b.update({ time: "4:00", to: ["Bob"], alone: false, running: false, ...o });
    return { ...b, doc, el, sent, chats, buttons, chat, show, row: el.querySelector(".game-bar-buttons")!, line: el.querySelector(".game-says")! };
  }

  it("send their kind, and say to whom", () => {
    const b = bar();
    b.show({ to: ["Bob", "Cara"] });
    b.buttons.forEach((x) => x.click());
    expect(b.sent).toEqual([...barKinds]);
    expect(b.buttons[0].getAttribute("aria-label")).toBe("Heart to Bob and Cara");
  });

  it("can't be pressed with nobody to send to", () => {
    const b = bar();
    b.show({ to: [] });
    b.buttons[0].click();
    expect([b.sent, b.buttons[0].getAttribute("aria-label")]).toEqual([[], "Heart"]);
  });

  it("ignore a press just after they come back from a Desk Hop run", () => {
    const b = bar();
    b.show({ running: true });
    expect(b.row.hidden).toBe(true);
    b.show();
    now += TAP_GUARD_MS - 1;
    b.buttons[0].click();
    b.chat.click();
    expect([b.sent, b.chatOpen()]).toEqual([[], false]);
    now += 1;
    b.show();
    b.buttons[0].click();
    expect(b.sent).toEqual(["heart"]);
  });

  it("open the Chat, which closes when everyone else has left", () => {
    const b = bar();
    b.show();
    b.chat.click();
    expect([b.chatOpen(), b.chats, b.chat.getAttribute("aria-expanded")]).toEqual([true, [true], "true"]);
    b.show({ alone: true });
    expect([b.chatOpen(), b.chats]).toEqual([false, [true, false]]);
  });

  it("show one line at a time for a while, and none over the Chat", () => {
    const b = bar();
    b.say("first");
    vi.advanceTimersByTime(3000);
    b.say("second");
    vi.advanceTimersByTime(3000);
    expect([b.line.textContent, b.line.hidden]).toEqual(["second", false]);
    vi.advanceTimersByTime(500);
    expect(b.line.hidden).toBe(true);
    b.show();
    b.chat.click();
    b.say("third");
    expect(b.line.hidden).toBe(true);
  });
});
