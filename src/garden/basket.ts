// The welcome basket a new Room starts with (#125). Written with the Room and never after: the rules allow a gift, and a
// Plot's `focus` below nothing, only while the Room is being created.
import { crops, type CropKind } from "../content/crops";
import { serverTimestamp } from "../store";

/** `short` is the minutes of Focus the planted crop still needs. database.rules.json holds `focus` to what these need. */
export const basket = { pantry: { carrot: 3, tomato: 2 }, plot: 0, kind: "sunflower" as CropKind, short: 30 };

/** The basket's part of a new Room, planted by `by`. `newId` makes a Pantry id. */
export function basketFor(by: string, newId: () => string) {
  const items = Object.entries(basket.pantry).flatMap(([kind, n]) => Array.from({ length: n }, () => [newId(), { kind, by, at: serverTimestamp(), gift: true }]));
  return {
    pantry: Object.fromEntries(items),
    plots: { [basket.plot]: { id: newId(), kind: basket.kind, by, at: serverTimestamp(), focus: basket.short - crops[basket.kind].minutes } },
  };
}
