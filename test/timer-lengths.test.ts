// The Lengths form in the Timer panel (#119). There is no DOM here, so a stand-in
// covers what building and refreshing the panel touches.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useClient } from "../src/client";
import { timerPanel, type RoomContext } from "../src/panels";
import { advance, roomWith } from "./memory-people";

// The notifier the panels import reads these as it loads.
vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, document: { title: "", documentElement: { classList: { toggle() {} } }, querySelector: () => null, addEventListener() {} }, addEventListener() {} });
});

class El {
  [key: string]: any;
  children: (El | string)[] = [];
  dataset: Record<string, string> = {};
  style = {};
  value = "";
  private text = "";
  private on: Record<string, ((e: unknown) => void)[]> = {};
  ownerDocument = { activeElement: null as El | null };
  constructor(public tag: string) {}
  addEventListener(type: string, fn: (e: unknown) => void) { (this.on[type] ??= []).push(fn); }
  fire(type: string) { for (const fn of this.on[type] ?? []) fn({ preventDefault() {} }); }
  setAttribute(name: string, v: string) { this[name] = v; }
  removeAttribute(name: string) { delete this[name]; }
  append(...kids: (El | string)[]) { this.children.push(...kids); }
  replaceChildren(...kids: (El | string)[]) { this.children = kids; this.text = ""; }
  get textContent(): string { return this.text + this.children.map((c) => (typeof c === "string" ? c : c.textContent)).join(""); }
  set textContent(t: string) { this.text = t; this.children = []; }
  all(): El[] { return [this, ...this.children.flatMap((c) => (typeof c === "string" ? [] : c.all()))]; }
}

async function setUp() {
  const { roomId, people: [ann] } = await roomWith("ann");
  useClient(ann!.client);
  const panel = timerPanel({ roomId, target: () => null } as unknown as RoomContext);
  const all = (panel.el as unknown as El).all();
  const field = (label: string) => all.find((e) => e["aria-label"] === label)!;
  const focus = field("Focus minutes"), brk = field("Break minutes");
  const form = all.find((e) => e.tag === "form")!;
  const refresh = async () => panel.update(await ann!.see(roomId, () => true));
  const stored = async () => (await ann!.see(roomId, () => true)).members.find((m) => m.isMe)!.timer;
  await refresh();
  return {
    roomId,
    ann: ann!,
    focus,
    brk,
    refresh,
    stored,
    said: () => all.find((e) => e.class === "muted len-said")!.textContent,
    type(input: El, v: string) {
      input.ownerDocument.activeElement = input;
      input.value = v;
      input.fire("input");
    },
    async save() {
      form.fire("submit");
      await vi.advanceTimersByTimeAsync(0);
    },
  };
}

describe("Timer lengths", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("document", { createElement: (tag: string) => new El(tag) });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("keeps a typed Focus length through the refresh, saves it and says so", async () => {
    const t = await setUp();
    t.type(t.focus, "50");
    t.focus.ownerDocument.activeElement = null; // on to Break
    t.brk.ownerDocument.activeElement = t.brk;
    advance(1000);
    await t.refresh();
    expect(t.focus.value).toBe("50");
    await t.save();
    await t.refresh();
    expect(t.focus.value).toBe("50");
    expect((await t.stored()).focusMin).toBe(50);
    expect(t.said()).toBe("Saved");
    await vi.advanceTimersByTimeAsync(3000);
    expect(t.said()).toBe("");
  });

  it("follows the stored lengths while nothing has been edited, and again after Save", async () => {
    const t = await setUp();
    await t.ann.client.setTimerLengths(t.roomId, 40, 10);
    await t.refresh();
    expect([t.focus.value, t.brk.value]).toEqual(["40", "10"]);
    t.type(t.brk, "15");
    await t.ann.client.setTimerLengths(t.roomId, 45, 10);
    await t.refresh();
    expect([t.focus.value, t.brk.value]).toEqual(["40", "15"]);
    await t.save();
    t.type(t.brk, "15");
    expect(t.said()).toBe("");
    await t.save();
    await t.ann.client.setTimerLengths(t.roomId, 30, 5);
    await t.refresh();
    expect([t.focus.value, t.brk.value]).toEqual(["30", "5"]);
  });

  it("keeps the typed lengths and says so when Save fails", async () => {
    const t = await setUp();
    useClient({ ...t.ann.client, setTimerLengths: () => Promise.reject(new Error("offline")) });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    t.type(t.focus, "50");
    await t.save();
    t.focus.ownerDocument.activeElement = null;
    await t.refresh();
    expect(t.focus.value).toBe("50");
    expect(t.said()).toBe("Not saved");
  });
});
