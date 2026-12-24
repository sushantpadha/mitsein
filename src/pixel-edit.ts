// The pixel painter's editing, undo, naming and printing. Pure; only the dev editor imports it.
import type { Sprite } from "./sprites";

export type Cell = readonly [number, number];
export type Side = "top" | "bottom" | "left" | "right";

export const widthOf = (s: Sprite) => Math.max(1, ...s.rows.map((r) => r.length));
const padded = (s: Sprite) => {
  const w = widthOf(s);
  return s.rows.map((r) => r.padEnd(w, "."));
};

/** Sets each cell to `letter` ("." erases). Cells outside the sprite are ignored. */
export function paint(s: Sprite, cells: readonly Cell[], letter: string): Sprite {
  const rows = padded(s).map((r) => [...r]);
  for (const [x, y] of cells) if (rows[y]?.[x] !== undefined) rows[y][x] = letter;
  return { ...s, rows: rows.map((r) => r.join("")) };
}

/** Every cell from `a` to `b`, so a fast drag leaves no gaps. */
export function line([x0, y0]: Cell, [x1, y1]: Cell): Cell[] {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  return Array.from({ length: n + 1 }, (_, i) => [Math.round(x0 + ((x1 - x0) * i) / (n || 1)), Math.round(y0 + ((y1 - y0) * i) / (n || 1))] as const);
}

/** Adds (`by` 1) or removes (-1) a row or column on one side. A sprite stays at least 1x1. */
export function resize(s: Sprite, side: Side, by: 1 | -1): Sprite {
  let rows = padded(s);
  if (by < 0 && (side === "top" || side === "bottom" ? rows.length : widthOf(s)) <= 1) return s;
  const blank = ".".repeat(widthOf(s));
  if (side === "top") rows = by > 0 ? [blank, ...rows] : rows.slice(1);
  else if (side === "bottom") rows = by > 0 ? [...rows, blank] : rows.slice(0, -1);
  else if (side === "left") rows = rows.map((r) => (by > 0 ? `.${r}` : r.slice(1)));
  else rows = rows.map((r) => (by > 0 ? `${r}.` : r.slice(0, -1)));
  return { ...s, rows };
}

export const setColor = (s: Sprite, letter: string, color: string): Sprite => ({ ...s, colors: { ...s.colors, [letter]: color } });

/** A new palette colour under the first letter that neither palette nor rows use. */
export function addColor(s: Sprite, shared: Record<string, string>, color: string): { sprite: Sprite; letter: string } {
  const used = new Set([...Object.keys(shared), ...Object.keys(s.colors), ...s.rows.join("")]);
  const letter = [..."acdefghijklmnqrstuvxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"].find((c) => !used.has(c));
  return letter ? { sprite: setColor(s, letter, color), letter } : { sprite: s, letter: "." };
}

export const same = (a: Sprite, b: Sprite) => JSON.stringify([a.rows, a.colors]) === JSON.stringify([b.rows, b.colors]);

export interface History {
  past: Sprite[];
  now: Sprite;
  future: Sprite[];
}
export const start = (now: Sprite): History => ({ past: [], now, future: [] });
/** One undo step (a whole drag stroke is committed once). */
export const commit = (h: History, next: Sprite): History => (same(h.now, next) ? h : { past: [...h.past, h.now], now: next, future: [] });
export const undo = (h: History): History => (h.past.length ? { past: h.past.slice(0, -1), now: h.past.at(-1)!, future: [h.now, ...h.future] } : h);
export const redo = (h: History): History => (h.future.length ? { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1) } : h);

/** The `pix()` call (`scenic()` for scenery) that draws `s`, as src/assets.ts writes it. */
export function printSprite(s: Sprite) {
  const colors = Object.entries(s.colors).map(([k, v]) => `${k}: ${JSON.stringify(v)}`);
  return `${s.scenic ? "scenic" : "pix"}([\n${s.rows.map((r) => `  ${JSON.stringify(r)},\n`).join("")}]${colors.length ? `, { ${colors.join(", ")} }` : ""})`;
}

export interface Named {
  id: number;
  /** Where it lives in code: the export, then the keys down to it, as "accessories.head.crown". */
  name: string;
  file: string;
  /** Other names for the same picture. */
  also: string[];
}

/**
 * Names every sprite reachable from the modules' exports. A key that only holds the art (`svg`, `icon`) is
 * left out. The first name found wins, so put modules that own their art first.
 */
export function nameSprites(modules: [file: string, exports: object][], idOf: (markup: string) => number | undefined): Map<string, Named> {
  const byId = new Map<number, Named>(), byName = new Map<string, Named>();
  const walk = (v: unknown, path: string[], file: string) => {
    if (typeof v === "string") {
      const id = idOf(v);
      if (!id) return;
      let name = path.join(".");
      if (byName.has(name) && byName.get(name)!.id !== id) name = `${file}:${name}`;
      const known = byId.get(id);
      if (known) {
        if (known.name !== name && !known.also.includes(name)) known.also.push(name);
        return;
      }
      const named = { id, name, file, also: [] };
      byId.set(id, named);
      byName.set(name, named);
    } else if (v && typeof v === "object") {
      for (const [k, child] of Object.entries(v)) walk(child, k === "svg" || k === "icon" ? path : [...path, k], file);
    }
  };
  for (const [file, exports] of modules) walk({ ...exports }, [], file);
  return byName;
}
