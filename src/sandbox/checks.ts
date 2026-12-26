// What `npm run check:sandbox` asks each scene's page, besides watching its console and requests.
// A new page-side check is a function here returning its problems.

import { decorPlaces } from "../decor";
import { ROOM_W } from "../desk-layout";
import { gardenFloor, gardenSpots } from "../garden/layout";
import { farmFloor, farmSpots } from "../farm/layout";
import type { SceneId } from "../layout-registry";
import { nearest } from "../paths";
import { sceneFloor } from "../places";
import type { RoomTheme } from "../room-client";
import { isDark } from "../outline";
import { pickThing, REACH, sceneThings, thingsOnScreen } from "../things";

const CONTROLS = 'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [tabindex]';

/** Visible text, leaving out what's hidden from assistive technology. */
function textOf(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (!(node instanceof Element) || node.getAttribute("aria-hidden") === "true") return "";
  return node.getAttribute("aria-label") ?? node.getAttribute("alt") ?? Array.from(node.childNodes, textOf).join("");
}

function nameOf(el: Element) {
  const labelledBy = (el.getAttribute("aria-labelledby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent ?? "");
  const labels = Array.from((el as HTMLInputElement).labels ?? [], textOf);
  const ownText = el.matches('button, a, summary, [role="button"]') ? textOf(el) : "";
  const value = el.matches('input[type="button"], input[type="submit"]') ? (el as HTMLInputElement).value : "";
  return [...labelledBy, el.getAttribute("aria-label"), ...labels, ownText, value, el.getAttribute("title"), el.getAttribute("placeholder")].some((s) => s?.trim());
}

function unlabelled() {
  return [...document.querySelectorAll(CONTROLS)]
    .filter((el) => el.getClientRects().length && el.checkVisibility({ visibilityProperty: true }) && !nameOf(el))
    .map((el) => `unlabelled control: ${el.outerHTML.slice(0, 120)}`);
}

/** The page never scrolls sideways. */
function scrollsSideways() {
  const { scrollWidth, clientWidth } = document.documentElement;
  return scrollWidth > clientWidth ? [`page scrolls sideways by ${scrollWidth - clientWidth}px`] : [];
}

/** A popup stays on the screen, with nothing in it cut off sideways. */
function popupsOffScreen() {
  const { clientWidth: w, clientHeight: h } = document.documentElement;
  return [...document.querySelectorAll(".popup")].flatMap((el) => {
    const r = el.getBoundingClientRect();
    const scroll = el.querySelector(".popup-scroll")!;
    // A card in the drawer scrolls with it, so only its sides can be off.
    const out = r.left < 0 || r.right > w || (!el.closest(".docked .drawer") && (r.top < 0 || r.bottom > h));
    return [
      ...(out ? [`popup off screen: ${el.getAttribute("aria-label")}`] : []),
      ...(scroll.scrollWidth > scroll.clientWidth ? [`popup content cut off: ${el.getAttribute("aria-label")}`] : []),
    ];
  });
}

/** Every thing in the scene can be walked to, and a tap on its centre means it; so can every spot in the Garden and on the Farm. */
function things() {
  const scene = document.querySelector<HTMLElement>(".room-screen .scene");
  if (!scene) return [];
  const c = thingsOnScreen(scene);
  if (!c) return ["no things to check: my Desk isn't in the scene"];
  const view = (scene.dataset.view ?? "room") as SceneId;
  const floor = sceneFloor(view, c.desks, (scene.dataset.theme ?? "lofi") as RoomTheme);
  const frame = scene.getBoundingClientRect(), k = frame.width / ROOM_W;
  const spots = ([["Garden", gardenFloor(), gardenSpots()], ["Farm", farmFloor(), farmSpots()]] as const).flatMap(([where, f, all]) =>
    all.flatMap(([name, s]) => (Math.hypot(nearest(f, s).x - s.x, nearest(f, s).y - s.y) > 2 ? [`${where} spot can't be stood on: ${name}`] : [])),
  );
  if (view === "garden" && !scene.querySelector('[data-name="pond"]')) spots.push("the Garden isn't drawn");
  if (view === "farm" && !scene.querySelector('[data-name="barn"]')) spots.push("the Farm isn't drawn");
  return [...spots, ...sceneThings[view].flatMap((t) => {
    const out: string[] = [];
    const el = scene.querySelector<HTMLElement>(`[data-thing="${t.id}"]`);
    if (!el) return [`thing missing: ${t.label}`];
    // A seat is a step off the floor.
    for (const s of t.spots(c)) {
      const q = nearest(floor, s);
      if (Math.hypot(q.x - s.x, q.y - s.y) > STEP_OFF) out.push(`can't be reached on foot: ${t.label}`);
    }
    // Away, the Merchant's spot holds only its trail, which a floor tap ignores.
    if (t.id === "merchant" && !el.classList.contains("here")) {
      const r = el.getBoundingClientRect();
      if (r.height < 22) out.push(`the Merchant's trail is too small to press: ${Math.round(r.height)} px`);
      const hit = document.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2).find((e) => scene.contains(e));
      if (!el.contains(hit ?? null)) out.push("a press on the Merchant's trail misses it");
      return out;
    }
    // Out of its weekend there is nothing there.
    if (t.id === "festival" && el.hidden) return out;
    const b = t.box(c), mid = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
    // What a tap there lands on, under any popup. A Character there is selected, which is meant.
    const hit = document.elementsFromPoint(frame.x + mid.x * k, frame.y + mid.y * k).find((e) => scene.contains(e));
    if (hit?.closest(".character-btn:not(.me)")) return out;
    const button = hit?.closest<HTMLElement>('button:not(.character-btn.me), [role="button"]');
    // A thing takes its own tap; on anything else the floor tap picks.
    const got = button ? button.dataset.thing : pickThing(sceneThings[view], c, "break", mid, REACH / k)?.id;
    if (got !== t.id) out.push(`a tap on the centre of ${t.label} ${button && !got ? `hits ${button.getAttribute("aria-label")}` : `picks ${got ?? "the floor"}`}`);
    return out;
  })];
}
/** How far from the open floor a standing spot may be. Seats are a step off it; the top Desk of 3 is the furthest, against the wall. */
const STEP_OFF = 25;

/** Each Decoration shown takes its own tap (a Character standing on it aside) except a rug, and its spot can be walked to. */
function decorations() {
  const scene = document.querySelector<HTMLElement>(".room-screen .scene");
  const c = scene && thingsOnScreen(scene);
  if (!scene || !c) return [];
  const view = (scene.dataset.view ?? "room") as SceneId;
  const floor = sceneFloor(view, c.desks, (scene.dataset.theme ?? "lofi") as RoomTheme);
  return decorPlaces.flatMap((p) => {
    const el = scene.querySelector<HTMLElement>(`[data-decor="${p.id}"]`);
    if (p.scene !== view || !el?.getClientRects().length) return [];
    const q = nearest(floor, p.spot);
    const out = Math.hypot(q.x - p.spot.x, q.y - p.spot.y) > 2 ? [`can't be reached on foot: ${p.label}`] : [];
    const r = el.getBoundingClientRect();
    const hit = document.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2).find((e) => scene.contains(e));
    if (p.slot === "rug") {
      if (hit?.closest("[data-decor]") === el) out.push(`the rug at ${p.label} takes a tap meant for the floor`);
    } else if (!hit?.closest(`.character-btn, [data-mark="${p.id}"]`) && hit?.closest("[data-decor]") !== el) out.push(`a tap on the Decoration at ${p.label} misses it`);
    return out;
  });
}

/** What may have a bold outline besides the usable things: Characters, Desks and what is on them, Plots, Decorations and effects. */
const BOLD_OK = '.party, [data-thing], [data-decor], .character-btn, .desk, .plot, .plot-fx, .animal-fx, .animal-paw, .animal-ball, .animal-gift, .cooking-pot, .sky-lantern, .festival-use, .festival-item, .door-letter, .rod, .football, .chair, .paws, .held, .door-sign, .game-badge, .sticker, .icon';
/** The first colour in a computed CSS colour list, last layer first: whether it is near-black. */
const darkCss = (value: string) => {
  const m = [...value.matchAll(/rgb\((\d+), (\d+), (\d+)\)/g)].at(-1);
  return !!m && isDark(`#${[1, 2, 3].map((i) => (+m[i]).toString(16).padStart(2, "0")).join("")}`);
};

/** The outline rule: what is usable has the bold edge, and no other object in the scene does. */
function outlines() {
  const scene = document.querySelector<HTMLElement>(".room-screen .scene");
  if (!scene) return [];
  const shown = (el: Element) => el.getClientRects().length > 0;
  const out: string[] = [];
  for (const el of scene.querySelectorAll<HTMLElement>("[data-thing]")) {
    const id = el.dataset.thing!;
    if (!shown(el) || id.startsWith("plot-") || id === "festival" || (id === "merchant" && !el.classList.contains("here"))) continue;
    if (id === "pond") {
      const water = scene.querySelector<HTMLElement>('.bg[data-name="pond"]');
      if (!water || !darkCss(getComputedStyle(water).boxShadow)) out.push("the Pond's bank has no bold outline");
    } else if (!el.querySelector('svg[data-edge="bold"]')) out.push(`no bold outline on ${el.getAttribute("aria-label") ?? id}`);
  }
  for (const el of scene.querySelectorAll<HTMLElement>(".festival-use")) {
    if (!shown(el)) continue;
    const css = getComputedStyle(el);
    if (!(el.querySelector('svg[data-edge="bold"]') || darkCss(css.borderTopColor) || darkCss(css.boxShadow))) out.push(`no bold outline on the festival's ${el.dataset.name ?? "art"}`);
  }
  for (const svg of scene.querySelectorAll<SVGElement>('svg[data-edge="bold"]'))
    if (shown(svg) && !svg.closest(BOLD_OK)) out.push(`bold outline on scenery: ${svg.closest("[data-name]")?.getAttribute("data-name") ?? svg.parentElement?.className ?? "?"}`);
  return [...new Set(out)];
}

/** A tap on another Member's Character must hit its button (which opens the send menu), never the floor under it, which would start a walk. And no text floats over a Character. */
function characterTaps() {
  const scene = document.querySelector<HTMLElement>(".room-screen .scene");
  if (!scene) return [];
  const out: string[] = [];
  if (scene.querySelector(".bubbles, .bubble")) out.push("a text bubble floats over a Character");
  for (const el of scene.querySelectorAll<HTMLElement>(".character-btn:not(.me)")) {
    if (!el.getClientRects().length) continue;
    const r = el.getBoundingClientRect();
    const hit = document.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2).find((e) => e.closest(".scene") && !e.closest(".popups"));
    if (!hit?.closest("button, a, [role=button], .tappable")) out.push(`a tap on ${el.dataset.name ?? "a Character"} would reach the floor and start a walk`);
  }
  return out;
}

/** The sign of a Focus is for reading: it covers no Character and nothing to press in the scene. */
function signClear() {
  const sign = document.querySelector<HTMLElement>(".room-screen .focus-sign:not([hidden])");
  if (!sign) return [];
  const s = sign.getBoundingClientRect();
  return [...document.querySelectorAll<HTMLElement>(".room-screen .scene :is(.character-btn, button, [data-thing], [data-decor])")].flatMap((el) => {
    const r = el.getBoundingClientRect();
    const over = el.getClientRects().length && r.x < s.right && r.right > s.x && r.y < s.bottom && r.bottom > s.y;
    return over ? [`the sign covers ${el.getAttribute("aria-label") ?? el.dataset.name}`] : [];
  });
}

export const pageChecks: (() => string[])[] = [unlabelled, scrollsSideways, popupsOffScreen, things, decorations, outlines, characterTaps, signClear];
