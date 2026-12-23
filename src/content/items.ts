// What a Pantry item is called and looks like, by its kind. Crops are items under their own kind; a later kind of
// item (a fish, a dish) is another line in `itemOf`.
import { produce, unknownItem } from "./crop-art";
import { cropOf, type CropKind } from "./crops";

export const itemOf = (kind: string): { name: string; art: string } => {
  const crop = cropOf(kind);
  return crop ? { name: crop.name, art: produce[kind as CropKind] } : { name: kind, art: unknownItem };
};
