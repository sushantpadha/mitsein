// Which Dish a set of ingredients makes, and what in the Pantry would make one. Pure.
import { cropOf } from "../content/crops";
import { countsAsFish, fishOf } from "../content/fish";
import { goodOf } from "../content/goods";
import { dishes, isDish, MYSTERY, type Dish, type DishKind, type Ingredient } from "../content/recipes";

/** How many go in the pot. */
export const POT_MIN = 2;
export const POT_MAX = 3;

/** Whether `kind` can go in the pot at all: no Dish, and no wool. */
export const cookable = (kind: string) => !isDish(kind) && !goodOf(kind)?.inedible;

const isGroup = (slot: Ingredient) => slot === "any-fish" || slot === "any-flower";
export const fits = (slot: Ingredient, kind: string) =>
  slot === "any-fish" ? countsAsFish(kind) : slot === "any-flower" ? !!cropOf(kind)?.flower : slot === kind;

/** `items` filling `slots`, one each with none left over, in the order of `slots`; else null. */
function fill<T>(slots: readonly Ingredient[], items: T[], kind: (x: T) => string): T[] | null {
  if (!slots.length) return [];
  // By position, not value: two carrots may be the same string.
  for (let i = 0; i < items.length; i++) {
    if (!fits(slots[0], kind(items[i]))) continue;
    const rest = fill(slots.slice(1), items.filter((_, j) => j !== i), kind);
    if (rest) return [items[i], ...rest];
  }
  return null;
}

const rows = () => Object.entries(dishes as Record<string, Dish>) as [DishKind, Dish][];
const groups = (d: Dish) => d.of!.filter(isGroup).length;

/** Every recipe these kinds are exactly. A test holds this to one at most. */
export const matching = (kinds: string[]): DishKind[] =>
  rows()
    .filter(([, d]) => d.of?.length === kinds.length && fill(d.of, kinds, (k) => k))
    .sort((a, b) => groups(a[1]) - groups(b[1]))
    .map(([k]) => k);

/** What cooking `kinds` makes, in any order. */
export const cooked = (kinds: string[]): DishKind => matching(kinds)[0] ?? MYSTERY;

/** The items to cook `kind` with, out of `pantry` (newest first): the oldest, and the smallest fish. Null if short. */
export function makeFrom<T extends { kind: string; size?: number }>(kind: DishKind, pantry: T[]): T[] | null {
  const of = (dishes[kind] as Dish).of;
  if (!of) return null;
  const spare = [...pantry].reverse().sort((a, b) => (a.size ?? 0) - (b.size ?? 0));
  // Named ingredients first, so a group never takes what one of them needs.
  return fill([...of].sort((a, b) => Number(isGroup(a)) - Number(isGroup(b))), spare, (x) => x.kind);
}

/**
 * Takes out of `chosen` what is no longer in `items`, and says whether it did. Not while my own cook is under way: what
 * it uses is gone from my view before the server has answered, and comes back if refused.
 */
export function prune(chosen: Set<string>, items: { id: string }[], busy: boolean): boolean {
  const gone = busy ? [] : [...chosen].filter((id) => !items.some((x) => x.id === id));
  for (const id of gone) chosen.delete(id);
  return gone.length > 0;
}

/** Whether something new went into the pot. */
export const dropped = (was: Set<string>, now: Set<string>) => [...now].some((id) => !was.has(id));

const slotName = (slot: Ingredient) => (slot === "any-fish" ? "Any fish" : slot === "any-flower" ? "Any flower" : (cropOf(slot)?.name ?? fishOf(slot)?.name ?? goodOf(slot)?.name ?? slot));
/** What goes into `kind`, in words: "Carrot ×2, Sunflower". */
export function goesIn(kind: DishKind): string {
  const of = (dishes[kind] as Dish).of;
  if (!of) return "Any other mix";
  return [...new Set(of)]
    .map((s) => {
      const n = of.filter((x) => x === s).length;
      return n > 1 ? `${slotName(s)} ×${n}` : slotName(s);
    })
    .join(", ");
}
