// When the panel is folded away (panel-fold.ts): by me, and by itself while something wants its place.
import { describe, expect, it, vi } from "vitest";
import { panelFold } from "../src/panel-fold";

const made = (saved = false) => {
  const save = vi.fn();
  return { fold: panelFold({ saved, save }), save };
};
const wide = { wide: true, sendMenu: true, fishing: false };
const nothing = { wide: true, sendMenu: false, fishing: false };

describe("the panel", () => {
  it("folds when I say so, which is kept", () => {
    const { fold, save } = made();
    fold.toggle();
    expect([fold.folded(), save.mock.calls]).toEqual([true, [[true]]]);
    fold.toggle();
    expect([fold.folded(), save.mock.lastCall]).toEqual([false, [false]]);
    expect(made(true).fold.folded()).toBe(true);
  });

  it("folds by itself for the send menu on a wide screen, the fishing line on a phone, and comes back", () => {
    const { fold, save } = made();
    fold.crowd(wide);
    expect(fold.folded()).toBe(true);
    fold.crowd(nothing);
    expect(fold.folded()).toBe(false);
    fold.crowd({ wide: false, sendMenu: true, fishing: false });
    expect(fold.folded()).toBe(false);
    fold.crowd({ wide: false, sendMenu: false, fishing: true });
    expect(fold.folded()).toBe(true);
    expect(save).not.toHaveBeenCalled();
  });

  it("stays open if I open it meanwhile, until something new wants the place", () => {
    const { fold } = made();
    fold.crowd(wide);
    fold.toggle();
    fold.crowd(wide);
    expect(fold.folded()).toBe(false);
    fold.crowd(nothing);
    fold.crowd(wide);
    expect(fold.folded()).toBe(true);
  });

  it("keeps the scene still when it folded for a popup only", () => {
    const { fold } = made();
    fold.popup(true);
    fold.crowd(wide);
    expect(fold.steady()).toBe(true);
    fold.set(true);
    expect(fold.steady()).toBe(false);
  });

  it("answers a tab: opens if folded, closes on the open tab of a phone, else shows the tab", () => {
    const { fold } = made(true);
    expect([fold.press(true, false), fold.folded()]).toEqual([true, false]);
    expect([fold.press(false, false), fold.folded()]).toEqual([true, false]);
    expect([fold.press(true, true), fold.folded()]).toEqual([true, false]);
    expect([fold.press(true, false), fold.folded()]).toEqual([false, true]);
  });
});
