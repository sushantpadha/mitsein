import { describe, expect, it } from "vitest";
import { SENT_CAP, sentLog, type SentItem } from "../src/sent-log";

const item = (n: number, o: Partial<SentItem> = {}): SentItem => ({ id: `e${n}`, at: n, from: "uid-bob", fromName: "Bob", type: "action", kind: "heart", ...o });

describe("the bell's list", () => {
  it("keeps the last 20, newest first", () => {
    const log = sentLog();
    for (let n = 1; n <= SENT_CAP + 5; n++) log.add(item(n), { focus: false });
    expect(log.list()).toHaveLength(20);
    expect(log.list()[0].id).toBe("e25");
    expect(log.list().at(-1)!.id).toBe("e6");
  });

  it("counts what is unread, and opening the panel clears it", () => {
    const log = sentLog();
    log.add(item(1), { focus: false });
    log.add(item(2, { type: "physical", kind: "hug" }), { focus: false });
    expect(log.unread()).toBe(2);
    log.show();
    expect(log.unread()).toBe(0);
    // What arrives while it is open is seen at once.
    log.add(item(3), { focus: false });
    expect(log.unread()).toBe(0);
    log.hide();
    log.add(item(4), { focus: false });
    expect(log.unread()).toBe(1);
  });

  it("never counts more unread than it holds", () => {
    const log = sentLog();
    for (let n = 1; n <= 30; n++) log.add(item(n), { focus: false });
    expect(log.unread()).toBe(SENT_CAP);
  });

  it("lists an event once", () => {
    const log = sentLog();
    log.add(item(1), { focus: false });
    log.add(item(1), { focus: false });
    expect(log.list()).toHaveLength(1);
    expect(log.unread()).toBe(1);
  });

  it("is silent in a Focus: it keeps the item and the dot, and announces nothing", () => {
    const log = sentLog();
    expect(log.add(item(1), { focus: true })).toBe(false);
    expect(log.list()).toHaveLength(1);
    expect(log.unread()).toBe(1);
    expect(log.add(item(2), { focus: false })).toBe(true);
  });
});
