// Back and Escape closing what is on top (back.ts), on a history that traverses a moment later, as a browser's does.
import { describe, expect, it } from "vitest";
import { createBack, OVER, type BackWindow } from "../src/back";

const tick = () => new Promise((r) => setTimeout(r));

/** One tab's history. `back` is the phone's Back; past the first entry it leaves Mitsein. */
function tab(first = "", touched = true) {
  let entries: { hash: string; state: unknown }[] = [{ hash: first, state: null }];
  let at = 0;
  let left = false;
  const pop: (() => void)[] = [], keys: ((e: KeyboardEvent) => void)[] = [], gestures: (() => void)[] = [];
  const userActivation = { hasBeenActive: touched };
  const fire = () => pop.forEach((f) => f());
  const push = (hash: string, state: unknown) => (entries = [...entries.slice(0, ++at), { hash, state }]);
  const win: BackWindow = {
    history: {
      get state() {
        return entries[at].state;
      },
      pushState: (state, _, url) => void push(url ?? entries[at].hash, state),
      replaceState: (state, _, url) => void (entries[at] = { hash: url ?? entries[at].hash, state }),
      go: (delta) =>
        void setTimeout(() => {
          if (at + delta < 0) return void (left = true);
          if (at + delta >= entries.length) return;
          at += delta;
          fire();
        }),
    },
    location: {
      get hash() {
        return entries[at].hash;
      },
      replace: (url) => ((entries[at] = { hash: url, state: null }), fire()),
    },
    addEventListener: ((type: string, f: () => void) => (type === "popstate" ? pop.push(f) : type === "pointerup" && gestures.push(f))) as unknown as BackWindow["addEventListener"],
    navigator: { userActivation },
    document: { addEventListener: (_, f) => keys.push(f) },
  };
  return {
    win,
    /** Following a link. */
    visit: (hash: string) => (push(hash, null), fire()),
    back: async () => (win.history.go(-1), await tick(), await tick()),
    forward: async () => (win.history.go(1), await tick(), await tick()),
    escape: () => {
      let prevented = false;
      keys.forEach((f) => f({ key: "Escape", defaultPrevented: false, preventDefault: () => (prevented = true) } as unknown as KeyboardEvent));
      return prevented;
    },
    left: () => left,
    tap: async () => ((userActivation.hasBeenActive = true), gestures.forEach((f) => f()), await tick()),
    /** The addresses up to where I am. */
    behind: () => entries.slice(0, at + 1).map((e) => e.hash),
  };
}

/** My Rooms, then a Room, as main.ts shows them. */
async function room() {
  const t = tab("#/");
  const stack = createBack(t.win);
  t.visit("#/r/a");
  stack.underRooms(true);
  await tick();
  const closed: string[] = [];
  const show = (name: string, over?: number) => {
    const off = stack.onBack(() => (closed.push(name), off()), over);
    return off;
  };
  return { ...t, stack, closed, show };
}

describe("Back", () => {
  it("closes what is on top, one thing each press, and then goes to My Rooms and out", async () => {
    const t = await room();
    t.show("Settings", OVER.sheet);
    t.show("wardrobe", OVER.sheet);
    await tick();
    await t.back();
    expect(t.closed).toEqual(["wardrobe"]);
    await t.back();
    expect(t.closed).toEqual(["wardrobe", "Settings"]);
    expect(t.win.location.hash).toBe("#/r/a");
    await t.back();
    expect([t.win.location.hash, t.left()]).toEqual(["#/", false]);
    await t.back();
    expect(t.left()).toBe(true);
  });

  it("goes by what is over what, not by what opened last", async () => {
    const t = await room();
    t.show("Settings", OVER.sheet);
    t.show("game", OVER.game);
    t.show("card", OVER.card);
    t.show("popup", OVER.popup);
    await tick();
    for (let i = 0; i < 4; i++) await t.back();
    expect(t.closed).toEqual(["Settings", "popup", "game", "card"]);
    expect(t.win.location.hash).toBe("#/r/a");
  });

  it("is not made to skip by what was closed some other way", async () => {
    const t = await room();
    const popup = t.show("popup");
    const chat = t.show("chat");
    await tick();
    chat();
    popup();
    popup();
    await tick();
    await tick();
    expect(t.closed).toEqual([]);
    await t.back();
    expect(t.win.location.hash).toBe("#/");
  });

  it("keeps one entry when one thing takes another's place, even while going back", async () => {
    const t = await room();
    const list = t.show("list");
    await tick();
    list();
    const game = t.show("game");
    await tick();
    await t.back();
    expect(t.closed).toEqual(["game"]);
    // Closed, and the next opened before history has caught up.
    const first = t.show("first");
    await tick();
    first();
    await Promise.resolve();
    t.show("second");
    for (let i = 0; i < 4; i++) await tick();
    await t.back();
    expect(t.closed).toEqual(["game", "second"]);
    expect(t.win.location.hash).toBe("#/r/a");
    game();
    await t.back();
    expect(t.win.location.hash).toBe("#/");
  });

  it("opens nothing again going forward, and takes no second press afterwards", async () => {
    const t = await room();
    t.show("popup");
    await tick();
    await t.back();
    await t.forward();
    await tick();
    expect(t.closed).toEqual(["popup"]);
    await t.back();
    expect(t.win.location.hash).toBe("#/");
  });

  it("goes to My Rooms from a Room opened straight away", async () => {
    const t = tab("#/r/a");
    createBack(t.win).underRooms(false);
    expect(t.behind()).toEqual(["#/", "#/r/a"]);
    await t.back();
    expect(t.win.location.hash).toBe("#/");
    await t.back();
    expect(t.left()).toBe(true);
  });

  it("adds nothing before the first tap, since Chrome's Back would skip it", async () => {
    const t = tab("#/r/a", false);
    const stack = createBack(t.win);
    stack.underRooms(false);
    stack.onBack(() => {}, OVER.card);
    await tick();
    expect(t.behind()).toEqual(["#/r/a"]);
    await t.tap();
    expect(t.behind()).toEqual(["#/", "#/r/a", "#/r/a"]);
    await t.back();
    await t.back();
    expect([t.win.location.hash, t.left()]).toEqual(["#/", false]);
  });

  it("leaves for My Rooms by going back, from under whatever is open", async () => {
    const t = await room();
    const sheet = t.show("Settings", OVER.sheet);
    await tick();
    t.stack.toRooms();
    t.stack.toRooms();
    for (let i = 0; i < 4; i++) await tick();
    // The screen goes, and says so late.
    sheet();
    await tick();
    expect(t.behind()).toEqual(["#/"]);
    await t.back();
    expect(t.left()).toBe(true);
  });

  it("forgets what was open on a screen that another address took away", async () => {
    const t = await room();
    t.show("popup");
    await tick();
    t.visit("#/home");
    await tick();
    await t.back();
    expect(t.closed).toEqual([]);
  });
});

describe("Escape", () => {
  it("from a nearer handler closes the Wardrobe before Settings under it, leaving no entry behind", async () => {
    const t = await room();
    t.show("Settings", OVER.sheet);
    t.show("wardrobe", OVER.sheet);
    await tick();
    t.stack.closeTop();
    await tick();
    await tick();
    t.stack.closeTop();
    await tick();
    await tick();
    expect(t.closed).toEqual(["wardrobe", "Settings"]);
    await t.back();
    expect(t.win.location.hash).toBe("#/");
  });

  it("closes what is on top where nothing nearer has, and is left alone with nothing open", async () => {
    const t = await room();
    expect(t.escape()).toBe(false);
    t.show("popup", OVER.popup);
    t.show("game", OVER.game);
    await tick();
    expect(t.escape()).toBe(true);
    expect(t.closed).toEqual(["popup"]);
    await tick();
    await tick();
    await t.back();
    await t.back();
    expect([t.closed, t.win.location.hash]).toEqual([["popup", "game"], "#/"]);
  });
});
