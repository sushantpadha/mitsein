// The eight Drinks a Mug can hold. They differ only in fill colour and temperature.

export const drinkKinds = ["coffee", "tea", "cocoa", "matcha", "lemonade", "berry-juice", "milk", "iced-tea"] as const;
export type DrinkKind = (typeof drinkKinds)[number];

export const drinkInfo: Record<DrinkKind, { label: string; hot: boolean; color: string }> = {
  coffee: { label: "coffee", hot: true, color: "#c9874f" },
  tea: { label: "tea", hot: true, color: "#b5651d" },
  cocoa: { label: "hot cocoa", hot: true, color: "#6b3e26" },
  matcha: { label: "matcha", hot: true, color: "#8fb35a" },
  lemonade: { label: "lemonade", hot: false, color: "#f2e05c" },
  "berry-juice": { label: "berry juice", hot: false, color: "#b0306a" },
  milk: { label: "cold milk", hot: false, color: "#ddd2bd" },
  "iced-tea": { label: "iced tea", hot: false, color: "#d99a3d" },
};

/** A missing or unknown Drink reads as coffee. */
export const drinkOf = (d: string | undefined): DrinkKind => (d && d in drinkInfo ? (d as DrinkKind) : "coffee");

/** The Drink choice's two groups, so temperature never rests on colour. */
export const drinkGroups: [string, DrinkKind[]][] = [
  ["Hot", drinkKinds.filter((d) => drinkInfo[d].hot)],
  ["Cold", drinkKinds.filter((d) => !drinkInfo[d].hot)],
];

/** "Cocoa" */
export const drinkName = (d: DrinkKind) => drinkInfo[d].label[0].toUpperCase() + drinkInfo[d].label.slice(1);
