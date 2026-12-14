// The eight Drinks a Mug can hold. They differ only in fill colour and temperature.

export const drinkKinds = ["coffee", "tea", "cocoa", "matcha", "lemonade", "berry-juice", "milk", "iced-tea"] as const;
export type DrinkKind = (typeof drinkKinds)[number];

export const drinkInfo: Record<DrinkKind, { label: string; hot: boolean; color: string }> = {
  coffee: { label: "coffee", hot: true, color: "#c9874f" },
  tea: { label: "tea", hot: true, color: "#b5651d" },
  cocoa: { label: "cocoa", hot: true, color: "#6b3e26" },
  matcha: { label: "matcha", hot: true, color: "#8fb35a" },
  lemonade: { label: "lemonade", hot: false, color: "#f2e05c" },
  "berry-juice": { label: "berry juice", hot: false, color: "#b0306a" },
  milk: { label: "milk", hot: false, color: "#f4f1ea" },
  "iced-tea": { label: "iced tea", hot: false, color: "#d99a3d" },
};

/** A missing or unknown Drink reads as coffee. */
export const drinkOf = (d: string | undefined): DrinkKind => (d && d in drinkInfo ? (d as DrinkKind) : "coffee");

/** "Cocoa" */
export const drinkName = (d: DrinkKind) => drinkInfo[d].label[0].toUpperCase() + drinkInfo[d].label.slice(1);

/** "Cocoa, hot": a picker button's text, so temperature never rests on colour. */
export const drinkOption = (d: DrinkKind) => `${drinkName(d)}, ${drinkInfo[d].hot ? "hot" : "cold"}`;
