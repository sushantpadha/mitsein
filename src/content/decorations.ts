// The Decorations: pieces a Room can own and place anywhere in the Room, Garden or Farm. A kind starts with its slot
// ("rug-stripes" lies under people, "desk-duck" can also sit on a Desk), which is what the rules check for Desks.
// A new piece is a row here and its sprite in decor-art.ts.
export const slots = ["wall", "rug", "lamp", "garden", "desk"] as const;
export type Slot = (typeof slots)[number];

export interface Decoration {
  name: string;
  /** Only a festival gives it, or it is made of wool: never among the Merchant's three offers. */
  from?: "festival" | "wool";
  /** With `from: "wool"`: how much wool the Merchant asks for it, apart from its three offers. */
  wool?: number;
}

export const decorations: Record<string, Decoration> = {
  "wall-painting": { name: "Little landscape" },
  "wall-pennant": { name: "Pennant" },
  "wall-wreath": { name: "Flower wreath" },
  "wall-shelf": { name: "Shelf of jars" },
  "rug-stripes": { name: "Striped rug" },
  "rug-daisy": { name: "Daisy rug" },
  "rug-patch": { name: "Patchwork rug" },
  "lamp-lantern": { name: "Paper lantern" },
  "lamp-mushroom": { name: "Mushroom lamp" },
  "lamp-reading": { name: "Reading lamp" },
  "garden-gnome": { name: "Garden gnome" },
  "garden-birdbath": { name: "Birdbath" },
  "garden-pinwheel": { name: "Pinwheel" },
  "desk-cactus": { name: "Little cactus" },
  "desk-globe": { name: "Snow globe" },
  "desk-duck": { name: "Rubber duck" },
  "desk-yarn": { name: "Ball of yarn", from: "wool", wool: 1 },
  "wall-weaving": { name: "Woven hanging", from: "wool", wool: 2 },
  "rug-woolly": { name: "Woolly rug", from: "wool", wool: 2 },
  "rug-picnic": { name: "Picnic blanket", from: "festival" },
  "lamp-floating": { name: "Wishing lantern", from: "festival" },
  "garden-scarecrow": { name: "Scarecrow", from: "festival" },
  "desk-snowman": { name: "Tiny snowman", from: "festival" },
};

/** The row for `kind`; undefined for one from a newer version, which is kept but not drawn. */
export const decorationOf = (kind: string): Decoration | undefined => (Object.hasOwn(decorations, kind) ? decorations[kind] : undefined);
/** What kind of place takes `kind`. */
export const slotOf = (kind: string) => kind.slice(0, kind.indexOf("-")) as Slot;
/** What the Merchant may offer: everything but the festivals' keepsakes and what is made of wool. */
export const merchantKinds = () => Object.keys(decorations).filter((k) => !decorations[k].from);
/** What the Merchant makes of wool. */
export const woolKinds = () => Object.keys(decorations).filter((k) => decorations[k].from === "wool");
