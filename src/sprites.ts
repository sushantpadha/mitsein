// Dev-only: what pix() drew, under an id stamped on its markup, so the pixel painter (`?edit`) can draw it
// again from edited rows. Every use is behind `import.meta.env.DEV`, so production builds carry none of it.

export interface Sprite {
  rows: string[];
  /** The sprite's own palette letters, over the shared ones. */
  colors: Record<string, string>;
  /** Drawn with `scenic()`: a thin grey outline. */
  scenic?: boolean;
}

const ids = new Map<string, number>();
const made = new Map<number, { sprite: Sprite; markup: string; site: string }>();
const edits = new Map<number, string>();
const byCode = new WeakSet<string[]>();

/** Marks rows that a function works out pixel by pixel: the painter leaves them alone. */
export const drawn = (rows: string[]) => {
  if (import.meta.env.DEV) byCode.add(rows);
  return rows;
};

const tag = (markup: string, id: number) => markup.replace("<svg ", `<svg data-sprite="${id}" `);
export const idOf = (markup: string) => Number(markup.match(/ data-sprite="(\d+)"/)?.[1]) || undefined;

/** pix()'s or scenic()'s markup, tagged. The same picture drawn twice is one sprite. */
export function record(markup: string, rows: string[], colors: Record<string, string>, scenic = false) {
  if (byCode.has(rows)) return markup;
  let id = ids.get(markup);
  if (!id) {
    ids.set(markup, (id = ids.size + 1));
    // Where pix() was called from (past this function and pix): one call in a loop draws several sprites.
    const site = new Error().stack?.split("\n").filter((l) => /:\d+:\d+/.test(l))[2] ?? String(id);
    made.set(id, { sprite: { rows: [...rows], colors: { ...colors }, ...(scenic && { scenic }) }, markup: tag(markup, id), site });
  }
  return made.get(id)!.markup;
}

export const original = (id: number) => made.get(id)!;
/** `markup` as it is now: its sprite's edit, if it has one. */
export const current = (markup: string) => (edits.size && edits.get(idOf(markup)!)) || markup;
/** Draws sprite `id` as `markup` from now on; without it, as the code has it. */
export function setEdit(id: number, markup?: string) {
  if (markup) edits.set(id, tag(markup, id));
  else edits.delete(id);
}
