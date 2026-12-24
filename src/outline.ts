// The outline rule, as pure functions: what an outline cell is, how a scenic sprite draws one thin, and how to read a
// drawn sprite's edge back. See docs/ui-polish.md, "Outlines".

/** Scenery's outline: one grey for every sprite and CSS box, readable on day grass, snow, dark and light walls. */
export const THIN = "#6b6672";
/** The near-black every bold outline is drawn in. */
export const INK = "#1d1a2b";

/** Near-black: every channel at or under 0x50. */
export const isDark = (color: string | undefined) => !!color && /^#[0-9a-f]{6}$/i.test(color) && [1, 3, 5].every((i) => parseInt(color.slice(i, i + 2), 16) <= 0x50);

const N4 = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;
const D4 = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const;

/** The cells (as "x,y") reached from outside the grid through cells that `through` lets pass, 4-connected. */
export function reach(w: number, h: number, through: (x: number, y: number) => boolean): Set<string> {
  const seen = new Set<string>(), todo: [number, number][] = [];
  const add = (x: number, y: number) => {
    const edge = x < -1 || y < -1 || x > w || y > h;
    if (edge || seen.has(`${x},${y}`) || (x >= 0 && y >= 0 && x < w && y < h && !through(x, y))) return;
    seen.add(`${x},${y}`);
    todo.push([x, y]);
  };
  add(-1, -1);
  while (todo.length) {
    const [x, y] = todo.pop()!;
    for (const [dx, dy] of N4) add(x + dx, y + dy);
  }
  return seen;
}

/** The rects of `rows` drawn the scenic way: every outer `o` cell is half a pixel along the sides that touch the picture, in `THIN`. */
export function thinRects(rows: string[], solid: (c: string) => boolean): string {
  const w = Math.max(...rows.map((r) => r.length)), h = rows.length;
  const at = (x: number, y: number) => rows[y]?.[x] ?? ".";
  const clear = (x: number, y: number) => !solid(at(x, y));
  const outer = reach(w, h, (x, y) => clear(x, y) || at(x, y) === "o");
  const filled = (x: number, y: number) => solid(at(x, y)) && at(x, y) !== "o";
  const rect = (x: number, y: number, rw: number, rh: number) => `<rect x="${x}" y="${y}" width="${rw}" height="${rh}" fill="${THIN}"/>`;
  let out = "";
  rows.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c !== "o" || !solid(c)) return;
      const strips: string[] = [];
      if (outer.has(`${x},${y}`)) {
        if (filled(x, y - 1)) strips.push(rect(x, y, 1, 0.5));
        if (filled(x, y + 1)) strips.push(rect(x, y + 0.5, 1, 0.5));
        if (filled(x - 1, y)) strips.push(rect(x, y, 0.5, 1));
        if (filled(x + 1, y)) strips.push(rect(x + 0.5, y, 0.5, 1));
        for (const [dx, dy] of D4) if (filled(x + dx, y + dy)) strips.push(rect(x + (dx > 0 ? 0.5 : 0), y + (dy > 0 ? 0.5 : 0), 0.5, 0.5));
      }
      // Inside the drawing, or a lone line (an antenna), it stays a whole pixel.
      out += strips.length ? strips.join("") : rect(x, y, 1, 1);
    }),
  );
  return out;
}

/** Whether `rows` has an outer outline cell in a near-black `o`: the bold look. */
export function hasBoldEdge(rows: string[], solid: (c: string) => boolean, o: string | undefined) {
  if (!isDark(o)) return false;
  const w = Math.max(...rows.map((r) => r.length));
  const outer = reach(w, rows.length, (x, y) => !solid(rows[y]?.[x] ?? ".") || rows[y][x] === "o");
  return rows.some((r, y) => [...r].some((c, x) => c === "o" && outer.has(`${x},${y}`)));
}

/** A drawn sprite's cells, read back from its markup: the fill of each and whether it is a whole pixel. */
export function cellsOf(markup: string) {
  const cells = new Map<string, { fill: string; whole: boolean }[]>();
  for (const m of markup.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" fill="([^"]+)"/g)) {
    const key = `${Math.floor(+m[1])},${Math.floor(+m[2])}`;
    cells.set(key, [...(cells.get(key) ?? []), { fill: m[5], whole: +m[3] === 1 && +m[4] === 1 }]);
  }
  const [, w, h] = markup.match(/viewBox="0 0 (\d+) (\d+)"/)!.map(Number);
  return { cells, w, h };
}

/** The silhouette's cells in a drawn sprite: filled cells with an empty one, or the edge, beside them (4-connected, from outside). */
export function silhouette(markup: string) {
  const { cells, w, h } = cellsOf(markup);
  const outside = reach(w, h, (x, y) => !cells.has(`${x},${y}`));
  const edge = [...cells.keys()].filter((k) => {
    const [x, y] = k.split(",").map(Number);
    return N4.some(([dx, dy]) => outside.has(`${x + dx},${y + dy}`));
  });
  return edge.map((k) => ({ at: k, rects: cells.get(k)! }));
}

/** Whether a silhouette cell is a whole pixel of near-black. */
export const isBold = (c: { rects: { fill: string; whole: boolean }[] }) => c.rects.length === 1 && c.rects[0].whole && isDark(c.rects[0].fill);
