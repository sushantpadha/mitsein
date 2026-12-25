// The Couch closeness as drawn, over the sitters: paws meeting, two heads tipped together under a heart, or one blanket
// across the lot. The leaning itself is `data-lean` on each Character (close.css).
import "./close.css";
import type { CuddleKind } from "./couch";
import { characterZ, floorZ } from "./desk-layout";
import { h, svg } from "./dom";
import { scenic } from "./assets";

type Pt = { x: number; y: number };

export interface Sitter {
  /** Its Character's top-left, and the colour of its paws. */
  at: Pt;
  tint: string;
}

/** Two paws meeting, each in its owner's colour. */
const paws = (left: string, right: string) => scenic([".oooooo.", "oaaoobbo", "oaaaabbo", ".oooooo."], { a: left, b: right });

const heart = scenic([".rr.rr.", "rwrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."], { r: "#e05a6a", w: "#ffd9d9" });

/** A checked blanket `w` wide with a fringe. */
function blanket(w: number) {
  const row = (cell: (x: number) => string) => Array.from({ length: w }, (_, x) => cell(x)).join("");
  const edge = (x: number) => x === 0 || x === w - 1;
  const check = (odd: number) => row((x) => (edge(x) ? "o" : ((x >> 1) + odd) % 2 ? "c" : "r"));
  return scenic([row(() => "o"), row((x) => (edge(x) ? "o" : "c")), check(0), check(0), check(1), check(1), row((x) => (x % 2 ? "o" : "."))], { o: "#4a2230", r: "#c4525a", c: "#f0d9b5" });
}

/** What is drawn for `kind` over `sitters`, left to right. */
export function cuddleEls(kind: CuddleKind, sitters: readonly Sitter[]): HTMLElement[] {
  const at = (art: string, cls: string, x: number, y: number, z: number) =>
    h("i", { class: `cuddle ${cls}`, "aria-hidden": "true", style: { left: `${x}px`, top: `${y}px`, zIndex: String(z) } }, svg(art));
  const first = sitters[0], last = sitters[sitters.length - 1];
  const z = Math.max(...sitters.map((s) => characterZ(s.at))) + 1;
  if (kind === "blanket") {
    const x = first.at.x, w = last.at.x + 16 - x;
    return [at(blanket(w), "cuddle-blanket", x, first.at.y + 10, z)];
  }
  const between = sitters.slice(1).map((b, i) => {
    const a = sitters[i], mid = Math.round((a.at.x + b.at.x) / 2) + 8;
    return { a, b, mid, y: a.at.y };
  });
  if (kind === "hands") return between.map(({ a, b, mid, y }) => at(paws(a.tint, b.tint), "cuddle-hands", mid - 4, y + 10, z));
  return between.map(({ mid, y }) => at(heart, "cuddle-heart", mid - 3, y - 8, floorZ(y + 24)));
}
