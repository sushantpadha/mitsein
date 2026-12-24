// The picture of each of the Farm's goods, as a crop's is in crop-art.ts.
import { pix } from "../assets";
import type { GoodKind } from "./goods";

const O = { o: "#2a1c12" };
export const goodsArt: Record<GoodKind, string> = {
  egg: pix(["...oooo...", "..owwwwo..", ".owWwwwwo.", ".owWwwwwo.", "owWwwwwwwo", "owwwwwwwwo", "owwwwwwwso", "osswwwwsso", ".osssssso.", "..oooooo.."], { ...O, w: "#f6dfc3", W: "#fffaf0", s: "#dcb891" }),
  milk: pix(["...oooo...", "...obbo...", "...oooo...", "..owwwwo..", ".owwwwwwo.", ".owWwwwso.", ".owWwwwso.", ".owWwwwso.", ".owwwwsso.", "..oooooo.."], { ...O, w: "#f7f4ee", W: "#fff", s: "#ccd6e2", b: "#6f9fd0" }),
  wool: pix(["...oooo...", "..owwwwoo.", ".owSwwSwwo", "owwwSSwwwo", "owSwwwwSwo", "owwSwwSwwo", "owwwSSwwwo", ".owwwwwwo.", "..oooooo.o", ".......oo."], { ...O, w: "#fbf5ea", S: "#d3c6b0" }),
};
