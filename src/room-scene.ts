// Draws the Room from the view model: floor, Desks, chairs, monitors,
// Characters, Mugs and name tags, as absolutely positioned DOM in a 176x144
// logical area scaled by a whole number. Elements are kept per Member and
// updated in place, so animations survive the once-a-second refresh.
import { accessories, bases, furniture, icons, type Slot } from "./assets";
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

export function mugSprite() {
  const el = h("span", { class: "mug-sprite" }, h("span", { class: "mug-fill" }));
  el.append(svg(icons.mug));
  return el;
}

export function setMug(el: HTMLElement, mug: MemberView["mug"]) {
  el.style.setProperty("--level", String(mug.level));
  el.classList.toggle("cold", mug.cold);
}

export const presenceLabel = (m: MemberView, now: number) =>
  m.presence === "online" ? "Online" : m.presence === "away" ? "Away" : m.lastSeen ? `Offline, last here ${ago(now - m.lastSeen)}` : "Offline";

export function ago(ms: number) {
  const min = Math.round(ms / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  return hr < 48 ? `${hr}h ago` : `${Math.round(hr / 24)}d ago`;
}

export interface SceneHandlers {
  onSelect(uid: string): void;
  onRefill(): void;
}

interface Parts {
  desk: HTMLElement;
  chair: HTMLElement;
  character: HTMLButtonElement;
  sprite: HTMLElement;
  tag: HTMLElement;
  mug: HTMLButtonElement;
  key: string;
  refilledAt?: number;
}

export function createScene(handlers: SceneHandlers) {
  const el = h("div", { class: "scene", role: "group" });
  const parts = new Map<string, Parts>();

  function partsFor(m: MemberView): Parts {
    let p = parts.get(m.uid);
    if (p) return p;
    const desk = h("div", { class: "desk" });
    const chair = h("span", { class: "chair" });
    chair.append(svg(furniture.chair));
    const tag = h("span", { class: "name-tag" });
    const character = h("button", { class: "character-btn", onclick: () => handlers.onSelect(m.uid) }, tag);
    const mug = h("button", { class: "mug", onclick: () => (m.isMe ? handlers.onRefill() : handlers.onSelect(m.uid)) }, mugSprite());
    p = { desk, chair, character, sprite: h("span"), tag, mug, key: "" };
    character.prepend(p.sprite);
    el.append(desk, chair, character, mug);
    parts.set(m.uid, p);
    return p;
  }

  return {
    el,
    update(view: RoomView, selected: string | null, now: number) {
      el.setAttribute("aria-label", `${view.name} Room`);
      const seen = new Set<string>();
      for (const m of view.members) {
        seen.add(m.uid);
        const p = partsFor(m);
        const { desk, seat, shape, facing } = m.spot;
        // Rebuild the Desk and sprite only when what they show changes.
        const key = JSON.stringify([shape, desk, m.character]);
        if (key !== p.key) {
          p.key = key;
          p.desk.className = `desk desk-${shape}`;
          Object.assign(p.desk.style, { left: px(desk.x), top: px(desk.y), width: px(desk.w), height: px(desk.h) });
          const monitor = h("span", { class: "monitor" });
          monitor.append(svg(furniture.monitor));
          p.desk.replaceChildren(svg(furniture[shape]), monitor);
          const sprite = characterSprite(m.character);
          p.sprite.replaceWith(sprite);
          p.sprite = sprite;
        }
        Object.assign(p.chair.style, { left: px(seat.x), top: px(seat.y + 0.4) });
        Object.assign(p.character.style, { left: px(seat.x), top: px(seat.y) });
        p.character.className = `character-btn face-${facing} presence-${m.presence}${m.isMe ? " me" : ""}${selected === m.uid ? " selected" : ""}`;
        p.character.setAttribute(
          "aria-label",
          `${m.name}${m.isMe ? " (you)" : ""}, ${presenceLabel(m, now)}${m.isMe ? "" : selected === m.uid ? ", selected" : ", select"}`,
        );
        if (!m.isMe) p.character.setAttribute("aria-pressed", String(selected === m.uid));
        p.tag.textContent = m.name;

        // The Mug sits on the Desk, at the end nearest the Character.
        const mugX = shape === "bar" ? desk.x + desk.w - 0.7 : facing === "right" ? desk.x + 0.15 : desk.x + desk.w - 0.6;
        const mugY = shape === "bar" ? desk.y - 0.25 : desk.y + 0.1;
        Object.assign(p.mug.style, { left: px(mugX), top: px(mugY) });
        setMug(p.mug, m.mug);
        const pct = Math.round(m.mug.level * 100);
        p.mug.setAttribute("aria-label", m.isMe ? `Your Mug, ${pct}% full. Refill` : `${m.name}'s Mug, ${m.mug.cold ? "cold" : `${pct}% full`}`);

        // A Refill plays a short drinking animation, on every client.
        const refilledAt = m.mug.refilledAt;
        if (p.refilledAt !== undefined && refilledAt !== undefined && refilledAt > p.refilledAt) {
          const sprite = p.sprite;
          sprite.classList.remove("drinking");
          void sprite.offsetWidth;
          sprite.classList.add("drinking");
          setTimeout(() => sprite.classList.remove("drinking"), 1500);
        }
        p.refilledAt = refilledAt;
      }
      for (const [uid, p] of parts) {
        if (seen.has(uid)) continue;
        p.desk.remove();
        p.chair.remove();
        p.character.remove();
        p.mug.remove();
        parts.delete(uid);
      }
    },
    /** The Character button for a Member, for animations. */
    characterOf: (uid: string) => parts.get(uid)?.character,
  };
}

/** Largest whole-number scale at which the Room fits `w` x `h`. */
export const fitScale = (w: number, hgt: number) => Math.max(1, Math.floor(Math.min(w / ROOM_W, hgt / ROOM_H)));
