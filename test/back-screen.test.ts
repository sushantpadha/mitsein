// Back and Escape through the real game frame, bar (with its Chat) and popups, on one history, as on a phone (#161).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Doc, Observer, press, Target } from "./mini-dom";

const tick = () => new Promise((r) => setTimeout(r));
const settle = async () => {
  for (let i = 0; i < 4; i++) await tick();
};

/** A window over `doc`, whose history traverses a moment later. */
function phone(doc: Doc) {
  const win = new Target() as Target & Record<string, any>;
  const entries: { hash: string; state: unknown }[] = [{ hash: "#/r/a", state: null }];
  let at = 0;
  win.history = {
    get state() {
      return entries[at].state;
    },
    pushState: (state: unknown) => void entries.splice(++at, Infinity, { hash: entries[at - 1].hash, state }),
    replaceState: (state: unknown, _: string, url?: string) => void (entries[at] = { hash: url ?? entries[at].hash, state }),
    go: (delta: number) =>
      void setTimeout(() => {
        at += delta;
        win.dispatchEvent({ type: "popstate" });
      }),
  };
  win.location = {
    get hash() {
      return entries[at].hash;
    },
  };
  win.navigator = { userActivation: { hasBeenActive: true } };
  win.document = doc;
  doc.parent = win;
  return { win, back: async () => (win.history.go(-1), await settle()), depth: () => at };
}

/** A Room screen with a game open: the frame in the stage, the bar under it, popups over both. */
async function screen() {
  const doc = new Doc();
  const tab = phone(doc);
  vi.stubGlobal("window", tab.win);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("Event", class { constructor(public type: string) {} });
  vi.stubGlobal("ResizeObserver", Observer);
  vi.resetModules();
  const { onBack, OVER } = await import("../src/back");
  const { openGameFrame } = await import("../src/game-frame");
  const { gameBar } = await import("../src/game-bar");
  const { createPopups } = await import("../src/popup");

  const make = () => doc.createElement("div");
  const root = make(), area = make(), stage = make(), scene = make(), gear = make();
  stage.append(scene);
  area.append(stage);
  root.append(area, gear);
  doc.body.append(root);
  // 360px wide: a narrow phone.
  root.clientWidth = 360;

  const closed: string[] = [];
  const frame = openGameFrame(stage as never, { title: "Pool", game: "pool", onBack: () => (closed.push("game"), frame.close()) });
  const bar = gameBar({ send: () => {}, chat: (on) => void (on || closed.push("chat")) });
  area.append(bar.el as never);
  const chatButton = bar.el.querySelector(".game-bar-chat") as unknown as InstanceType<typeof import("./mini-dom").Node>;
  const popups = createPopups(root as never, { scene: scene as never, area: area as never, home: () => gear as never });
  const content = () => {
    const c = make(), b = doc.createElement("button");
    c.append(b);
    return c as never;
  };
  const popup = (name: string) => popups.modal({ title: name, content: content(), onclose: () => closed.push(name) });
  /** Settings is the Room screen's own sheet, which registers as this does. */
  const settings = () => {
    const sheet = make(), close = doc.createElement("button");
    sheet.append(close);
    root.append(sheet);
    const shut = () => (closed.push("settings"), off(), sheet.remove());
    const off = onBack(shut, OVER.sheet);
    close.focus();
  };
  const openChat = () => chatButton.click();
  return { doc, ...tab, closed, frame, bar, popups, popup, settings, openChat, chatButton, gameEl: () => stage.querySelector(".game-frame")! };
}

beforeEach(() => void vi.spyOn(performance, "now").mockReturnValue(10_000));
afterEach(() => (vi.restoreAllMocks(), vi.unstubAllGlobals()));

describe("the phone's Back over a game on a narrow screen", () => {
  it("closes Settings, the Chat, the popup and then the game, whatever order they opened in", async () => {
    const s = await screen();
    s.openChat();
    s.popup("card");
    s.settings();
    await settle();
    for (let i = 0; i < 4; i++) await s.back();
    expect(s.closed).toEqual(["settings", "chat", "card", "game"]);
    expect(s.win.location.hash).toBe("#/r/a");
  });

  it("keeps one entry for a popup that replaced another", async () => {
    const s = await screen();
    s.popup("first");
    await settle();
    const before = s.depth();
    s.popup("second");
    await settle();
    expect(s.depth()).toBe(before);
    await s.back();
    await s.back();
    expect(s.closed).toEqual(["first", "second", "game"]);
  });
});

describe("Escape over a game on a narrow screen", () => {
  it("closes only the popup with focus in it, then the game", async () => {
    const s = await screen();
    s.popup("card");
    press(s.doc, "Escape");
    await settle();
    expect(s.closed).toEqual(["card"]);
    s.gameEl().querySelector("button")!.focus();
    press(s.doc, "Escape");
    await settle();
    expect(s.closed).toEqual(["card", "game"]);
  });

  it("from the focus lost to the page, closes one thing a press from the top", async () => {
    const s = await screen();
    s.openChat();
    s.popup("card");
    await settle();
    for (let i = 0; i < 3; i++) {
      s.doc.activeElement = s.doc.body;
      press(s.doc, "Escape");
      await settle();
    }
    expect(s.closed).toEqual(["chat", "card", "game"]);
  });

  it("in the game's Chat closes only the Chat, focus back on its button and no entry left over", async () => {
    const s = await screen();
    await settle();
    const before = s.depth();
    s.openChat();
    await settle();
    s.bar.el.querySelector<HTMLElement>('[aria-label="Close Chat"]')!.focus();
    press(s.doc, "Escape");
    await settle();
    expect(s.closed).toEqual(["chat"]);
    expect(s.doc.activeElement).toBe(s.chatButton);
    expect(s.depth()).toBe(before);
  });

  it("in Settings closes Settings, leaving the Chat and game under it", async () => {
    const s = await screen();
    s.openChat();
    s.settings();
    press(s.doc, "Escape");
    await settle();
    expect(s.closed).toEqual(["settings"]);
    expect(s.bar.chatOpen()).toBe(true);
  });
});
