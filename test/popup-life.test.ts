import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Popup } from "../src/popup";
import { createErrands, dropped, live, popupSlot, type Errand } from "../src/popup-life";
import type { MemberView, RoomView } from "../src/view-model";
import { walkEnded } from "../src/walk-end";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const SPOT = { scene: "room", x: 40, y: 60 } as const;

/** A Room with me in it: I arrive and change as the test says. */
function world() {
  const me = { uid: "me", isMe: true, manualAway: false, timer: { phase: "break" }, at: false, walking: false };
  const walks: unknown[] = [];
  const errands = createErrands({
    view: () => ({ members: [me] }) as unknown as RoomView,
    walking: () => me.walking,
    walkTo: async (spot) => void walks.push(spot),
  });
  return { me, walks, errands, there: (m: MemberView) => (m as unknown as typeof me).at };
}

/** A chunk that arrives when told to, and the errand it was built with. */
function chunk<T extends object>(ui: T) {
  let land!: () => void, built = 0, errand!: Errand;
  const loaded = new Promise<void>((r) => (land = r));
  const load = () => loaded.then(() => (e: Errand) => (built++, (errand = e), ui));
  return { load, land: async () => (land(), await vi.advanceTimersByTimeAsync(0)), built: () => built, errand: () => errand };
}

/** A lane with its chunk in, for walking. */
async function walker(w = world()) {
  const c = chunk({});
  const lane = w.errands.lazy("Nope:", c.load);
  lane.use(() => {});
  await c.land();
  return { ...w, lane, errand: c.errand() };
}

describe("walking there first", () => {
  it("walks, then arrives once I stand there and have stopped", async () => {
    const { me, walks, errand, there } = await walker();
    const arrive = vi.fn();
    errand.go({ walk: SPOT, there }, arrive);
    expect(walks).toEqual([SPOT]);
    me.at = me.walking = true;
    vi.advanceTimersByTime(500);
    expect(arrive).not.toHaveBeenCalled();
    me.walking = false;
    walkEnded("me");
    await vi.advanceTimersByTimeAsync(0);
    expect(arrive).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(500);
    expect(arrive).toHaveBeenCalledTimes(1);
  });

  it("writes no walk when I am there, and arrives at once", async () => {
    const { me, walks, errand, there } = await walker();
    me.at = true;
    const arrive = vi.fn();
    errand.go({ walk: SPOT, there }, arrive);
    expect(walks).toEqual([]);
    expect(arrive).toHaveBeenCalledTimes(1);
  });

  it("is called off by a Focus", async () => {
    const { me, errand, there } = await walker();
    const arrive = vi.fn();
    errand.go({ walk: SPOT, there }, arrive);
    me.timer.phase = "focus";
    vi.advanceTimersByTime(100);
    me.timer.phase = "break";
    me.at = true;
    vi.advanceTimersByTime(500);
    expect(arrive).not.toHaveBeenCalled();
  });

  it("gives up after 20 s, counted from the tap", async () => {
    const { me, errand, there } = await walker();
    const arrive = vi.fn();
    errand.go({ walk: SPOT, there, since: Date.now() - 19_000 }, arrive);
    vi.advanceTimersByTime(1100);
    me.at = true;
    vi.advanceTimersByTime(500);
    expect(arrive).not.toHaveBeenCalled();
  });

  it("opens where I am when I appear Away, but not before the wait is over", async () => {
    const { me, walks, errand, there } = await walker();
    me.manualAway = true;
    const arrive = vi.fn();
    errand.go({ walk: SPOT, there, also: () => false, wait: 400 }, arrive);
    vi.advanceTimersByTime(300);
    expect(arrive).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(arrive).toHaveBeenCalledTimes(1);
    expect(walks).toEqual([]);
  });

  it("also waits for what else the caller asks", async () => {
    const { me, errand, there } = await walker();
    me.at = true;
    let shown = false;
    const arrive = vi.fn();
    errand.go({ walk: SPOT, there, also: () => shown }, arrive);
    expect(arrive).not.toHaveBeenCalled();
    shown = true;
    vi.advanceTimersByTime(100);
    expect(arrive).toHaveBeenCalledTimes(1);
  });

  it("forgets the last place when sent to another", async () => {
    const { me, errand, there } = await walker();
    const first = vi.fn(), second = vi.fn();
    errand.go({ walk: SPOT, there }, first);
    errand.go({ walk: SPOT, there }, second);
    me.at = true;
    vi.advanceTimersByTime(100);
    expect([first.mock.calls.length, second.mock.calls.length]).toEqual([0, 1]);
  });
});

describe("a chunk fetched when first used", () => {
  it("runs only the last use of those still waiting, and builds once", async () => {
    const c = chunk({}), { errands } = world(), lane = errands.lazy("Nope:", c.load);
    const seen: string[] = [];
    lane.use(() => seen.push("first"));
    lane.use(() => seen.push("second"));
    await c.land();
    expect([seen, c.built()]).toEqual([["second"], 1]);
  });

  it("drops a use called off before the chunk is in, but still runs what must", async () => {
    const c = chunk({}), { errands } = world(), lane = errands.lazy("Nope:", c.load);
    const seen: string[] = [];
    lane.use(() => seen.push("used"));
    lane.with(() => seen.push("celebrated"));
    lane.cancel();
    await c.land();
    expect(seen).toEqual(["celebrated"]);
    lane.with(() => seen.push("at once"));
    expect(seen).toEqual(["celebrated", "at once"]);
  });

  it("calls off the walk along with the chunk, and only its own", async () => {
    const w = world(), a = await walker(w), b = await walker(w);
    const first = vi.fn(), second = vi.fn();
    a.errand.go({ walk: SPOT, there: w.there }, first);
    b.errand.go({ walk: SPOT, there: w.there }, second);
    a.lane.cancel();
    w.me.at = true;
    vi.advanceTimersByTime(100);
    expect([first.mock.calls.length, second.mock.calls.length]).toEqual([0, 1]);
  });

  it("says why a chunk didn't load", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const e = new Error("offline");
    world().errands.lazy("Cooking didn't load:", () => Promise.reject(e)).use(() => {});
    await vi.advanceTimersByTimeAsync(0);
    expect(warn).toHaveBeenCalledWith("Cooking didn't load:", e);
    warn.mockRestore();
  });

  it("takes everything down with the screen: walks, what was built, and what hadn't landed", async () => {
    const w = world(), ui = { dispose: vi.fn() };
    const inn = chunk(ui), late = chunk({});
    const built = w.errands.lazy("Nope:", inn.load), waiting = w.errands.lazy("Nope:", late.load);
    const arrive = vi.fn(), after = vi.fn();
    built.use(() => {});
    await inn.land();
    inn.errand().go({ walk: SPOT, there: w.there }, arrive);
    waiting.use(after);
    waiting.with(after);
    w.errands.dispose();
    w.me.at = true;
    await late.land();
    vi.advanceTimersByTime(500);
    expect(ui.dispose).toHaveBeenCalledTimes(1);
    expect([arrive.mock.calls.length, after.mock.calls.length, late.built()]).toEqual([0, 0, 0]);
  });
});

/** Just the DOM a redraw touches: buttons carrying data attributes, in a box that holds the keyboard. */
function page() {
  const doc = { activeElement: null as unknown, body: {} };
  type Button = { dataset: Record<string, string>; disabled: boolean; focus(): void };
  const button = (dataset: Record<string, string>, disabled = false): Button => {
    const b: Button = { dataset, disabled, focus: () => void (disabled || (doc.activeElement = b)) };
    return b;
  };
  let kids: Button[] = [], scroller = { scrollTop: 0 };
  const body = {
    ownerDocument: doc,
    isConnected: true,
    contains: (el: unknown) => el === body || kids.includes(el as Button),
    replaceChildren: (...next: Button[]) => {
      if (kids.includes(doc.activeElement as Button)) doc.activeElement = doc.body;
      kids = next;
      scroller = { scrollTop: 0 };
    },
    querySelector: (selector: string) => {
      if (selector === ".list") return scroller;
      const [, name, value] = /\[data-(\w+)="(.*?)"\]/.exec(selector)!;
      return kids.find((b) => b.dataset[name] === value && !(b.disabled && selector.endsWith(":not(:disabled)"))) ?? null;
    },
    focus: () => void (doc.activeElement = body),
  };
  return { doc, body: body as unknown as HTMLElement, button, kids: () => kids, scroller: () => scroller };
}

describe("redrawing what follows the Room", () => {
  const buttons = (p: ReturnType<typeof page>, ...acts: [string, boolean?][]) => acts.map(([act, off]) => p.button({ act }, off) as unknown as Node);

  it("draws only when the key changes, or when forced, and not while there is none", () => {
    const p = page();
    let key: string | undefined;
    let drawn = 0;
    const draw = live(p.body, () => key, () => void drawn++);
    draw();
    draw(true);
    key = "a";
    draw();
    draw();
    draw(true);
    expect(drawn).toBe(2);
  });

  it("keeps the keyboard on the button doing the same thing", () => {
    const p = page();
    let key = "a";
    const draw = live(p.body, () => key, () => buttons(p, ["water"], ["clear"]));
    draw();
    p.kids()[1].focus();
    const was = p.doc.activeElement;
    key = "b";
    draw();
    expect(p.doc.activeElement).not.toBe(was);
    expect(p.doc.activeElement).toBe(p.kids()[1]);
  });

  it("gives it to the box, never another action, when that button is gone or disabled", () => {
    const p = page();
    let key = "a", off = false;
    const draw = live(p.body, () => key, () => buttons(p, ["water", off]));
    draw();
    p.kids()[0].focus();
    (key = "b"), (off = true);
    draw();
    expect(p.doc.activeElement).toBe(p.body);
  });

  it("leaves a keyboard that was elsewhere alone", () => {
    const p = page(), elsewhere = {};
    p.doc.activeElement = elsewhere;
    live(p.body, () => "a", () => buttons(p, ["water"]))();
    expect(p.doc.activeElement).toBe(elsewhere);
  });

  it("goes by the mark it is given, and keeps a list's scroll", () => {
    const p = page();
    let key = "a";
    const draw = live(p.body, () => key, () => [p.button({ choice: "rug" }) as unknown as Node], { mark: "choice", scroll: ".list" });
    draw();
    p.kids()[0].focus();
    p.scroller().scrollTop = 30;
    key = "b";
    draw();
    expect([p.doc.activeElement === p.kids()[0], p.scroller().scrollTop]).toEqual([true, 30]);
  });

  it("knows a keyboard that was dropped from one moved elsewhere", () => {
    const p = page();
    p.doc.activeElement = p.doc.body;
    expect(dropped(p.body)).toBe(true);
    p.doc.activeElement = {};
    expect(dropped(p.body)).toBe(false);
  });
});

describe("the popup under way", () => {
  /** popup.ts's part: a popup that runs its close hook once. */
  const popups = () => {
    let close!: () => void;
    const make = (onclose: () => void) => {
      let up = true;
      const popup = { close: () => up && ((up = false), onclose()) } as Popup;
      close = popup.close;
      return popup;
    };
    return { make, shut: () => close() };
  };

  it("is redrawn until it closes, however it closes", () => {
    const slot = popupSlot(), p = popups(), draw = vi.fn();
    const popup = slot.show(p.make, draw);
    slot.redraw(true);
    expect([slot.popup(), draw.mock.calls]).toEqual([popup, [[true]]]);
    p.shut();
    slot.redraw();
    expect([slot.popup(), draw.mock.calls.length]).toEqual([undefined, 1]);
  });

  it("is not forgotten when the one it replaced closes late", () => {
    const slot = popupSlot(), first = popups(), second = popups(), draw = vi.fn();
    slot.show(first.make, vi.fn());
    const popup = slot.show(second.make, draw);
    first.shut();
    expect(slot.popup()).toBe(popup);
    slot.close();
    expect(slot.popup()).toBeUndefined();
  });
});
