// Draws the Farm under the Characters: hills, barn, coop and fences by season, with the weather over it all. Its own
// chunk: import it with `import()`. The Gate is in room-scene.ts. It shares the Garden's season colours and helpers.
import { pix, scenic, spriteSize } from "../assets";
import { floorZ, ROOM_H, ROOM_W } from "../desk-layout";
import { THIN } from "../outline";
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
import { pettingWith } from "./bond";
import { course, during, type Fetch, type Key } from "./fetch";
import { newlyFed, othersSound, playSound } from "./calls";
import { haystack, trough, weathercock } from "./farm-art";
import { BARN, COOP, FARM_GATE, GIFTS, HAY, TROUGH } from "./layout";

export interface FarmHandlers {
  /** An animal was pressed. */
  use(id: `animal-${AnimalId}`): void;
  /** Plays `uid`'s working motion toward `x` in `scene` once their Character has walked there, then calls `then`. */
  chore(uid: string | undefined, scene: "farm", x: number, then: () => void, sound?: SoundId, pitch?: number, stoop?: boolean): void;
  /** Plays `sound` for `uid` to whoever is at the Farm. */
  hear(uid: string, sound: SoundId, pitch?: number): void;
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
const post = scenic(["oo", "ww", "ww", "wW", "wW", "wW", "wW", "wW"], { w: "#c99a68", W: "#8a5f42" });

/** A building `w` wide and `tall` high with its feet at `p`: plank walls under a gable, and what is on its front. */
function building(name: string, p: Pt, w: number, tall: number, roof: number, colors: { wall: string; plank: string; roof: string; edge: string }, snow: boolean, ...front: HTMLElement[]) {
  const el = h("div", { class: "bg", style: { left: `${p.x - w / 2}px`, top: `${p.y - tall}px`, width: `${w}px`, height: `${tall}px`, zIndex: String(floorZ(p.y)) } });
  el.append(
    box(2, roof - 1, w - 4, tall - roof + 1, { background: `repeating-linear-gradient(90deg,${colors.wall} 0 4px,${colors.plank} 4px 5px)`, boxShadow: `inset 0 0 0 0.5px ${THIN}` }),
    box(0, 0, w, roof, { background: THIN, clipPath: "polygon(22% 0,78% 0,100% 100%,0 100%)" }),
    box(0.5, 0.5, w - 1, roof - 1, {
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
/** A stroke goes on this long after the last press, in ms. */
const STROKE_MS = 1500;
/** Where an animal's head is along its sprite, from its tail end. */
const HEAD = 0.8;
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** A paw and the arm it is on, reaching in from the right, in the colour of whoever pets: the one sprite for every animal. */
const paw = pix([".oooo......", "obbbbooooo.", "obobbbbbbbb", "obbbbbbbbbb", ".oooooooooo"]);
const [PAW_W, PAW_H] = [11, 5];
/** The middle of the paw itself, from its tip; and how far it rests down over the head. */
const PALM = 3;
const REST = 2;
const BALL = 5;

/** Whose paw it is, the side it reaches in from and its colour. */
interface Petter {
  uid: string;
  side: -1 | 1;
  tint?: string;
}

/** One animal: a button that ambles with the clock, the egg or pail that waits by it, and what happens round it. */
function creature(id: AnimalId, use: () => void) {
  const row = animals.find((a) => a.id === id)!, [w, tall] = species[row.species].size;
  const pose = h("span", { class: "pose" });
  const el = h("button", { type: "button", class: "animal", "data-name": row.name, "data-thing": `animal-${id}`, "aria-label": fullName(row), style: { width: `${w}px`, height: `${tall}px` }, onclick: use }, pose);
  // A press on it means the animal, which has the name and the keyboard.
  const gift = h("span", { class: "animal-gift tappable", "aria-hidden": "true", hidden: true, onclick: use });
  const { gives } = species[row.species];
  gift.append(svg(row.species === "hen" ? nest : pail));
  const ballEl = h("span", { class: "animal-ball", "aria-hidden": "true" }, svg(ball));
  let drawn = "", key = "", sprite = { w, h: tall };
  let latest: AnimalView | undefined;
  /** The fetch on screen, the one just over, and what ends it. */
  let run: { key: string; stop(): void } | undefined, over = "";

  /** Puts the animal where the herd has it. */
  function place(a: AnimalView) {
    const next = JSON.stringify([a.at, a.face, a.moving]);
    // With reduced motion it only ever turns up where it stops.
    if (next === key || (key && a.moving && reduced())) return;
    const cur = { x: parseFloat(el.style.left), y: parseFloat(el.style.top) };
    const far = Number.isFinite(cur.x) ? Math.hypot(a.at.x - w / 2 - cur.x, a.at.y - tall - cur.y) : 0;
    key = next;
    Object.assign(el.style, { left: `${a.at.x - w / 2}px`, top: `${a.at.y - tall}px`, zIndex: String(floorZ(a.at.y)), transitionDuration: `${Math.max(1, far / TROT)}s` });
    el.classList.toggle("left", a.face === "left");
    el.classList.toggle("ambling", a.moving);
    pawAt();
  }

  /** The ball is thrown: the animal runs out for it and back to `a.at`, whatever the herd or the thrower does meanwhile. */
  function begin(f: Fetch, a: AnimalView, thrower: Pt | undefined) {
    run?.stop();
    retire(true);
    const id = `${f.uid} ${f.at}`;
    const stop = () => {
      clearTimeout(timer);
      anims.forEach((x) => x.cancel());
      ballEl.style.opacity = "";
      el.classList.remove("fetching");
      void el.offsetWidth;
      over = id;
      run = undefined;
      key = "";
      if (latest) place(latest);
    };
    const anims: Animation[] = [];
    const timer = setTimeout(() => run?.key === id && stop(), f.trip - f.elapsed + 50);
    run = { key: id, stop };
    if (reduced()) {
      // Nothing travels: it stays, and the ball lies by it.
      const side = el.classList.contains("left") ? -1 : 1;
      Object.assign(ballEl.style, { opacity: "1", left: `${a.at.x + side * (w / 2 + 1) - BALL / 2}px`, top: `${a.at.y - BALL}px`, zIndex: String(floorZ(a.at.y) + 1) });
      return;
    }
    const drawnAt = { x: parseFloat(getComputedStyle(el).left) + w / 2, y: parseFloat(getComputedStyle(el).top) + tall };
    const c = course({ trip: f.trip, spot: f.spot, from: Number.isFinite(drawnAt.x) ? drawnAt : a.at, to: a.at, thrower: thrower ?? a.at, face: el.classList.contains("left") ? "left" : "right", size: w });
    el.classList.add("fetching");
    el.classList.remove("left", "ambling");
    // After it, it stays where it comes back to.
    Object.assign(el.style, { left: `${a.at.x - w / 2}px`, top: `${a.at.y - tall}px`, zIndex: String(floorZ(a.at.y)) });
    const timing = { duration: f.trip, fill: "none" as const };
    const of = (k: Key) => ({ offset: k.t / f.trip });
    const turns = c.animal.slice(0, -1).flatMap((k, i) => [{ ...of(k), scale: k.face === "left" ? "-1 1" : "1 1" }, { ...of(c.animal[i + 1]), scale: k.face === "left" ? "-1 1" : "1 1" }]);
    anims.push(
      el.animate(c.animal.map((k) => ({ ...of(k), left: `${k.x - w / 2}px`, top: `${k.y - tall}px`, zIndex: String(Math.round(floorZ(k.y))) })), timing),
      pose.animate(turns, timing),
      ballEl.animate(c.ball.map((k) => ({ ...of(k), left: `${k.x - BALL / 2}px`, top: `${k.y - (k.lift ?? 0) - BALL}px`, zIndex: String(Math.round(floorZ(k.y)) + 1), opacity: 1 })), timing),
    );
    for (const x of anims) x.currentTime = f.elapsed;
  }

  /** The paws on its head, by the side each reaches in from: two when two pet at once. */
  interface Paw { el: HTMLElement; uid: string; timer?: ReturnType<typeof setTimeout>; gone?: ReturnType<typeof setTimeout> }
  const paws = new Map<-1 | 1, Paw>();
  /** The paw on the head, whichever way the animal faces and however tall it is. */
  function pawAt() {
    const head = el.classList.contains("left") ? 1 - HEAD : HEAD;
    for (const [side, p] of paws) Object.assign(p.el.style, { left: `${Math.round((w - sprite.w) / 2 + sprite.w * head) - (side === 1 ? PALM : PAW_W - PALM)}px`, top: `${tall - sprite.h + REST - PAW_H}px` });
  }
  /** Draws a paw back; at once, or after it has gone off. */
  function retireOne(side: -1 | 1, now: boolean) {
    const p = paws.get(side);
    if (!p) return;
    clearTimeout(p.timer);
    clearTimeout(p.gone);
    p.el.classList.remove("on");
    const away = () => (p.el.remove(), paws.get(side) === p && paws.delete(side));
    if (now || reduced()) away();
    else p.gone = setTimeout(away, 400);
  }
  const retire = (now = false) => ([-1, 1] as const).forEach((side) => retireOne(side, now));
  /** `uid`'s paw reaches over from `side` (-1 the left), or from the other if someone's is there, and strokes the head: once, however often it is pressed. */
  function stroke({ uid, side, tint }: Petter) {
    const held = ([-1, 1] as const).find((s) => paws.get(s)?.uid === uid);
    const at = held ?? (paws.has(side) && !paws.has(-side as -1 | 1) ? (-side as -1 | 1) : side);
    let p = paws.get(at);
    if (p && p.uid !== uid) (retireOne(at, true), (p = undefined));
    if (!p) {
      p = { el: h("span", { class: "animal-paw", "aria-hidden": "true" }, h("i", {}, svg(paw))), uid };
      p.el.style.setProperty("--side", String(at));
      paws.set(at, p);
      el.append(p.el);
      void p.el.offsetWidth;
    }
    clearTimeout(p.gone);
    pawAt();
    if (tint) p.el.style.color = tint;
    p.el.classList.add("on");
    clearTimeout(p.timer);
    p.timer = setTimeout(() => retireOne(at, false), STROKE_MS);
  }
  /** A big heart for two petting at once. */
  function share() {
    if (el.querySelector(".fx-together")) return;
    const fx = h("span", { class: "animal-fx fx-together", "aria-hidden": "true" }, h("i", {}, svg(heart)));
    el.append(fx);
    setTimeout(() => fx.remove(), 1900);
  }

  return {
    els: [gift, el, ballEl],
    update(a: AnimalView, thrower?: Pt) {
      latest = a;
      const look = lookOf(a), at = GIFTS[id];
      if (look !== drawn) {
        const art = animalArt(id, a.species, (drawn = look));
        sprite = spriteSize(art);
        pose.replaceChildren(svg(art));
        pawAt();
      }
      gift.hidden = !a.ready || !at;
      if (at) Object.assign(gift.style, { left: `${at.x - 5}px`, top: `${at.y - 8}px`, zIndex: String(floorZ(at.y)) });
      el.setAttribute("aria-label", `${fullName(a)}${a.ready ? `, has ${goods[gives].some}` : a.young ? `, a ${species[row.species].young}` : ""}`);
      const f = a.fetch, id_ = f && `${f.uid} ${f.at}`;
      if (f && id_ !== run?.key && id_ !== over) begin(f, a, thrower);
      else if (!f && run) run.stop();
      if (!f) over = "";
      if (!run) place(a);
    },
    /** Hearts for a feeding or a pet, what it gave rising up, or for a pet the paws as well, one for each of `petters`. */
    enjoy(kind: "pet" | "feed" | "give", ...petters: Petter[]) {
      if (run && kind === "pet") return;
      petters.forEach(stroke);
      if (petters.length > 1) share();
      // The hearts of one pet are over before the next begin, so pressing again doesn't pile them up.
      if (kind === "pet" && el.querySelector(".fx-pet")) return;
      const cls = "petted";
      if (kind !== "pet") {
        el.classList.remove(cls);
        void el.offsetWidth;
        el.classList.add(cls);
      }
      const fx = h("span", { class: `animal-fx fx-${kind === "feed" ? "pet" : kind}`, "aria-hidden": "true" }, ...(kind === "give" ? [svg(itemOf(gives).art)] : [0, 1, 2].map((i) => h("i", { style: { animationDelay: `${i * 0.2}s` } }, svg(heart)))));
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
  /** The last view, to see from the next what someone fed or collected. */
  let last: RoomView | undefined;
  /** When each Member's last pet or play was, as shown; those of the first view are history. */
  const played: Record<string, number> = {};
  /** The throw on screen at each animal, to sound as it is thrown. */
  const thrown: Record<string, string> = {};
  sky.append(...weather());
  let season: Season | undefined;
  return {
    els: [ground, things, sky],
    update(view) {
      if (view.season !== season) {
        season = view.season;
        ground.replaceChildren(...draw(season));
      }
      const me = view.members.find((m) => m.isMe)?.uid;
      const feet = (uid: string) => {
        const m = view.members.find((x) => x.uid === uid);
        return m?.where.scene === "farm" ? { x: m.where.at.x + 8, y: m.where.at.y + 15 } : undefined;
      };
      view.animals.forEach((a, i) => {
        herd[i].update(a, a.fetch && feet(a.fetch.uid));
        const f = a.fetch, id = f ? `${f.uid} ${f.at}` : "";
        // The ball's sound is heard as it flies, by everyone: one just come into view that is already under way is not.
        if (id && id !== thrown[a.id] && last && f!.elapsed < 1500) on.hear(f!.uid, "ball");
        thrown[a.id] = id;
      });
      for (const [uid, p] of Object.entries(view.farmPlay)) {
        const i = animals.findIndex((a) => a.id === p.animal);
        // An animal from a newer build has nothing to show here. A play is drawn by its fetch; a pet in the middle of one is not.
        if (i < 0 || p.at === played[uid]) continue;
        played[uid] = p.at;
        if (p.kind !== "pet" || !last || during(view.throws, p.animal, p.at)) continue;
        // My own is heard at the press.
        const [sound, pitch] = uid === me ? [] : playSound("pet", view.animals[i]);
        // The paw comes from the Character's side, from behind if they have gone.
        const petter = (u: string): Petter => {
          const m = last!.members.find((x) => x.uid === u), a = last!.animals[i];
          return { uid: u, tint: m?.character.tint, side: m ? (m.where.at.x + 8 < a.at.x ? -1 : 1) : a.face === "left" ? 1 : -1 };
        };
        const others = pettingWith(view.farmPlay, uid, p.animal);
        on.chore(uid, "farm", view.animals[i].at.x, () => herd[i].enjoy("pet", ...[uid, ...others.slice(0, 1)].map(petter)), sound, pitch, false);
      }
      view.animals.forEach((a, i) => {
        const was = last?.roomId === view.roomId ? last.animals[i] : undefined;
        if (!was) return;
        // Mine is heard from the bubble, once the server has taken it.
        if (a.n > was.n) {
          const by = view.pantry.find((x) => x.id === a.last)?.by;
          on.chore(by, "farm", a.at.x, () => herd[i].enjoy("give"), othersSound("collect", by, me, a.species));
        } else if (newlyFed(was, a)) on.chore(a.fedBy, "farm", a.at.x, () => herd[i].enjoy("feed"), othersSound("feed", a.fedBy, me, a.species));
      });
      last = view;
    },
  };
}
