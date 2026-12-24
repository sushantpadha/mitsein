// Draws the Farm under the Characters: hills, barn, coop and fences by season, with the weather over it all. Its own
// chunk: import it with `import()`. The Gate is in room-scene.ts. It shares the Garden's season colours and helpers.
import { pix, spriteSize } from "../assets";
import { floorZ, ROOM_H, ROOM_W } from "../desk-layout";
import type { Season } from "../content/weather";
import { h, svg } from "../dom";
import { bushes, flowers, treeline, trees, tufts } from "../garden/garden-art";
import { box, LINE, looks, named, sprite, stand, weather } from "../garden/scene";
import { register, type Pt } from "../layout-registry";
import type { AnimalView, RoomView } from "../view-model";
import { animals, fullName, species, type AnimalId } from "../content/animals";
import { goods } from "../content/goods";
import { itemOf } from "../content/items";
import type { SoundId } from "../sound-policy";
import { animalArt, ball, heart, lookOf, nest, pail } from "./animal-art";
import { newlyFed, othersSound, playSound } from "./calls";
import type { FarmPlay } from "./client";
import { haystack, trough, weathercock } from "./farm-art";
import { BARN, COOP, FARM_GATE, GIFTS, HAY, TROUGH } from "./layout";

export interface FarmHandlers {
  /** An animal was pressed. */
  use(id: `animal-${AnimalId}`): void;
  /** Plays `uid`'s working motion toward `x` in `scene` once their Character has walked there, then calls `then`. */
  chore(uid: string | undefined, scene: "farm", x: number, then: () => void, sound?: SoundId, pitch?: number): void;
}
export interface Farm {
  /** To go into the scene; each is marked as the Farm's. */
  els: HTMLElement[];
  update(view: RoomView): void;
}

// What grows about the grass, and the worn path from the Gate up the middle.
const points = (...list: [number, number][]) => list.map(([x, y]) => ({ x, y }));
const PATHS = [{ x: 62, y: 60, w: 12, h: 84 }, { x: 24, y: 58, w: 46, h: 8 }, { x: 68, y: 56, w: 80, h: 8 }];
const FLOWERS = points([4, 70], [168, 100], [118, 128], [6, 128], [112, 100], [166, 66], [84, 128], [52, 130]);
const TUFTS = points([10, 98], [56, 90], [80, 92], [116, 90], [164, 122], [24, 130], [128, 126], [104, 124], [170, 74], [50, 72]);
const TREE: Pt = { x: 84, y: 40 };
const BUSH: Pt = { x: 167, y: 134 };

if (import.meta.env.DEV) {
  const point = (name: string, v: Pt, el: string, size: [number, number], code: (p: Pt) => string, group?: string) =>
    register<Pt>({ type: "point", name, file: "src/farm/scene.ts", scene: "farm", anchor: "topleft", layer: "furniture", el, size, group, get: () => v, set: (p) => void Object.assign(v, p), code });
  PATHS.forEach((r, i) => point(`FARM_PATH_${i + 1}`, r, `farm path ${i + 1}`, [r.w, r.h], () => `{ x: ${r.x}, y: ${r.y}, w: ${r.w}, h: ${r.h} },`, "PATHS"));
  for (const [group, one, list] of [["FLOWERS", "farm flowers", FLOWERS], ["TUFTS", "farm tuft", TUFTS]] as const)
    list.forEach((p, i) => point(`FARM_${group}_${i + 1}`, p, `${one} ${i + 1}`, [6, 5], () => `[${p.x}, ${p.y}], // ${i + 1}`, group));
}

const hill = (x: number, y: number, w: number, color: string) => box(x, y, w, LINE - y, { background: color, borderRadius: "50% 50% 0 0" });
const post = pix(["oo", "ww", "ww", "wW", "wW", "wW", "wW", "wW"], { w: "#c99a68", W: "#8a5f42" });

/** A building `w` wide and `tall` high with its feet at `p`: plank walls under a gable, and what is on its front. */
function building(name: string, p: Pt, w: number, tall: number, roof: number, colors: { wall: string; plank: string; roof: string; edge: string }, snow: boolean, ...front: HTMLElement[]) {
  const el = h("div", { class: "bg", style: { left: `${p.x - w / 2}px`, top: `${p.y - tall}px`, width: `${w}px`, height: `${tall}px`, zIndex: String(floorZ(p.y)) } });
  el.append(
    box(2, roof - 1, w - 4, tall - roof + 1, { background: `repeating-linear-gradient(90deg,${colors.wall} 0 4px,${colors.plank} 4px 5px)`, boxShadow: "inset 0 0 0 1px #2a1c12" }),
    box(0, 0, w, roof, { background: "#2a1c12", clipPath: "polygon(22% 0,78% 0,100% 100%,0 100%)" }),
    box(1, 1, w - 2, roof - 2, {
      background: snow ? "repeating-linear-gradient(#f4f8ff 0 3px,#d3dfee 3px 4px)" : `repeating-linear-gradient(${colors.roof} 0 3px,${colors.edge} 3px 4px)`,
      clipPath: "polygon(22% 0,78% 0,100% 100%,0 100%)",
    }),
    ...front,
  );
  return named(el, name);
}

function draw(season: Season): HTMLElement[] {
  const look = looks[season], snow = season === "winter";
  const ground = box(0, LINE, ROOM_W, ROOM_H - LINE, {
    background: `radial-gradient(circle,${look.speck[0]} 1px,transparent 1.3px) 0 0/11px 9px, radial-gradient(circle,${look.speck[1]} .8px,transparent 1.1px) 5px 4px/13px 11px, ${look.grass}`,
  });
  const cap = (x: number, y: number, w: number) => (snow ? [box(x, y, w, 1, { background: "#fff" })] : []);
  // Across the back, a rail fence before the hills; along the front, a low one either side of the Gate.
  const back = Array.from({ length: 12 }, (_, i) => 62 + i * 6).flatMap((x) => [sprite(post, x, 31), ...cap(x, 30, 2)]);
  const front = Array.from({ length: 22 }, (_, i) => 3 + i * 8).filter((x) => x + 2 < FARM_GATE.x - 8 || (x > FARM_GATE.x + 8 && x < ROOM_W - 2));
  const z = floorZ(ROOM_H);
  const rail = (x: number, w: number) => [2, 5].map((dy) => box(x, 135 + dy, w, 1.5, { background: "#a8754a", zIndex: String(z) }));
  const bloom = { spring: [flowers.pink, flowers.white], summer: [flowers.gold, flowers.white], autumn: [flowers.mushroom, flowers.gold], winter: [] }[season];
  const barn = building(
    "barn", BARN, 60, 52, 20, { wall: "#b8524a", plank: "#8f3a39", roof: "#7c5236", edge: "#5f3c28" }, snow,
    // The hayloft, then the wide doors, open on the straw inside.
    box(25, 9, 10, 9, { background: "#4a2f28", boxShadow: "0 0 0 1px #f3e9d2" }),
    box(26, 14, 8, 4, { background: "#f0cf6a", borderRadius: "3px 3px 0 0" }),
    box(17, 26, 26, 26, { background: "linear-gradient(#3a2622 60%,#8a6a3a)", boxShadow: "0 0 0 1px #f3e9d2" }),
    ...[6, 45].map((x) => box(x, 27, 9, 24, { background: "linear-gradient(to top right,transparent 47%,#f3e9d2 47% 53%,transparent 53%), linear-gradient(to top left,transparent 47%,#f3e9d2 47% 53%,transparent 53%), #9c4440", boxShadow: "inset 0 0 0 1px #f3e9d2" })),
  );
  const coop = building(
    "coop", COOP, 44, 36, 13, { wall: "#e3bd86", plank: "#c99a68", roof: "#5b86b5", edge: "#3f6290" }, snow,
    box(6, 18, 9, 7, { background: "#8fc4e0", boxShadow: "0 0 0 1px #7c5236" }),
    box(20, 19, 9, 12, { background: "#3a2622", borderRadius: "4px 4px 0 0", boxShadow: "0 0 0 1px #7c5236" }),
    // The ramp down from the hatch, and the nest boxes.
    box(19, 31, 11, 5, { background: "repeating-linear-gradient(#a8754a 0 1px,#7c5236 1px 2px)", clipPath: "polygon(12% 0,88% 0,100% 100%,0 100%)" }),
    box(33, 24, 9, 7, { background: "#f0cf6a", boxShadow: "0 0 0 1px #7c5236" }),
  );
  const sky = box(0, 0, ROOM_W, LINE, { background: look.sky, overflow: "hidden" });
  sky.append(hill(40, 16, 90, look.speck[0]), hill(104, 20, 96, look.speck[1]), hill(-20, 14, 90, look.grass));
  return [
    sky,
    ...[66, 74, 112, 118, 100].map((x, i) => sprite(treeline[season], x, 21 + (i % 3))),
    named(sprite(trees[season], TREE.x, TREE.y - 24), "farm tree"),
    ...[2, 5].map((dy) => box(60, 31 + dy, 68, 1.5, { background: "#a8754a" })),
    ...back,
    ground,
    ...PATHS.map((r, i) => named(box(r.x, r.y, r.w, r.h, { background: look.path, borderRadius: "5px", boxShadow: `0 0 0 1px ${look.stone}` }), `farm path ${i + 1}`)),
    ...TUFTS.map((p, i) => named(sprite(tufts[season], p.x, p.y), `farm tuft ${i + 1}`)),
    ...FLOWERS.flatMap((p, i) => (bloom.length ? [named(sprite(bloom[i % 2], p.x, p.y), `farm flowers ${i + 1}`)] : [])),
    sprite(weathercock, BARN.x - 3, BARN.y - 58),
    barn,
    coop,
    named(stand(haystack, HAY.x, HAY.y), "hay"),
    ...(snow ? [sprite(pix(["..wwwwww..", "wwwwwwwwww"], { w: "#fff" }), HAY.x - 5, HAY.y - spriteSize(haystack).h, floorZ(HAY.y))] : []),
    named(stand(trough, TROUGH.x, TROUGH.y), "trough"),
    stand(bushes[season], BUSH.x, BUSH.y),
    ...rail(0, FARM_GATE.x - 8),
    ...rail(FARM_GATE.x + 8, ROOM_W - FARM_GATE.x - 8),
    ...front.map((x) => sprite(post, x, 135, z)),
  ];
}

/** How fast an animal crosses to someone it comes over to, px a second. */
const TROT = 20;
/** My own press shows here twice, on this client's clock and then the server's; closer than this it is one. */
const SAME_PLAY = 600;

/** One animal: a button that ambles with the clock, the egg or pail that waits by it, and what happens round it. */
function creature(id: AnimalId, use: () => void) {
  const row = animals.find((a) => a.id === id)!, [w, tall] = species[row.species].size;
  const pose = h("span", { class: "pose" });
  const el = h("button", { type: "button", class: "animal", "data-name": row.name, "data-thing": `animal-${id}`, "aria-label": fullName(row), style: { width: `${w}px`, height: `${tall}px` }, onclick: use }, pose);
  // A press on it means the animal, which has the name and the keyboard.
  const gift = h("span", { class: "animal-gift tappable", "aria-hidden": "true", hidden: true, onclick: use });
  const { gives } = species[row.species];
  gift.append(svg(row.species === "hen" ? nest : pail));
  let drawn = "", key = "";
  return {
    els: [gift, el],
    update(a: AnimalView) {
      const look = lookOf(a), at = GIFTS[id];
      if (look !== drawn) pose.replaceChildren(svg(animalArt(id, a.species, (drawn = look))));
      gift.hidden = !a.ready || !at;
      if (at) Object.assign(gift.style, { left: `${at.x - 5}px`, top: `${at.y - 8}px`, zIndex: String(floorZ(at.y)) });
      el.setAttribute("aria-label", `${fullName(row)}${a.ready ? `, has ${goods[gives].some}` : a.young ? `, a ${species[row.species].young}` : ""}`);
      const next = JSON.stringify([a.at, a.face, a.moving]);
      // With reduced motion it only ever turns up where it stops.
      if (next === key || (key && a.moving && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
      const far = key ? Math.hypot(a.at.x - w / 2 - parseFloat(el.style.left), a.at.y - tall - parseFloat(el.style.top)) : 0;
      key = next;
      Object.assign(el.style, { left: `${a.at.x - w / 2}px`, top: `${a.at.y - tall}px`, zIndex: String(floorZ(a.at.y)), transitionDuration: `${Math.max(1, far / TROT)}s` });
      el.classList.toggle("left", a.face === "left");
      el.classList.toggle("ambling", a.moving);
    },
    /** Hearts for a pet or a snack, a ball to bounce after for a play, and what it gave rising up. */
    enjoy(kind: FarmPlay["kind"] | "give") {
      const cls = kind === "play" ? "playing" : "petted";
      el.classList.remove("petted", "playing");
      void el.offsetWidth;
      el.classList.add(cls);
      const fx = h("span", { class: `animal-fx fx-${kind}`, "aria-hidden": "true" }, ...(kind === "give" ? [svg(itemOf(gives).art)] : kind === "pet" ? [0, 1, 2].map((i) => h("i", { style: { animationDelay: `${i * 0.2}s` } }, svg(heart))) : [h("i", {}, svg(ball))]));
      el.append(fx);
      setTimeout(() => (fx.remove(), el.querySelector(".animal-fx") || el.classList.remove(cls)), 1900);
    },
  };
}

export function farmScene(on: FarmHandlers): Farm {
  const layer = () => {
    const el = h("div", { class: "garden-layer", "data-in": "farm" });
    // No box of its own, so what stands in it stacks among the Characters by z-index.
    el.style.display = "contents";
    return el;
  };
  const ground = layer(), things = layer(), sky = layer();
  const herd = animals.map((a) => creature(a.id, () => on.use(`animal-${a.id}`)));
  things.append(...herd.flatMap((c) => c.els));
  /** When each Member's last play was, as shown; those of the first view are history. */
  /** The last view, to see from the next what someone fed or collected. */
  let last: RoomView | undefined;
  const played: Record<string, number> = {};
  sky.append(...weather());
  let season: Season | undefined;
  return {
    els: [ground, things, sky],
    update(view) {
      if (view.season !== season) {
        season = view.season;
        ground.replaceChildren(...draw(season));
      }
      view.animals.forEach((a, i) => herd[i].update(a));
      const me = view.members.find((m) => m.isMe)?.uid;
      for (const [uid, p] of Object.entries(view.farmPlay)) {
        const i = animals.findIndex((a) => a.id === p.animal);
        // An animal from a newer build has nothing to show here.
        if (i < 0 || p.at - (played[uid] ?? 0) < SAME_PLAY) continue;
        const a = view.animals[i];
        // My own is heard at the press.
        const [sound, pitch] = uid === me ? [] : playSound(p.kind, a);
        if (last) on.chore(uid, "farm", a.at.x, () => herd[i].enjoy(p.kind), sound, pitch);
        played[uid] = p.at;
      }
      view.animals.forEach((a, i) => {
        const was = last?.roomId === view.roomId ? last.animals[i] : undefined;
        if (!was) return;
        // Mine is heard from the bubble, once the server has taken it.
        if (a.n > was.n) {
          const by = view.pantry.find((x) => x.id === a.last)?.by;
          on.chore(by, "farm", a.at.x, () => herd[i].enjoy("give"), othersSound("collect", by, me, a.species));
        } else if (newlyFed(was, a)) on.chore(a.fedBy, "farm", a.at.x, () => herd[i].enjoy("pet"), othersSound("feed", a.fedBy, me, a.species));
      });
      last = view;
    },
  };
}
