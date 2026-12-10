// Draws the Room from the view model: floor, Desks, chairs, monitors,
// Characters, Mugs and name tags, as absolutely positioned DOM in a 176x144
// logical area scaled by a whole number. Elements are kept per Member and
// updated in place, so animations survive the once-a-second refresh.
import { accessories, actionArt, bases, furniture, icons, type Slot } from "./assets";
import { breakRoute, breakSpot } from "./desk-layout";
import { h, svg } from "./dom";
import type { Character } from "./room-client";
import type { EventView, MemberView, RoomView } from "./view-model";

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
  /** Tapped an Action bubble over my own Character. */
  onBubble(pending: MemberView["pending"][number]): void;
}

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const glyph = (kind: string) => actionArt[kind]?.glyph ?? "?";

interface Parts {
  desk: HTMLButtonElement;
  chair: HTMLElement;
  character: HTMLButtonElement;
  sprite: HTMLElement;
  tag: HTMLElement;
  mug: HTMLButtonElement;
  bubbles: HTMLElement;
  marshmallow: HTMLElement;
  key: string;
  bubbleKey: string;
  /** Where the Character is or is heading: its seat or its Break spot. */
  place?: "seat" | "break";
  walk?: number;
  refilledAt?: number;
}

export function createScene(handlers: SceneHandlers) {
  const el = h("div", { class: "scene", role: "group" });
  const parts = new Map<string, Parts>();

  function partsFor(m: MemberView): Parts {
    let p = parts.get(m.uid);
    if (p) return p;
    const desk = h("button", { class: "desk", onclick: () => handlers.onSelect(m.uid) });
    const chair = h("span", { class: "chair" });
    chair.append(svg(furniture.chair));
    const tag = h("span", { class: "name-tag" });
    const character = h("button", { class: "character-btn", onclick: () => handlers.onSelect(m.uid) }, tag);
    const marshmallow = h("span", { class: "marshmallow", "aria-hidden": "true" });
    const mug = h("button", { class: "mug", onclick: () => (m.isMe ? handlers.onRefill() : handlers.onSelect(m.uid)) }, mugSprite(), marshmallow);
    const bubbles = h("div", { class: "bubbles" });
    p = { desk, chair, character, sprite: h("span"), tag, mug, bubbles, marshmallow, key: "", bubbleKey: "" };
    character.prepend(p.sprite);
    el.append(desk, chair, character, mug, bubbles);
    parts.set(m.uid, p);
    return p;
  }

  function walk(p: Parts, route: { x: number; y: number }[], end: { x: number; y: number }) {
    clearInterval(p.walk);
    p.walk = undefined;
    const put = (t: { x: number; y: number }) => Object.assign(p.character.style, { left: px(t.x), top: px(t.y) });
    if (!route.length) return put(end);
    if (reducedMotion()) {
      p.character.classList.add("fading");
      setTimeout(() => (put(end), p.character.classList.remove("fading")), 400);
      return;
    }
    let i = 0;
    p.walk = window.setInterval(() => {
      put(route[i++]);
      if (i >= route.length) {
        clearInterval(p.walk);
        p.walk = undefined;
      }
    }, 220);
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
        p.chair.classList.toggle("mine", m.isMe);
        const spot = breakSpot(view.members.indexOf(m));
        const place = m.timer.phase === "break" ? "break" : "seat";
        if (place !== p.place) {
          const route = breakRoute(seat, spot);
          // Snap on first sight; otherwise step tile by tile (or fade).
          walk(p, p.place === undefined ? [] : place === "break" ? route : route.reverse(), place === "break" ? spot : seat);
          p.place = place;
        } else if (p.walk === undefined) {
          const at = place === "break" ? spot : seat;
          Object.assign(p.character.style, { left: px(at.x), top: px(at.y) });
        }
        p.character.className = `character-btn face-${p.walk !== undefined ? "down" : place === "break" ? "down" : facing} presence-${m.presence}${place === "break" ? " on-break" : ""}${m.isMe ? " me" : ""}${selected === m.uid ? " selected" : ""}`;
        p.character.setAttribute(
          "aria-label",
          `${m.name}${m.isMe ? " (you)" : ""}, ${presenceLabel(m, now)}${m.isMe ? "" : selected === m.uid ? ", selected" : ", select"}`,
        );
        if (!m.isMe) p.character.setAttribute("aria-pressed", String(selected === m.uid));
        p.tag.textContent = m.name;
        p.desk.setAttribute("aria-label", m.isMe ? "Your Desk" : `${m.name}'s Desk, select ${m.name}`);

        // The Mug sits on the Desk, at the end nearest the Character.
        const mugX = shape === "bar" ? desk.x + desk.w - 0.7 : facing === "right" ? desk.x + 0.15 : desk.x + desk.w - 0.6;
        const mugY = shape === "bar" ? desk.y - 0.25 : desk.y + 0.1;
        Object.assign(p.mug.style, { left: px(mugX), top: px(mugY) });
        setMug(p.mug, m.mug);
        const pct = Math.round(m.mug.level * 100);
        p.mug.setAttribute("aria-label", m.isMe ? `Your Mug, ${pct}% full. Refill` : `${m.name}'s Mug, ${m.mug.cold ? "cold" : `${pct}% full`}`);

        p.marshmallow.hidden = !m.mug.marshmallow;

        // Unreacted Actions stack over the receiver ("♥ ×3"). Mine are buttons.
        Object.assign(p.bubbles.style, { left: `calc(${p.character.style.left} + 8px)`, top: `calc(${p.character.style.top} - 9px)` });
        const bubbleKey = JSON.stringify(m.pending);
        if (bubbleKey !== p.bubbleKey) {
          p.bubbleKey = bubbleKey;
          p.bubbles.replaceChildren(
            ...m.pending.map((g) => {
              const text = `${glyph(g.kind)}${g.count > 1 ? `×${g.count}` : ""}`;
              const label = `${actionArt[g.kind]?.label ?? g.kind}${g.count > 1 ? ` ×${g.count}` : ""}`;
              return m.isMe
                ? h("button", { class: "bubble", "aria-label": `${label} for you. React`, onclick: () => handlers.onBubble(g) }, text)
                : h("span", { class: "bubble", role: "img", "aria-label": `${label} for ${m.name}` }, text);
            }),
          );
        }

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
        p.bubbles.remove();
        clearInterval(p.walk);
        parts.delete(uid);
      }
    },
    /** Plays an Action or Reaction flying from sender to receiver, then popping. */
    fly(e: EventView, view: RoomView) {
      const from = view.members.find((m) => m.uid === e.from)?.spot.seat;
      const to = view.members.find((m) => m.uid === e.to)?.spot.seat;
      if (!from || !to) return;
      const at = (s: { x: number; y: number }) => ({ left: `${s.x * TILE + 8}px`, top: `${s.y * TILE + 2}px` });
      const pop = () => {
        const p = h("span", { class: `pop ${e.type}`, style: at(to), "aria-hidden": "true" }, glyph(e.kind));
        el.append(p);
        setTimeout(() => p.remove(), 1200);
      };
      if (reducedMotion()) return pop();
      const shot = h("span", { class: `projectile ${e.type}`, style: at(from), "aria-hidden": "true" }, glyph(e.kind));
      el.append(shot);
      const win = el.ownerDocument.defaultView ?? window;
      win.requestAnimationFrame(() =>
        win.requestAnimationFrame(() => {
          Object.assign(shot.style, at(to));
          setTimeout(() => (shot.remove(), pop()), 700);
        }),
      );
    },
  };
}

/** Largest whole-number scale at which the Room fits `w` x `h`. */
export const fitScale = (w: number, hgt: number) => Math.max(1, Math.floor(Math.min(w / ROOM_W, hgt / ROOM_H)));
