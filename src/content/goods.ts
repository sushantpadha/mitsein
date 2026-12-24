// What the Farm's animals give, as Pantry items. Which animal gives which is in animals.ts, and the art in goods-art.ts.
export interface Good {
  name: string;
  /** Where to look, for the Collection. */
  hint: string;
  /** "Clover has ... for you." */
  some: string;
  /** "... min of Focus to ...". */
  next: string;
  /** Can't go in the cooking pot. */
  inedible?: true;
}
export const goods = {
  egg: { name: "Egg", some: "an egg", next: "the next egg", hint: "Left in a nest by someone with feathers." },
  milk: { name: "Milk", some: "milk", next: "more milk", hint: "Someone big and gentle at the Farm has plenty to share." },
  wool: { name: "Wool", some: "wool", next: "more wool", hint: "The fluffiest one at the Farm would like a trim.", inedible: true },
} satisfies Record<string, Good>;
export type GoodKind = keyof typeof goods;

/** Undefined for a kind this build doesn't know. */
export const goodOf = (kind: string): Good | undefined => (Object.hasOwn(goods, kind) ? (goods as Record<string, Good>)[kind] : undefined);
