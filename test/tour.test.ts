import { describe, expect, it, vi } from "vitest";
import { basics, quests } from "../src/content/guide";
import { basicsSteps, controls, walkthroughs, welcome } from "../src/content/tour";
import { allThings } from "../src/things";
import { createTour, cues, due, isNewcomer, menuDue, loadSeen, NEW_FOR, saveSeen, type Here, type Seen } from "../src/tour";

const ids = new Set<string>([...allThings().map((t) => t.id), ...controls]);

describe("the walkthroughs follow the guide", () => {
  it("every section of the guide has one to three steps, and none is left over", () => {
    for (const t of quests) {
      const steps = walkthroughs[t.title];
      expect(steps, `a walkthrough for "${t.title}" in src/content/tour.ts`).toBeDefined();
      expect(steps.length, t.title).toBeGreaterThanOrEqual(1);
      expect(steps.length, t.title).toBeLessThanOrEqual(3);
    }
    expect(Object.keys(walkthroughs).sort()).toEqual(quests.map((t) => t.title).sort());
    expect(basicsSteps.length, basics.title).toBeGreaterThanOrEqual(1);
  });
  it("every target is a thing or a control", () => {
    const all = [...basicsSteps, ...Object.values(walkthroughs).flat()];
    for (const s of all) for (const t of [s.target, s.alone?.target]) if (t) expect(ids.has(t), `target "${t}"`).toBe(true);
  });
  it("cues are for sections that exist", () => {
    for (const k of Object.keys(cues)) expect(quests.map((q) => q.title)).toContain(k);
  });
  it("the words are short and calm", () => {
    const text = [...welcome.lines, ...[...basicsSteps, ...Object.values(walkthroughs).flat()].flatMap((s) => [s.text, s.alone?.text ?? ""])];
    for (const t of text) expect(t, t).not.toMatch(/!/);
  });
});

describe("who is new", () => {
  const now = 10 * NEW_FOR;
  const fresh = { joinedAt: now - 60_000, now };
  it("welcomes someone who just joined, whoever else used this browser", () => expect(isNewcomer(fresh)).toBe(true));
  it("not someone with a record or an old join", () => {
    expect(isNewcomer({ ...fresh, seen: { mode: "self", done: [] } })).toBe(false);
    expect(isNewcomer({ ...fresh, joinedAt: now - NEW_FOR - 1 })).toBe(false);
    expect(isNewcomer({ ...fresh, joinedAt: undefined })).toBe(false);
  });
  it("keeps what was seen per person, and ignores a broken record", () => {
    const mem = new Map<string, string>();
    const get = (k: string) => mem.get(k) ?? null, set = (k: string, v: string) => void mem.set(k, v);
    expect(loadSeen(get, "a")).toBeUndefined();
    saveSeen(set, "a", { mode: "guided", done: ["Fishing"] });
    expect(loadSeen(get, "a")).toEqual({ mode: "guided", done: ["Fishing"] });
    expect(loadSeen(get, "b")).toBeUndefined();
    mem.set("mitsein:tour:c", "{nope");
    expect(loadSeen(get, "c")).toBeUndefined();
  });
});

describe("when a walkthrough starts by itself", () => {
  const order = quests.map((q) => q.title);
  const garden: Here = { scene: "garden", phase: "none", others: 1, merchant: false, festival: false, found: false };
  const guided: Seen = { mode: "guided", done: [] };
  it("the first cue in the guide's order, once", () => {
    expect(due(guided, garden, order)).toBe("Growing");
    expect(due({ ...guided, done: ["Growing"] }, garden, order)).toBe("Letters");
  });
  it("never in a Focus", () => expect(due(guided, { ...garden, phase: "focus" }, order)).toBeUndefined());
  it("never for someone who looks around themselves, or has no record", () => {
    expect(due({ mode: "self", done: [] }, garden, order)).toBeUndefined();
    expect(due(undefined, garden, order)).toBeUndefined();
  });
  it("on a Break, by what they are doing", () => {
    const on: Here = { ...garden, scene: "room", phase: "break", activity: "fish", others: 0 };
    expect(due(guided, on, order)).toBe("Fishing");
    expect(due(guided, { ...on, activity: "couch" }, order)).toBe("Breaks and minigames");
    expect(due(guided, { ...on, activity: "desk" }, order)).toBeUndefined();
  });
});

vi.stubGlobal("location", { search: "" });
const closed = vi.hoisted(() => ({ times: 0, menus: 0 }));
vi.mock("../src/tour-ui", () => ({
  walk: (c: { opened(p: { close(): void }): void }) => c.opened({ close: () => void closed.times++ }),
  // The welcome closed at once, any way: the menu is due.
  welcome: (c: { later(): void }) => c.later(),
  menu: () => void closed.menus++,
}));
const calm = { on: true };
describe("a Focus starting while a walkthrough is up", () => {
  const visit = (phase: Here["phase"]) => {
    const here: Here = { scene: "room", phase, others: 0, merchant: false, festival: false, found: false };
    const tour = createTour({
      uid: "a", popups: {} as never, storage: { get: () => null, set: () => {} },
      joinedAt: () => 0, now: () => 0, calm: () => calm.on, here: () => here, target: () => null, alone: () => true, closed: () => false, tryIt: () => {},
    });
    closed.times = 0;
    closed.menus = 0;
    calm.on = true;
    return { here, tour };
  };
  it("closes it, once", async () => {
    const { here, tour } = visit("none");
    await tour.start("Fishing");
    tour.see();
    expect(closed.times).toBe(0);
    here.phase = "focus";
    tour.see();
    tour.see();
    expect(closed.times).toBe(1);
  });
  it("leaves one asked for in that Focus", async () => {
    const { tour } = visit("focus");
    await tour.start("Fishing");
    tour.see();
    expect(closed.times).toBe(0);
  });
});

describe("the menu of activities", () => {
  it("is due when asked for, outside a Focus and over nothing else", () => {
    expect(menuDue({ waiting: true, phase: "none", calm: true })).toBe(true);
    expect(menuDue({ waiting: true, phase: "break", calm: true })).toBe(true);
    expect(menuDue({ waiting: false, phase: "none", calm: true })).toBe(false);
    expect(menuDue({ waiting: true, phase: "focus", calm: true })).toBe(false);
    expect(menuDue({ waiting: true, phase: "none", calm: false })).toBe(false);
  });
  const newcomer = () => {
    const here: Here = { scene: "room", phase: "none", others: 0, merchant: false, festival: false, found: false };
    const tour = createTour({
      uid: "n", popups: {} as never, storage: { get: () => null, set: () => {} },
      joinedAt: () => 0, now: () => 0, calm: () => calm.on, here: () => here, target: () => null, alone: () => true, closed: () => false, tryIt: () => {},
    });
    closed.menus = 0;
    calm.on = true;
    const tick = async () => (tour.see(), await new Promise((r) => setTimeout(r, 0)));
    return { here, tour, tick };
  };
  it("follows the welcome once, when calm, and not in a Focus", async () => {
    const { here, tick } = newcomer();
    await tick();
    await tick();
    expect(closed.menus).toBe(0);
    here.phase = "focus";
    await tick();
    expect(closed.menus).toBe(0);
    calm.on = false;
    here.phase = "break";
    await tick();
    expect(closed.menus).toBe(0);
    calm.on = true;
    await tick();
    expect(closed.menus).toBe(1);
    await tick();
    await tick();
    expect(closed.menus).toBe(1);
  });
});
