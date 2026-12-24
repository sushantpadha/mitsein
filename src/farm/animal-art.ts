// The animals, facing right and turned by CSS: young ones, grown ones, and a sheep with its wool grown back. Every hen,
// cow and sheep shares its kind's rows, and has its own coat. A grown one is the `size` its row in content/animals.ts gives.
import { pix } from "../assets";
import type { AnimalId, Species } from "../content/animals";

const O = { o: "#2a1c12", e: "#2a1c12" };

const hen = [
  "........rr..",
  ".......orro.",
  "......owwwo.",
  "oo....owewyy",
  "owo..oowwwr.",
  "owwooowwwwo.",
  "owwwwwwwwwo.",
  ".owwWWWwwwo.",
  ".owwWWWwwo..",
  "..owwwwwo...",
  "...ooooo....",
  "....y.y.....",
];
const chick = ["...ooo..", "..owwwo.", "..owewyy", ".oowwwo.", "owwWwwo.", ".owwwo..", "..ooo...", "..y.y..."];
const cow = [
  ".............oo.y....y.",
  ".............owoyoooyoo",
  "..............owwwwbbo.",
  ".oooooooooooooowwwwbbo.",
  "owwwwbbbbwwwwwowewwewo.",
  "oowwbbbbbbwwwwowwwwwwo.",
  "o.owbbbbbwwwwwopppppppo",
  "o.owwbbbwwwwwwopnppnpo.",
  "b.owwwwwwwwbbwwooooooo.",
  "..owwwwwwwbbbbwwwo.....",
  "..owwwwwwwwbbwwwwo.....",
  "..oWWWWwwwwwwwWWWo.....",
  "..owwooppooooowwo......",
  "..owwo.oo...owwo.......",
  "..owwo......owwo.......",
  "..oddo......oddo.......",
  "..oooo......oooo.......",
];
const calf = [
  "........oo...oo.",
  "........owoooowo",
  ".........owwbbo.",
  ".oooooooowwwbbo.",
  "owwbbbwwowewweo.",
  "oowbbbwwowwwwwo.",
  "o.owbbwwoppppppo",
  "..owwwwwopnppno.",
  "..owwwwbwooooo..",
  "..oWwwbbwWo.....",
  "..owoooowwo.....",
  "..odo..oddo.....",
  "..ooo..oooo.....",
];
const woolly = [
  "...oooo..oooo.......",
  "..owwwwoowwwwooooo..",
  ".owwWwwwwwwWwowwwwo.",
  "owwwwwwWwwwwwwwwwwo.",
  "owWwwwwwwwWwwowwwwoo",
  "owwwwWwwwwwwwffffffo",
  ".owwwwwwWwwwofeffefo",
  "owwWwwwwwwwwoffffffo",
  "owwwwwWwwWwwwofnnfo.",
  ".owwwwwwwwwwwwoooo..",
  "..owwWwwwWwwwwo.....",
  "...oooooooooooo.....",
  "....ofo...ofo.......",
  "....ooo...ooo.......",
];
const shorn = [
  "....................",
  ".............ooooo..",
  "............owwwwo..",
  "..ooooooooooowwwwo..",
  ".owwwwwwwwwwowwwwoo.",
  ".owwwwwwwwwwffffffo.",
  ".owwwwwwwwwofeffefo.",
  ".owwwwwwwwwoffffffo.",
  ".owwwwwwwwwwofnnfo..",
  "..owWWwwwWWwwoooo...",
  "...ooooooooooo......",
  "....ofo...ofo.......",
  "....ofo...ofo.......",
  "....ooo...ooo.......",
];
const lamb = [
  "..........ooo.",
  "..ooo.ooooowwo",
  ".owwwowwwowwwo",
  "owwwwwwwwffffo",
  "owwWwwwwofeefo",
  ".owwwwWwoffffo",
  "owwwWwwwwofno.",
  ".owwwwwwwwoo..",
  "..oooooooo....",
  "...ofo.ofo....",
  "...ooo.ooo....",
];

type Coat = Record<string, string>;
const coats: Record<AnimalId, Coat> = {
  "hen-1": { w: "#c9743f", W: "#a1552c", r: "#c9443d", y: "#f0b23c" },
  "hen-2": { w: "#fbf5ef", W: "#d9cdbd", r: "#c9443d", y: "#f0b23c" },
  "hen-3": { w: "#7b7f8f", W: "#5b5f70", r: "#c9443d", y: "#f0b23c" },
  "cow-1": { w: "#fbf5ef", W: "#d9cdbd", b: "#4a3a3a", p: "#f2aab0", n: "#b8636e", y: "#e3cfa0", d: "#6a5648" },
  "cow-2": { w: "#c98a55", W: "#a56c3d", b: "#f3e4cb", p: "#f2c3b0", n: "#a35f4d", y: "#e3cfa0", d: "#5b3d28" },
  "sheep-1": { w: "#fdf8ec", W: "#e0d6c0", f: "#5d4d4d", n: "#e6a0a6", e: "#fff" },
  "sheep-2": { w: "#cdbfae", W: "#ab9b88", f: "#f0dcc4", n: "#c9737c" },
};
const kinds: Record<Species, { young: string[]; grown: string[]; full: string[] }> = {
  hen: { young: chick, grown: hen, full: hen },
  cow: { young: calf, grown: cow, full: cow },
  sheep: { young: lamb, grown: shorn, full: woolly },
};
/** Chicks are yellow whatever they grow into. */
const down: Coat = { w: "#f7d560", W: "#e0b23c", y: "#e8893a" };

/** "full" is with its wool grown back; any other grown one looks the same ready or not. */
export type Look = "young" | "grown" | "full";
export const lookOf = (a: { young: boolean; ready: boolean }): Look => (a.young ? "young" : a.ready ? "full" : "grown");
export function animalArt(id: AnimalId, species: Species, look: Look) {
  return pix(kinds[species][look], { ...O, ...coats[id], ...(species === "hen" && look === "young" && down) });
}

/** A straw nest, with the egg the hen has left; and a pail of milk. They wait by an animal that is ready. */
export const nest = pix(["....oo....", "...oWwo...", "...owwo...", "yYywwwwyYy", "YyYyyYyyYy", ".YyYyYyYy."], { o: "#a8845f", w: "#fdf3e0", W: "#fff", y: "#e6bd55", Y: "#b9852f" });
export const pail = pix(["..oooo..", ".o....o.", "oooooooo", "owwwwwwo", "osSSSSso", ".osSSso.", ".osSSso.", "..oooo.."], { o: "#4a5568", w: "#fff", s: "#c4d0dc", S: "#9fb0c0" });
export const heart = pix([".rr.rr.", "rwrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."], { r: "#e5484d", w: "#ffc4cc" });
export const ball = pix([".ooo.", "orwro", "owrwo", "orwro", ".ooo."], { o: "#2a1c12", r: "#e5484d", w: "#fbf5ef" });
