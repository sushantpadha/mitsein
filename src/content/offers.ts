// What the Merchant asks for a piece, as a plain table: one to three Pantry items. A new ask is a row here. A row is
// on offer in a season only when every crop it names can be planted then. No two different wants of one row may take
// the same item ("carrot" beside "crop"), which a test checks.
import type { CropKind } from "./crops";
import type { GoodKind } from "./goods";

/** A crop, or what an animal gives, by kind; or any crop, any flower, any fish or any cooked Dish. */
export type Want = CropKind | GoodKind | "crop" | "flower" | "fish" | "dish";

export const asks: Want[][] = [
  ["carrot", "carrot"],
  ["tomato"],
  ["sunflower"],
  ["carrot", "tomato"],
  ["flower"],
  ["crop", "crop", "crop"],
  ["carrot", "carrot", "tomato"],
  ["fish"],
  ["fish", "fish"],
  ["fish", "crop"],
  ["fish", "flower", "carrot"],
  ["flower", "flower"],
  ["strawberry", "strawberry"],
  ["tulip", "carrot"],
  ["corn"],
  ["blueberry", "blueberry"],
  ["pumpkin"],
  ["grape", "grape"],
  ["snowdrop", "snowdrop"],
  ["leek", "tomato"],
  ["dish"],
  ["dish", "fish"],
];
