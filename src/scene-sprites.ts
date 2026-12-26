// The small DOM builders the Room's scene is drawn with.
import { actionArt, icons, spriteSize } from "./assets";
import { floorZ } from "./desk-layout";
import { h, svg } from "./dom";
import { drinkInfo } from "./drinks";
import type { MemberView } from "./view-model";

export const place = (el: HTMLElement, x: number, y: number, z?: number) =>
  Object.assign(el.style, { left: `${x}px`, top: `${y}px` }, z === undefined ? {} : { zIndex: String(Math.round(z)) });
export const sprite = (markup: string, cls = "prop") => {
  const s = h("span", { class: cls });
  s.append(svg(markup));
  return s;
};
/** A floor-standing sprite with its feet (bottom-centre) at x, y. */
export const stand = (markup: string, x: number, y: number, cls?: string) => {
  const s = sprite(markup, cls), { w, h: hh } = spriteSize(markup);
  place(s, Math.round(x - w / 2), y - hh, floorZ(y));
  return s;
};
/** Tags an item for the dev Layout Editor's notes; a Desk prop also by its `propPlaces` key. */
export const named = (el: HTMLElement, name: string, prop = false) => {
  el.dataset.name = name;
  if (prop) el.dataset.prop = name;
  return el;
};

export function mugSprite() {
  const el = h("span", { class: "mug-sprite" }, h("span", { class: "mug-fill" }));
  el.append(svg(icons.mug));
  return el;
}

export function setMug(el: HTMLElement, mug: MemberView["mug"]) {
  el.style.setProperty("--level", String(mug.level));
  el.style.setProperty("--drink", drinkInfo[mug.drink].color);
  el.classList.toggle("cooled", mug.cooled);
}

export function bottleSprite() {
  const el = h("span", { class: "bottle-sprite" }, h("span", { class: "bottle-fill" }));
  el.append(svg(icons.bottle));
  return el;
}

export function setBottle(el: HTMLElement, bottle: MemberView["bottle"]) {
  el.style.setProperty("--level", String(bottle.level));
}

export const setLevel = (s: HTMLElement, level: number) => s.style.setProperty("--level", String(level));

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** An Action or Reaction icon, drawn at its 16x16 size; CSS doubles it on the Send buttons and halves it in the Room. */
export function actionIcon(kind: string) {
  const el = h("span", { class: "icon", "aria-hidden": "true" });
  const markup = actionArt[kind]?.icon;
  if (markup) el.append(svg(markup));
  else el.textContent = "?";
  return el;
}

/** Restarts the one-shot animation class `cls` on `s`, until its keyframes (also named `cls`) end. */
export const replay = (s: HTMLElement, cls: string) => {
  s.classList.remove(cls);
  void s.offsetWidth;
  s.classList.add(cls);
  const end = (e: AnimationEvent) => {
    if (e.animationName !== cls) return;
    s.classList.remove(cls);
    s.removeEventListener("animationend", end);
  };
  s.addEventListener("animationend", end);
};
