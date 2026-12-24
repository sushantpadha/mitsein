// What a Pantry item is called and looks like. A fish has a size and a crop never does, which is what tells them apart,
// so neither can pose as the other; a Dish (content/recipes.ts) has a kind of its own, starting `dish-`,
// and what the animals give (content/goods.ts) shares no name with a crop.
import { produce, unknownItem } from "./crop-art";
import { cropOf, type CropKind } from "./crops";
import { fishOf, type FishKind } from "./fish";
import { fishArt } from "./fish-art";
import { goodOf, type GoodKind } from "./goods";
import { goodsArt } from "./goods-art";
import { dishOf, type DishKind } from "./recipes";
import { dishArt } from "./recipe-art";

export const itemOf = (kind: string, size?: number): { name: string; art: string } => {
  if (size !== undefined) {
    const f = fishOf(kind);
    return f ? { name: f.name, art: fishArt[kind as FishKind] } : { name: kind, art: unknownItem };
  }
  const dish = dishOf(kind);
  if (dish) return { name: dish.name, art: dishArt[kind as DishKind] };
  const good = goodOf(kind);
  if (good) return { name: good.name, art: goodsArt[kind as GoodKind] };
  const crop = cropOf(kind);
  return crop ? { name: crop.name, art: produce[kind as CropKind] } : { name: kind, art: unknownItem };
};
