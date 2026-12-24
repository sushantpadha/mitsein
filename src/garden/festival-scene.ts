// The festival in the Garden: bunting, what the Members have given so far, and the one button that takes part. Part of
// the Garden's drawing chunk. Nothing here is solid.
import { spriteSize } from "../assets";
import { basket, garlands, lanternStand, pumpkin, skyLantern, snowman, snowMound, snowPartArt, snowPile } from "../content/festival-art";
import { itemOf } from "../content/items";
import { floorZ } from "../desk-layout";
import { INK } from "../outline";
import { h, svg } from "../dom";
import { partsOn, type FestivalView } from "../festivals";
import type { RoomView } from "../view-model";
import { BUNTING, FESTIVAL, FESTIVAL_SIDES, LANTERNS } from "./layout";
import { namer } from "./names";

/** How many segments of bunting hang from each of `BUNTING`: short of the fence's Decoration, and on past it. */
const RUNS = [3, 5];

const at = (el: HTMLElement, x: number, y: number, z?: number) => (Object.assign(el.style, { left: `${x}px`, top: `${y}px`, zIndex: z === undefined ? "" : String(z) }), el);
const sprite = (markup: string, x: number, y: number, z?: number) => at(h("span", { class: "prop", "aria-hidden": "true" }, svg(markup)), x, y, z);
/** A sprite with its bottom-centre at x, y. */
const stand = (markup: string, x: number, y: number, z?: number) => {
  const { w, h: hh } = spriteSize(markup);
  return sprite(markup, Math.round(x - w / 2), y - hh, z);
};
const box = (x: number, y: number, w: number, hh: number, style: Partial<CSSStyleDeclaration>, z?: number) =>
  at(h("div", { class: "bg", "aria-hidden": "true", style: { width: `${w}px`, height: `${hh}px`, ...style } }), x, y, z);
const named = (el: HTMLElement, name: string) => ((el.dataset.name = name), el);
/** Part of what the festival button takes part in: its art has the bold outline (check:sandbox looks for it). */
const use = (el: HTMLElement) => (el.classList.add("festival-use"), el);

/** What a Member brought is an item, drawn as it is in a list: its outline is its own. */
const item = (el: HTMLElement) => (el.classList.add("festival-item"), el);

/** What the Members brought, up to eight: rows of four with their feet at `FESTIVAL.y + rows[n]`, one row if that holds them. */
const items = (f: FestivalView, rows: [one: number, back: number, front: number]) =>
  f.entries.slice(0, 8).map((x, i) => item(stand(itemOf(x.kind!, x.size).art, FESTIVAL.x - 20 + (i % 4) * 13, FESTIVAL.y + (f.entries.length <= 4 ? rows[0] : rows[i < 4 ? 1 : 2]))));

/** What is on the ground: what lies flat under everyone, and what stands among them. */
function ground(f: FestivalView): { flat: HTMLElement[]; upright: HTMLElement[] } {
  const { x, y } = FESTIVAL;
  const sides = (markup: string) => FESTIVAL_SIDES.map((p, i) => named(stand(markup, p.x, p.y, floorZ(p.y)), `festival side ${i + 1}`));
  if (f.season === "spring") {
    const cloth = box(x - 29, y - 20, 58, 23, { background: "repeating-linear-gradient(90deg,#d8656e66 0 4px,transparent 4px 8px), repeating-linear-gradient(#d8656e66 0 4px,#fbf0e4 4px 8px)", border: "1px solid #a8454f", borderRadius: "2px" });
    const petals = [[-34, -12], [-31, 4], [-15, 7], [2, 6], [17, 8], [32, -2], [30, -22], [-24, -24], [38, 5], [-39, -3]].map(([dx, dy], i) => box(x + dx, y + dy, 2, 2, { background: i % 2 ? "#f9b6cd" : "#fff0f5", borderRadius: "50%" }));
    return { flat: [...petals, cloth, ...items(f, [-3, -8, 2]), use(stand(basket, x + 23, y + 3))], upright: [] };
  }
  if (f.season === "autumn") {
    const z = floorZ(y - 4);
    const table = [
      ...[-25, 22].map((dx) => use(box(x + dx, y - 8, 3, 8, { background: "#65402c", boxShadow: `inset 0 0 0 1px ${INK}` }, z))),
      use(box(x - 28, y - 12, 56, 6, { background: "#a8754a", border: `1px solid ${INK}`, borderRadius: "1px" }, z)),
      box(x - 24, y - 11, 48, 3, { background: "#f4e3c4" }, z),
    ];
    const served = items(f, [-9, -11, -6]).map((el, i) => ((el.style.zIndex = String(z + (i < 4 ? 0 : 1))), el));
    return { flat: [], upright: [...table, ...served, ...sides(pumpkin)] };
  }
  if (f.season === "summer") return { flat: [box(x - 14, y - 6, 28, 8, { background: "#ffd34d33", borderRadius: "50%" })], upright: [use(stand(lanternStand, x, y - 2, floorZ(y - 2)))] };
  const z = floorZ(y - 2);
  // Before anyone, only the snow to build him from.
  const him = f.entries.length ? [stand(snowman, x, y - 2, z), ...partsOn(f).map((p) => stand(snowPartArt[p], x, y - 2, z))] : [stand(snowPile, x, y - 3, z)];
  for (const el of him) use(el);
  return { flat: [box(x - 17, y - 5, 34, 7, { background: "#d5dfee", borderRadius: "50%" })], upright: [...him, ...sides(snowMound)] };
}

export function festivalSpot(use: () => void, lantern: (uid: string) => void) {
  const layer = () => {
    const el = h("div", { class: "festival-dressing" });
    el.style.display = "contents";
    return el;
  };
  const dressing = layer();
  // The button is over the middle of it all, under anyone standing there.
  const button = h("button", { type: "button", class: "festival-thing", "data-name": "festival", "data-thing": "festival", hidden: true, onclick: use });
  const sky = layer();
  let shown = "";
  let last: RoomView | undefined;
  const name = namer(() => last, () => ((shown = ""), last && update(last)));
  function update(view: RoomView) {
    last = view;
    const f = view.festival;
    button.hidden = !f;
    const who = f?.entries.map((x) => name(x.uid)) ?? [];
    const key = f ? JSON.stringify([f.season, f.entries.map((x) => [x.uid, x.kind, x.size, x.wish, x.part]), who, FESTIVAL, BUNTING, FESTIVAL_SIDES, LANTERNS]) : "";
    if (key === shown) return;
    shown = key;
    if (!f) return void (dressing.replaceChildren(), sky.replaceChildren());
    const z = floorZ(FESTIVAL.y - 4);
    Object.assign(button.style, { left: `${FESTIVAL.x - 22}px`, top: `${FESTIVAL.y - 20}px`, zIndex: String(f.season === "spring" ? 1 : z + 2) });
    button.setAttribute("aria-label", `${f.name}. ${who.length ? `Taken part: ${new Intl.ListFormat("en-GB").format(who)}` : "Nobody has taken part yet"}`);
    const bunting = BUNTING.map((p, i) => {
      const el = named(at(h("span", { class: "prop bunting", "aria-hidden": "true" }, ...Array.from({ length: RUNS[i] }, () => svg(garlands[f.season]))), p.x, p.y), `bunting ${i + 1}`);
      el.style.display = "flex";
      return el;
    });
    const { flat, upright } = ground(f);
    for (const el of flat) el.style.zIndex = "1";
    dressing.replaceChildren(...bunting, ...flat, ...upright);
    // Over the Lighting, so they glow at night.
    sky.replaceChildren(
      ...(f.season !== "summer" ? [] : f.entries.slice(-LANTERNS.length)).map((x, i) => {
        const el = h("button", { type: "button", class: "sky-lantern", "data-name": `lantern ${i + 1}`, "data-lantern": x.uid, "aria-label": `Lantern from ${name(x.uid)}: ${x.wish}`, onclick: () => lantern(x.uid) }, svg(skyLantern));
        el.style.animationDelay = `${-i * 0.9}s`;
        return at(el, LANTERNS[i].x, LANTERNS[i].y);
      }),
    );
  }
  return { els: [dressing, button, sky], update };
}
