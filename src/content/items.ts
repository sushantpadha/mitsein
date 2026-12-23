// What a Pantry item is called and looks like. A fish has a size and a crop never does, which is what tells them apart,
// so neither can pose as the other; a later kind of item (a dish) is another line in `itemOf`.
import { produce, unknownItem } from "./crop-art";
import { cropOf, type CropKind } from "./crops";
import { fishOf, type FishKind } from "./fish";
import { fishArt } from "./fish-art";

export const itemOf = (kind: string, size?: number): { name: string; art: string } => {
  if (size !== undefined) {
    const f = fishOf(kind);
    return f ? { name: f.name, art: fishArt[kind as FishKind] } : { name: kind, art: unknownItem };
  }
  const crop = cropOf(kind);
  return crop ? { name: crop.name, art: produce[kind as CropKind] } : { name: kind, art: unknownItem };
};
