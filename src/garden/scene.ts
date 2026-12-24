// Draws the Garden under the Characters: sky, house wall and fence, lawn and path by season, the empty Plots, the
// Pond, the Campfire and the Mailbox, with the weather over it all. Its own chunk: import it with `import()`.
// The Door is in room-scene.ts. A new prop is a sprite in garden-art.ts and a line in `draw`.
// Over them, the six Plots as buttons with their crops, and the little effects of what is done to them.
import { pix, furniture, spriteSize } from "../assets";
import { fishArt } from "../content/fish-art";
import { fishOf, type FishKind } from "../content/fish";
import { produce, stages, unknownItem } from "../content/crop-art";
import { floorZ, ROOM_H, ROOM_W } from "../desk-layout";
import { INK } from "../outline";
import { h, svg } from "../dom";
import type { Season } from "../content/weather";
import type { SoundId } from "../sound-policy";
import type { MemberView, RoomView } from "../view-model";
import { weatherSlot } from "../weather-view";
import { register, type Pt, type SceneId } from "../layout-registry";
import { bobber, bushes, flames, flowers, houseWindow, lilypad, mailFlag, reeds, pot, splash, treeline, trees, tufts } from "./garden-art";
import { choresBetween, type Chore } from "./chores";
import { plotName, STAGES } from "./growth";
import { festivalSpot } from "./festival-scene";
import { merchantSpot } from "./merchant-scene";
import { namer, signText } from "./names";
import { BUSH, CAMPFIRE, DECOR, FISHING_FACES, FISHING_SPOTS, MAILBOX, PANTRY, plotBox, PLOTS, POND, SIGN, TREE } from "./layout";

export interface GardenHandlers {
  /** A Plot, the Pantry's crate, the Mailbox, the Merchant, the festival, the Pond or its sign, or the Campfire was pressed. */
  use(id: `plot-${number}` | "pantry" | "mailbox" | "merchant" | "festival" | "pond" | "sign" | "campfire"): void;
  /** A lantern was pressed: whose wish it is. */
  lantern(uid: string): void;
  /** Plays `uid`'s working motion toward `x` in `scene` once their Character has walked there, then calls `then`; `sound` is heard with it. */
  chore(uid: string | undefined, scene: SceneId, x: number, then: () => void, sound?: SoundId): void;
}

export interface Garden {
  /** To go into the scene; each is marked as the Garden's. */
  els: HTMLElement[];
  update(view: RoomView): void;
  /** Draws `m`'s rod, line and catch, or a cook's spoon, into `rod`, a box over their Character. */
  angler(rod: HTMLElement, m: MemberView): void;
}

/** Where the lawn starts, under the house wall and fence. */
export const LINE = 38;

// The scenery's positions: the house with its doorstep, its window, the fence with the hedge behind it, the far trees,
// the path's strips and stones, and what grows on the lawn.
const HOUSE: Pt = { x: 0, y: 2 };
const GARDEN_WINDOW: Pt = { x: 30, y: 20 };
const FENCE: Pt = { x: 44, y: 27 };
const TREELINE: Pt = { x: 44, y: 17 };
const PATHS = [
  { x: 14, y: 39, w: 14, h: 15 }, { x: 16, y: 46, w: 92, h: 10 }, { x: 96, y: 50, w: 12, h: 62 }, { x: 40, y: 112, w: 66, h: 7 }, { x: 101, y: 39, w: 12, h: 13 },
];
const points = (...list: [number, number][]) => list.map(([x, y]) => ({ x, y }));
const STONES = points([20, 42], [19, 49], [30, 50], [44, 49], [58, 51], [73, 50], [88, 49], [101, 56], [100, 68], [103, 80], [99, 92], [101, 104], [88, 114], [72, 115], [55, 114], [44, 115]);
const FLOWERS = points([4, 56], [9, 62], [3, 74], [110, 41], [116, 44], [164, 90], [157, 98], [30, 130], [112, 134], [106, 138], [52, 140], [60, 41], [4, 114]);
const TUFTS = points([34, 60], [6, 88], [108, 96], [160, 74], [86, 122], [36, 108], [120, 140], [150, 134], [70, 136], [10, 68]);

if (import.meta.env.DEV) {
  /** One handle that moves everything drawn under `el`. */
  const point = (name: string, v: Pt, el: string, size: [number, number], code: (p: Pt) => string, group?: string) =>
    register<Pt>({
      type: "point", name, file: "src/garden/scene.ts", scene: "garden", anchor: "topleft", layer: "furniture", el, size, group,
      get: () => v,
      set: (p) => void Object.assign(v, p),
      code,
    });
  const decl = (name: string) => (p: Pt) => `const ${name}: Pt = { x: ${p.x}, y: ${p.y} };`;
  point("HOUSE", HOUSE, "house", [30, 10], decl("HOUSE"));
  point("GARDEN_WINDOW", GARDEN_WINDOW, "house window", [12, 10], decl("GARDEN_WINDOW"));
  point("FENCE", FENCE, "fence", [20, 13], decl("FENCE"));
  point("TREELINE", TREELINE, "treeline", [20, 10], decl("TREELINE"));
  PATHS.forEach((r, i) => point(`PATH_${i + 1}`, r, `path ${i + 1}`, [r.w, r.h], () => `  { x: ${r.x}, y: ${r.y}, w: ${r.w}, h: ${r.h} },`, "PATHS"));
  for (const [group, one, list] of [["STONES", "stone", STONES], ["FLOWERS", "flowers", FLOWERS], ["TUFTS", "tuft", TUFTS]] as const)
    list.forEach((p, i) => point(`${group}_${i + 1}`, p, `${one} ${i + 1}`, [6, 5], () => `  [${p.x}, ${p.y}], // ${i + 1}`, group));
}

export const looks: Record<Season, { sky: string; grass: string; speck: [string, string]; path: string; stone: string; soil: [string, string, string] }> = {
  spring: { sky: "linear-gradient(#8ecdf0,#d9f1f7)", grass: "#86bb55", speck: ["#79ad4b", "#98ca63"], path: "#d8bd8c", stone: "#c4a576", soil: ["#a2804f", "#8f6e43", "#87985a"] },
  summer: { sky: "linear-gradient(#6fbdee,#c4e8f8)", grass: "#72a843", speck: ["#66993b", "#83b84e"], path: "#dcc08a", stone: "#c7a872", soil: ["#9a7a4a", "#87683e", "#7a8b45"] },
  autumn: { sky: "linear-gradient(#f2c28e,#f8e2bd)", grass: "#b39a4a", speck: ["#a48a3f", "#c4ab57"], path: "#d3b184", stone: "#ba976b", soil: ["#94703f", "#7f5e36", "#a38845"] },
  winter: { sky: "linear-gradient(#aebfdc,#e3eaf5)", grass: "#e8eef7", speck: ["#d5dfee", "#ffffff"], path: "#c9c4c6", stone: "#aaa7b0", soil: ["#b3a9a6", "#9e9493", "#cfd2da"] },
};

/** A Plot's soil, a pixel bigger than its box all round: earth `s`, furrow `f`, and `e` where it wears into the grass. */
const EARTH = [
  "..ee.eeeee..eee...",
  ".esssssssssssssee.",
  "essssssssssssssse.",
  ".effffffffffffffse",
  "esssssssssssssssse",
  "essssssssssssssse.",
  ".sfffffffffffffffe",
  "essssssssssssssss.",
  "esssssssssssssssse",
  ".efffffffffffffff.",
  "essssssssssssssse.",
  "esssssssssssssssse",
  ".eessssssssssssee.",
  "...eee.eeee.eee...",
];
const soil = Object.fromEntries(
  Object.entries(looks).map(([season, { soil: [s, f, e] }]) => [season, [EARTH, EARTH.map((r) => [...r].reverse().join(""))].map((rows) => pix(rows, { s, f, e }))]),
) as Record<Season, string[]>;

export const box = (x: number, y: number, w: number, hh: number, style: Partial<CSSStyleDeclaration> = {}) =>
  h("div", { class: "bg", style: { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${hh}px`, ...style } });
export const sprite = (markup: string, x: number, y: number, z?: number) => {
  const el = h("span", { class: "prop", style: { left: `${x}px`, top: `${y}px`, ...(z !== undefined && { zIndex: String(z) }) } });
  el.append(svg(markup));
  return el;
};
/** A sprite standing with its feet (bottom-centre) at x, y. */
export const stand = (markup: string, x: number, y: number) => {
  const { w, h: hh } = spriteSize(markup);
  return sprite(markup, Math.round(x - w / 2), y - hh, floorZ(y));
};
export const named = (el: HTMLElement, name: string) => ((el.dataset.name = name), el);

function draw(season: Season): HTMLElement[] {
  const look = looks[season], snow = season === "winter";
  const cap = (name: string, x: number, y: number, w: number) => (snow ? [named(box(x, y, w, 2, { background: "#fff", borderRadius: "2px" }), name)] : []);

  // Ground: two offset speckles over the grass, then the worn path from the Door down and across to the Pond and lawn.
  const ground = box(0, LINE, ROOM_W, ROOM_H - LINE, {
    background: `radial-gradient(circle,${look.speck[0]} 1px,transparent 1.3px) 0 0/11px 9px, radial-gradient(circle,${look.speck[1]} .8px,transparent 1.1px) 5px 4px/13px 11px, ${look.grass}`,
  });
  const paths = PATHS.map((r, i) => named(box(r.x, r.y, r.w, r.h, { background: look.path, borderRadius: "4px", boxShadow: `0 0 0 1px ${look.stone}` }), `path ${i + 1}`));
  const stones = STONES.map((p, i) => named(box(p.x, p.y, 5, 3, { background: look.stone, borderRadius: "50%" }), `stone ${i + 1}`));

  // Behind the lawn: the sky, far trees, the house on the left and a picket fence to the right of it.
  const sky = box(0, 0, ROOM_W, LINE, { background: look.sky });
  const far = [2, 12, 24, 33, 46, 55, 68, 78, 91, 100, 113, 123].map((x, i) => named(sprite(treeline[season], TREELINE.x + x - 2, TREELINE.y + ((i * 5) % 7)), "treeline"));
  const { x: fx, y: fy } = FENCE, wide = ROOM_W - fx;
  const fence = [
    box(fx, fy + 2, wide, LINE - 29, { background: snow ? "#56766a" : season === "autumn" ? "#8a4a2a" : "#3d7038" }),
    ...[3, 8].map((dy) => box(fx, fy + dy, wide, 2, { background: "#8a5f42" })),
    ...Array.from({ length: 17 }, (_, i) => fx + 3 + i * 8).flatMap((x) => [
      box(x, fy, 3, 13, { background: "#c99a68", borderRadius: "1px 1px 0 0", boxShadow: "1px 0 0 #7c5236" }),
      ...cap("fence", x - 1, fy - 1, 5),
    ]),
  ].map((el) => named(el, "fence"));
  const { x: hx, y: hy } = HOUSE;
  const house = [
    box(hx, hy + 11, 45, LINE - 11, { background: "repeating-linear-gradient(#ecd6ae 0 4px,#dfc498 4px 5px)", borderRight: "2px solid #8a5a3a" }),
    box(hx, hy, 49, 13, {
      background: snow ? "repeating-linear-gradient(#f4f8ff 0 3px,#d3dfee 3px 4px)" : "repeating-linear-gradient(90deg,transparent 0 5px,#0002 5px 6px), repeating-linear-gradient(#b8524a 0 3px,#8f3a39 3px 4px)",
      clipPath: "polygon(0 0,88% 0,100% 100%,0 100%)",
    }),
    box(hx, hy + 12, 49, 2, { background: snow ? "#fff" : "#6f2f33" }),
    box(hx + 12, hy + 38, 17, 3, { background: "#a98f6d", borderRadius: "1px" }),
  ].map((el) => named(el, "house"));
  const pane = named(sprite(houseWindow, GARDEN_WINDOW.x, GARDEN_WINDOW.y), "house window");

  // The Plots: turned soil with furrows, worn into the lawn: ragged edges, no frame. Empty until something is planted.
  const plots = PLOTS.map((p, i) => {
    const b = plotBox(p);
    return named(sprite(soil[season][i % 2], b.x0 - 1, b.y0 - 1), `plot ${i + 1}`);
  });

  // The Pond: a stony bank, water, and a lighter shallow; iced at the edges in winter.
  const pond = box(POND.x, POND.y, POND.w, POND.h, {
    borderRadius: "46% 50% 48% 44%",
    background: snow
      ? "radial-gradient(ellipse at 40% 40%,#dff1fb 0 20%,#a9d0ea 55%,#7fb0d6)"
      : "radial-gradient(ellipse at 40% 40%,#86cfdd 0 18%,#57a8c8 55%,#3d86b0)",
    boxShadow: `0 0 0 2px ${snow ? "#f4f8ff" : "#c3bdb4"}, 0 0 0 3px ${INK}`,
  });
  pond.dataset.name = "pond";
  for (const [x, y, w] of [[9, 10, 8], [28, 24, 10], [34, 8, 5]]) pond.append(box(x, y, w, 1, { background: "#ffffffb0" }));
  if (!snow) pond.append(sprite(lilypad, 33, 18), sprite(lilypad, 12, 22));
  if (season === "spring" || season === "summer") pond.append(box(36, 19, 2, 2, { background: "#f9b6cd", borderRadius: "50%" }));

  const bloom = { spring: [flowers.pink, flowers.white], summer: [flowers.gold, flowers.pink], autumn: [flowers.mushroom, flowers.gold], winter: [] }[season];
  const patches = FLOWERS.flatMap((p, i) => (bloom.length ? [named(sprite(bloom[i % 2], p.x, p.y), `flowers ${i + 1}`)] : []));
  const grass = TUFTS.map((p, i) => named(sprite(tufts[season], p.x, p.y), `tuft ${i + 1}`));

  return [
    sky,
    ...far,
    ...fence,
    ground,
    ...paths,
    ...stones,
    ...house,
    pane,
    ...grass,
    ...patches,
    ...plots,
    pond,
    ...[[-5, -3, 4], [-1, 9, 16]].map(([dx, dy, feet]) => {
      const el = sprite(reeds, POND.x + POND.w + dx, POND.y + dy, floorZ(POND.y + feet));
      el.dataset.reeds = "";
      return el;
    }),
    ...cap("mailbox", MAILBOX.x - 4, MAILBOX.y - 13, 8),
    named(stand(trees[season], TREE.x, TREE.y), "tree"),
    named(stand(bushes[season], BUSH.x, BUSH.y), "bush"),
    // A stone by where the path lamp will go, so the Decoration places don't look like holes.
    named(box(DECOR.lamp.x - 3, DECOR.lamp.y - 2, 5, 3, { background: look.stone, borderRadius: "50%" }), "lamp stone"),
  ];
}

/** The weather, over the whole scene: veil and clouds, what falls (in two halves, so enough of it), what has gathered. */
export function weather(): HTMLElement[] {
  const veil = weatherSlot("veil", { x: 0, y: LINE, w: ROOM_W, h: ROOM_H - LINE }, "garden");
  const sky = weatherSlot("sky", { x: 0, y: 0, w: ROOM_W, h: 22 }, "garden");
  const air = [0, 1].map((i) => weatherSlot("air", { x: (i * ROOM_W) / 2, y: 0, w: ROOM_W / 2, h: ROOM_H }, "garden"));
  // Falls in front of everyone, under the Lighting.
  for (const a of air) a.style.zIndex = "940";
  return [sky, veil, ...air, weatherSlot("sill", { x: 0, y: ROOM_H - 5, w: ROOM_W, h: 5 }, "garden"), weatherSlot("label", { x: 0, y: 0, w: ROOM_W, h: LINE }, "garden")];
}

/** A drop of water, a clod of earth, or the harvest, over a Plot for a moment. */
function effect(plot: HTMLElement, chore: Chore) {
  const bits =
    chore.kind === "harvest"
      ? [svg(chore.crop && Object.hasOwn(produce, chore.crop) ? produce[chore.crop as keyof typeof produce] : unknownItem)]
      : [0, 1, 2].map((i) => h("i", { style: { animationDelay: `${i * 0.12}s` } }));
  const el = h("span", { class: `plot-fx fx-${chore.kind}`, "aria-hidden": "true" }, ...bits);
  plot.append(el);
  setTimeout(() => el.remove(), 1500);
}

/** A sprite with its top-left at x, y of an angler's Character. */
const at = (markup: string, x: number, y: number, cls: string) => {
  const el = h("span", { class: cls, style: { left: `${x}px`, top: `${y}px` } });
  el.append(svg(markup));
  return el;
};
const line = (from: number[], to: number[], color: string, width: number) => `<line x1="${from[0]}" y1="${from[1]}" x2="${to[0]}" y2="${to[1]}" stroke="${color}" stroke-width="${width}"/>`;

/** The pot's rim over the fire, from the Campfire's feet. */
const RIM = { x: 0, y: -12 };

/** A cook's long spoon, from their hand to the side of the pot nearest them, in the Character's own px. */
function spoon(spot: Pt) {
  const rim = [CAMPFIRE.x + RIM.x - spot.x, CAMPFIRE.y + RIM.y - spot.y];
  const hand = [rim[0] > 12 ? 12 : rim[0] < 4 ? 4 : 11, 11];
  // Into the pot by the near side.
  const end = [rim[0] - Math.sign(rim[0] - hand[0]) * 4, rim[1] + 1];
  return svg(`<svg class="rod-lines spoon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">${line(hand, end, "#2a1c12", 1.6)}${line(hand, end, "#e3bd86", 0.8)}</svg>`);
}

/** The rod and what's on it, or the spoon, in the Character's own px. */
function angler(rod: HTMLElement, m: MemberView) {
  if (m.where.pose === "cook") {
    const key = JSON.stringify(["cook", m.where.at, CAMPFIRE]);
    if (rod.dataset.key !== key) ((rod.dataset.key = key), rod.replaceChildren(spoon(m.where.at)));
    return;
  }
  const spot = m.where.pose === "fish" ? m.where.at : undefined;
  const key = spot ? JSON.stringify([spot, POND, m.fishing?.pose, m.fishing?.kind]) : "";
  if (rod.dataset.key === key) return;
  rod.dataset.key = key;
  if (!spot) return rod.replaceChildren();
  const pose = m.fishing?.pose ?? "idle";
  const i = FISHING_SPOTS.findIndex((p) => p.x === spot.x && p.y === spot.y);
  const dir = FISHING_FACES[i] === "left" ? -1 : 1;
  const beside = spot.x + 16 <= POND.x + 8;
  if (pose === "catch") {
    const art = fishOf(m.fishing!.kind ?? "") ? fishArt[m.fishing!.kind as FishKind] : unknownItem;
    const { w, h: hh } = spriteSize(art);
    // Overhead, but beside the Pond on the land side: the next angler stands just above.
    return rod.replaceChildren(beside ? at(art, 4 - w, 14 - hh, "rod-catch") : at(art, 8 - w / 2, -hh, "rod-catch"));
  }
  // Beside the Pond the float is out to the side; below it, up past the near bank.
  const float = beside ? [POND.x + 12 - spot.x, 10] : [8 + dir * 12, POND.y + POND.h - 7 - spot.y];
  const hand = [8 + dir * 4, 11], tip = float[1] < 6 ? [8 + dir * 8, float[1] - 6] : [8 + dir * 10, 1];
  const end = pose === "idle" ? [tip[0], tip[1] + 5] : float;
  const lines = svg(`<svg class="rod-lines" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">${line(hand, tip, "#5a3520", 1)}${line(tip, end, "#f4f8ff", 0.4)}</svg>`);
  rod.replaceChildren(
    lines,
    ...(pose === "idle" ? [] : [at(bobber, float[0] - 1.5, float[1] - (pose === "bite" ? 1 : 3), `rod-float ${pose}`)]),
    ...(pose === "bite" ? [at(splash, float[0] - 4.5, float[1] - 2, "rod-splash"), h("b", { class: "rod-alert", style: { left: `${float[0] - 3}px`, top: `${float[1] - 11}px` } }, "!")] : []),
  );
}

export function gardenScene(on: GardenHandlers): Garden {
  const layer = () => {
    const el = h("div", { class: "garden-layer", "data-in": "garden" });
    // No box of its own, so what stands in it stacks among the Characters by z-index.
    el.style.display = "contents";
    return el;
  };
  const ground = layer(), things = layer(), sky = layer();
  sky.append(...weather());
  const named = (el: HTMLElement, thing: string, label: string) => ((el.dataset.thing = thing), el.setAttribute("aria-label", label), el);
  const chest = named(h("button", { type: "button", class: "prop pantry-crate", "data-name": "pantry", onclick: () => on.use("pantry") }, svg(furniture.pantryCrate)), "pantry", "Pantry");
  const plots = PLOTS.map((_, i) => named(h("button", { type: "button", class: "plot", "data-name": `plot ${i + 1}`, onclick: () => on.use(`plot-${i + 1}`) }, h("span", { class: "plot-crop" })), `plot-${i + 1}`, plotName(i)));
  const post = named(h("button", { type: "button", class: "prop mailbox", "data-name": "mailbox", onclick: () => on.use("mailbox") }, svg(furniture.mailbox), h("span", { class: "mail-flag" }, svg(mailFlag))), "mailbox", "Mailbox");
  const pondBtn = named(h("button", { type: "button", class: "pond-thing", "data-name": "pond", onclick: () => on.use("pond") }), "pond", "Pond");
  const sign = named(h("button", { type: "button", class: "prop pond-sign-thing", "data-name": "pond sign", onclick: () => on.use("sign") }, svg(furniture.pondSign)), "sign", "Pond's sign");
  const merchant = merchantSpot(() => on.use("merchant"));
  const fire = named(h("button", { type: "button", class: "prop campfire-thing", "data-name": "campfire", onclick: () => on.use("campfire") }, svg(furniture.campfire), h("i", { class: "fire-snow" })), "campfire", "Campfire");
  // Lit, with the pot on, while anyone cooks.
  const cooking = h("span", { class: "cooking-pot", "aria-hidden": "true", hidden: true }, h("span", { class: "fire-flames" }, svg(flames)), h("span", { class: "fire-pot" }, svg(pot)), ...[0, 1, 2].map((i) => h("i", { class: "steam", style: { left: `${4 + i * 3}px`, animationDelay: `${-i * 0.7}s` } })));
  const party = festivalSpot(() => on.use("festival"), on.lantern);
  things.append(...party.els, pondBtn, ...plots, chest, sign, post, fire, cooking, merchant.el);
  const name = namer(() => last, () => last && label(last));
  const label = (view: RoomView) => sign.setAttribute("aria-label", `Pond's sign. ${signText(view, name)}`);
  /** A thing standing with its feet at `p`. */
  const onFeet = (el: HTMLElement, markup: string, p: { x: number; y: number }) => {
    const { w, h: hh } = spriteSize(markup);
    Object.assign(el.style, { left: `${Math.round(p.x - w / 2)}px`, top: `${p.y - hh}px`, zIndex: String(floorZ(p.y)) });
  };
  const keys: string[] = [];
  let season: Season | undefined;
  let last: RoomView | undefined;
  return {
    els: [ground, things, sky],
    angler,
    update(view) {
      if (view.season !== season) {
        season = view.season;
        ground.replaceChildren(...draw(season));
      }
      merchant.update(view);
      party.update(view);
      onFeet(chest, furniture.pantryCrate, PANTRY);
      onFeet(fire, furniture.campfire, CAMPFIRE);
      const cooks = view.members.filter((m) => m.where.pose === "cook").map((m) => (m.isMe ? "you" : m.name));
      fire.setAttribute("aria-label", `Campfire${cooks.length ? `. Cooking: ${cooks.join(" and ")}` : ""}`);
      fire.classList.toggle("snowy", view.season === "winter");
      cooking.hidden = !cooks.length;
      // Just under the cooks beside it, so their spoons go over the rim.
      Object.assign(cooking.style, { left: `${CAMPFIRE.x - 7}px`, top: `${CAMPFIRE.y + RIM.y}px`, zIndex: String(floorZ(CAMPFIRE.y)) });
      onFeet(sign, furniture.pondSign, SIGN);
      Object.assign(pondBtn.style, { left: `${POND.x}px`, top: `${POND.y}px`, width: `${POND.w}px`, height: `${POND.h}px` });
      const anglers = view.members.filter((m) => m.where.pose === "fish").map((m) => (m.isMe ? "you" : m.name));
      pondBtn.setAttribute("aria-label", `Pond${anglers.length ? `. Fishing: ${anglers.join(" and ")}` : ""}`);
      chest.setAttribute("aria-label", `Pantry, ${view.pantry.length} ${view.pantry.length === 1 ? "item" : "items"}`);
      onFeet(post, furniture.mailbox, MAILBOX);
      const fresh = view.letters.filter((l) => l.arrived && !l.read).length;
      post.classList.toggle("flag", fresh > 0);
      post.setAttribute("aria-label", `Mailbox${fresh ? `, ${fresh} new ${fresh === 1 ? "Letter" : "Letters"}` : view.letters.some((l) => !l.arrived) ? ", a Letter on its way" : ""}`);
      view.plots.forEach((p, i) => {
        const el = plots[i], b = plotBox(PLOTS[i]);
        // Where it is follows the layout, which `?edit` can move.
        Object.assign(el.style, { left: `${b.x0}px`, top: `${b.y0}px`, width: `${b.x1 - b.x0}px`, height: `${b.y1 - b.y0}px`, zIndex: String(floorZ(b.y1)) });
        const wet = view.weather === "rain" || p?.watered === "water";
        const key = JSON.stringify([p?.kind, p?.stage, wet]);
        if (key === keys[i]) return;
        keys[i] = key;
        el.setAttribute("aria-label", `${plotName(i, p)}${wet ? ", wet soil" : ""}`);
        el.classList.toggle("wet", wet);
        el.classList.toggle("ripe", p?.stage === "ripe");
        const art = p && (stages[p.kind as keyof typeof stages]?.[STAGES.indexOf(p.stage)] ?? unknownItem);
        el.querySelector(".plot-crop")!.replaceChildren(...(art ? [svg(art)] : []), ...(p?.stage === "ripe" ? [h("i", { class: "glint" }), h("i", { class: "glint" })] : []));
      });
      if (last) for (const chore of choresBetween(last, view)) on.chore(chore.uid, "garden", PLOTS[chore.plot].x, () => effect(plots[chore.plot], chore), chore.kind);
      last = view;
      label(view);
    },
  };
}
