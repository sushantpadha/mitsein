// Draws the Room from the view model: floor, Desks, chairs, monitors,
// Characters and name tags, as absolutely positioned DOM in a 176x144
// logical area scaled by a whole number.
import { accessories, bases, furniture, type Slot } from "./assets";
import { deskLayout } from "./desk-layout";
import { h, svg } from "./dom";
import type { Character } from "./room-client";
import type { MemberView, RoomView } from "./view-model";

export const TILE = 16;
export const ROOM_W = 11 * TILE;
export const ROOM_H = 9 * TILE;

const px = (tiles: number) => `${tiles * TILE}px`;

export function characterSprite(c: Character | undefined) {
  const el = h("span", { class: "sprite character", style: { color: c?.tint ?? "#f2c48d" } });
  el.append(svg(bases[c?.base ?? "cat"] ?? bases.cat));
  for (const slot of ["neck", "face", "head"] as Slot[]) {
    const item = c && (accessories[slot] as Record<string, { svg: string }>)[c[slot]];
    if (item) el.append(svg(item.svg));
  }
  return el;
}

export interface SceneHandlers {
  onSelect?(uid: string): void;
}

export function renderScene(view: RoomView, handlers: SceneHandlers = {}) {
  const scene = h("div", { class: "scene", role: "group", "aria-label": `${view.name} Room` });
  const spots = deskLayout(view.members.length);
  view.members.forEach((m, i) => {
    const spot = spots[i];
    if (!spot) return;
    const { desk, seat, shape, facing } = spot;
    const deskEl = h("div", {
      class: `desk desk-${shape}${m.isMe ? " mine" : ""}`,
      style: { left: px(desk.x), top: px(desk.y), width: px(desk.w), height: px(desk.h) },
    });
    deskEl.append(svg(furniture[shape]));
    const monitor = h("span", { class: "monitor" });
    monitor.append(svg(furniture.monitor));
    deskEl.append(monitor);
    scene.append(deskEl);

    const chair = h("span", { class: "chair", style: { left: px(seat.x), top: px(seat.y + 0.4) } });
    chair.append(svg(furniture.chair));
    scene.append(chair);

    scene.append(characterButton(m, seat, facing, handlers));
  });
  return scene;
}

function characterButton(m: MemberView, seat: { x: number; y: number }, facing: string, handlers: SceneHandlers) {
  const btn = h(
    "button",
    {
      class: `character-btn face-${facing}${m.isMe ? " me" : ""}`,
      style: { left: px(seat.x), top: px(seat.y) },
      "aria-label": m.isMe ? `${m.name} (you)` : m.name,
      "data-uid": m.uid,
      onclick: () => handlers.onSelect?.(m.uid),
    },
    characterSprite(m.character),
    h("span", { class: "name-tag" }, m.name),
  );
  return btn;
}

/** Largest whole-number scale at which the Room fits `w` x `h`. */
export const fitScale = (w: number, hgt: number) => Math.max(1, Math.floor(Math.min(w / ROOM_W, hgt / ROOM_H)));
