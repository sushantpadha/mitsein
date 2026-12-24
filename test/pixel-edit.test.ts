import { describe, expect, it } from "vitest";
import { accessories, basePalette, pix, render } from "../src/assets";
import { handoff, migrate } from "../src/layout-editor";
import { addColor, commit, line, nameSprites, paint, printSprite, redo, resize, setColor, start, undo } from "../src/pixel-edit";
import { manifest, spriteBlocks } from "../src/pixel-painter";
import { current, idOf, original, setEdit, type Sprite } from "../src/sprites";

const s: Sprite = { rows: ["o.", ".o"], colors: {} };

/** Reads a printed `pix()` or `scenic()` call back into its rows and colours. */
function parse(printed: string): Sprite {
  const [, call, rows, colors = ""] = printed.match(/(pix|scenic)\(\[\n([\s\S]*?)\n\](?:, \{ (.*) \})?\)/)!;
  return { ...(call === "scenic" && { scenic: true }), rows: JSON.parse(`[${rows.replace(/,$/, "")}]`), colors: Object.fromEntries([...colors.matchAll(/(\w+): "([^"]*)"/g)].map((m) => [m[1], m[2]])) };
}

describe("editing", () => {
  it("paints, erases and ignores cells outside", () => {
    expect(paint(s, [[1, 0], [9, 9], [-1, 0]], "b").rows).toEqual(["ob", ".o"]);
    expect(paint(s, [[0, 0]], ".").rows).toEqual(["..", ".o"]);
    expect(paint({ rows: ["o", ""], colors: {} }, [[0, 1]], "w").rows).toEqual(["o", "w"]);
  });
  it("fills the gaps of a fast drag", () => {
    expect(line([0, 0], [3, 1])).toEqual([[0, 0], [1, 0], [2, 1], [3, 1]]);
    expect(line([2, 2], [2, 2])).toEqual([[2, 2]]);
  });
  it("adds and removes rows and columns on each side, down to 1x1", () => {
    expect(resize(s, "top", 1).rows).toEqual(["..", "o.", ".o"]);
    expect(resize(s, "bottom", -1).rows).toEqual(["o."]);
    expect(resize(s, "left", 1).rows).toEqual([".o.", "..o"]);
    expect(resize(s, "right", -1).rows).toEqual(["o", "."]);
    const one = { rows: ["o"], colors: {} };
    expect([resize(one, "top", -1), resize(one, "left", -1)]).toEqual([one, one]);
  });
  it("changes and adds palette colours", () => {
    expect(setColor(s, "o", "#ff0000").colors).toEqual({ o: "#ff0000" });
    const a = addColor({ rows: ["a"], colors: { c: "#111111" } }, basePalette, "#222222");
    expect([a.letter, a.sprite.colors]).toEqual(["d", { c: "#111111", d: "#222222" }]);
  });
  it("undoes and redoes each step, dropping redo on a new one", () => {
    let h = start(s);
    h = commit(h, paint(s, [[1, 0]], "w"));
    h = commit(h, resize(h.now, "top", 1));
    h = commit(h, setColor(h.now, "y", "#ffd34d"));
    expect(commit(h, h.now)).toBe(h);
    expect(undo(undo(undo(h))).now).toEqual(s);
    expect(undo(undo(undo(undo(h)))).now).toEqual(s);
    expect(redo(undo(h)).now).toEqual(h.now);
    expect(commit(undo(h), s).future).toEqual([]);
  });
});

describe("names", () => {
  const names = manifest();
  it("says where each sprite lives", () => {
    for (const name of ["bases.cat", "furniture.radio", "furniture.focusPlant.3", "accessories.head.crown", "actionArt.smile", "sideAccessories.head.crown", "motionArt.can.1", "icons.mug", "gifts"])
      expect(names.has(name), name).toBe(true);
  });
  it("leaves out what code draws", () => {
    for (const name of ["furniture.desk", "furniture.couch", "deskProps.monitor", "deskProps.keyboard", "deskProps.notebook", "xmasTree", "accessories.face.blush"])
      expect(names.has(name), name).toBe(false);
  });
  it("walks any module's tables, keeping the first name", () => {
    const id = (m: string) => Number(m) || undefined;
    const got = nameSprites([["a.ts", { icons: { mug: "1" } }], ["b.ts", { crops: { carrot: { label: "Carrot", svg: "2", stages: ["1", "3"] } } }]], id);
    expect([...got.values()].map((n) => [n.name, n.file, n.also])).toEqual([
      ["icons.mug", "a.ts", ["crops.carrot.stages.0"]],
      ["crops.carrot", "b.ts", []],
      ["crops.carrot.stages.1", "b.ts", []],
    ]);
  });
});

describe("copy block", () => {
  const names = manifest();
  it("prints every sprite so that reading it back draws the same", () => {
    expect(names.size).toBeGreaterThan(50);
    for (const [name, n] of names) {
      const { sprite } = original(n.id), back = parse(printSprite(sprite));
      expect(back, name).toEqual(sprite);
      expect(render(back.rows, back.colors), name).toBe(render(sprite.rows, sprite.colors));
    }
  });
  it("prints a changed sprite under its name and file, before the notes", () => {
    const crown = original(names.get("accessories.head.crown")!.id).sprite;
    const edit = setColor(paint(crown, [[0, 0]], "y"), "y", "#00ff00");
    const t = handoff({ values: { SIT_IN: 20 }, notes: [{ name: "couch", at: "room x 1, y 2", text: "softer" }] }, undefined, spriteBlocks({ "accessories.head.crown": edit, "icons.mug": original(names.get("icons.mug")!.id).sprite }, names));
    expect(t).toContain("Pixel painter changes for src/assets.ts");
    expect(t).toContain('accessories.head.crown:\npix([\n  "y');
    expect(t).toContain('], { y: "#00ff00" })');
    expect(t).not.toContain("icons.mug");
    expect(t.indexOf("SIT_IN")).toBeLessThan(t.indexOf("crown"));
    expect(t.indexOf("crown")).toBeLessThan(t.indexOf("Art notes"));
  });
  it("warns when one pix() call draws several sprites", () => {
    const [block] = spriteBlocks({ "furniture.focusPlant.3": s, "furniture.radio": s }, names);
    expect(block).toContain("furniture.focusPlant.3 (one pix() call also draws furniture.focusPlant.0, ");
    expect(block).toContain("furniture.radio:\n");
  });
  it("keeps edits through a save and load, and reads states from before the painter", () => {
    const saved = { values: {}, notes: [], sprites: { "icons.mug": s } };
    expect(migrate(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(migrate({ values: {}, notes: [] })).not.toHaveProperty("sprites");
  });
});

describe("live edits", () => {
  it("draws an edited sprite from its edit until it is dropped", () => {
    const markup = accessories.head.crown.svg, id = idOf(markup)!;
    setEdit(id, pix(["o"]));
    expect(current(markup)).toContain(`data-sprite="${id}"`);
    expect(current(markup)).toContain('viewBox="0 0 1 1"');
    setEdit(id);
    expect(current(markup)).toBe(markup);
  });
});
