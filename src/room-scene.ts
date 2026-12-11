// Draws the Room from the view model: the Lofi-night backdrop, fixed
// furniture, Desks with their props, chairs, Characters, Mugs, Water Bottles,
// the Football and name tags, as absolutely positioned DOM in a 176x144
// logical area scaled by a whole number. Elements are kept per Member and
// updated in place, so animations survive the once-a-second refresh.
// Stacking: everything on the floor gets z-index = its feet's y.
import { accessories, actionArt, bases, deskProps, furniture, icons, spriteSize, type AccessoryPlace } from "./assets";
import {
  COUCH, couchSpot, DESK_H, footballFloor, footballSpot, iso, kickTarget, propPlaces, REFILL_MACHINE, REFILL_SPOT, ROOM_H, ROOM_W, roll, route, standSpot, steps,
  WALL, WATER_SPOT, WATER_STATION,
} from "./desk-layout";
import { h, svg } from "./dom";
import type { Character } from "./room-client";
import type { EventView, MemberView, RoomView } from "./view-model";

export { ROOM_H, ROOM_W };

type Pt = { x: number; y: number };

export function characterSprite(c: Character | undefined) {
  const el = h("span", { class: "sprite character", style: { color: c?.tint ?? "#f2c48d" } });
  el.append(svg(bases[c?.base ?? "cat"] ?? bases.cat));
  for (const place of ["neck", "face", "head"] as AccessoryPlace[]) {
    const item = c && (accessories[place] as Record<string, { svg: string }>)[c[place]];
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

export function bottleSprite() {
  const el = h("span", { class: "bottle-sprite" }, h("span", { class: "bottle-fill" }));
  el.append(svg(icons.bottle));
  return el;
}

export function setBottle(el: HTMLElement, bottle: MemberView["bottle"]) {
  el.style.setProperty("--level", String(bottle.level));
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
  /** Tapped the Football while my Break Activity is Football: its roll, bounce points then resting spot (Room px, its feet). */
  onKick?(path: Pt[]): void;
}

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** An Action or Reaction icon, drawn at its 16x16 size; CSS doubles it on the Send buttons. */
export function actionIcon(kind: string) {
  const el = h("span", { class: "icon", "aria-hidden": "true" });
  const markup = actionArt[kind]?.icon;
  if (markup) el.append(svg(markup));
  else el.textContent = "?";
  return el;
}

const place = (el: HTMLElement, x: number, y: number, z?: number) =>
  Object.assign(el.style, { left: `${x}px`, top: `${y}px` }, z === undefined ? {} : { zIndex: String(Math.round(z)) });
const sprite = (markup: string, cls = "prop") => {
  const s = h("span", { class: cls });
  s.append(svg(markup));
  return s;
};
/** A floor-standing sprite with its feet (bottom-centre) at x, y. */
const stand = (markup: string, x: number, y: number, cls?: string) => {
  const s = sprite(markup, cls), { w, h: hh } = spriteSize(markup);
  place(s, Math.round(x - w / 2), y - hh, y);
  return s;
};
/** Puts a Desk sprite at its (u, v) place inside the Desk box. */
const onDesk = (el: HTMLElement, markup: string, [u, v]: readonly [number, number]) => {
  const p = iso(u, v), { w, h: hh } = spriteSize(markup);
  place(el, Math.round(p.x - w / 2), Math.round(p.y - hh + 2), 10 + v);
  return el;
};

const bg = (style: Record<string, string>) => h("div", { class: "bg", style });
const WIN = { x: 52, y: 4, w: 72, h: 28 };
/** Theme A, Lofi night: planks, wall, a night window with moon and skyline, string lights, rug. */
function backdrop() {
  const buildings: [number, number, number][] = [[0, 9, 12], [8, 7, 18], [14, 10, 9], [23, 6, 21], [28, 9, 14], [36, 7, 11], [42, 8, 19], [49, 6, 8], [54, 9, 16], [62, 10, 12]]; // x, width, height
  return [
    bg({ inset: "0", background: "repeating-linear-gradient(90deg,#5b3d33 0 15px,#4f342c 15px 16px)" }),
    bg({ left: "0", top: "0", width: `${ROOM_W}px`, height: `${WALL}px`, background: "#3a2f4f", borderBottom: "2px solid #2a2238" }),
    bg({ left: `${WIN.x}px`, top: `${WIN.y}px`, width: `${WIN.w}px`, height: `${WIN.h}px`, background: "linear-gradient(#141a40,#3b3170 65%,#b0607a)" }),
    bg({ left: "104px", top: "6px", width: "6px", height: "6px", borderRadius: "50%", background: "#fff3c4", boxShadow: "0 0 6px #fff3c4" }),
    ...buildings.flatMap(([x, w, hh], i) => [
      bg({ left: `${WIN.x + x}px`, top: `${WIN.y + WIN.h - hh}px`, width: `${w}px`, height: `${hh}px`, background: i % 2 ? "#1b1733" : "#221d3d" }),
      bg({
        left: `${WIN.x + x + 1}px`, top: `${WIN.y + WIN.h - hh + 2}px`, width: `${w - 2}px`, height: `${hh - 3}px`,
        background: `repeating-conic-gradient(${i % 3 ? "#f5c66a" : "#ffe3a0"} 0 25%,transparent 0 100%) ${i % 2}px ${i % 3}px/2px 3px`,
        opacity: String(0.35 + (i % 3) * 0.15), maskImage: `linear-gradient(${90 + i * 37}deg,#000 30%,transparent 55%,#000 80%)`,
      }),
    ]),
    bg({ left: `${WIN.x - 2}px`, top: `${WIN.y - 2}px`, width: `${WIN.w + 4}px`, height: `${WIN.h + 4}px`, border: "2px solid #c9a27a" }),
    bg({ left: `${WIN.x + WIN.w / 2 - 1}px`, top: `${WIN.y}px`, width: "2px", height: `${WIN.h}px`, background: "#c9a27a" }),
    bg({ left: "4px", top: "1px", width: "168px", height: "2px", background: "repeating-linear-gradient(90deg,#ffd34d 0 1px,transparent 1px 9px,#f58fa8 9px 10px,transparent 10px 18px)" }),
    // The rug centres on the Couch's feet, not its drawing.
    bg({ left: `${COUCH.x - 10}px`, top: `${COUCH.feet - 13}px`, width: `${COUCH.w + 20}px`, height: "26px", borderRadius: "50%", background: "#7a4b6b", boxShadow: "inset 0 0 0 2px #9b6589" }),
  ];
}
const glow = () =>
  bg({ inset: "0", background: "radial-gradient(circle at 50% 55%,rgba(255,190,120,.22),transparent 60%), radial-gradient(circle at 50% 0%,rgba(140,120,255,.18),transparent 45%)", mixBlendMode: "screen", zIndex: "999", pointerEvents: "none" });

type Pose = "desk" | "couch" | "stand" | "play";
interface Parts {
  desk: HTMLElement;
  deskTop: HTMLButtonElement;
  chair: HTMLElement;
  character: HTMLButtonElement;
  sprite: HTMLElement;
  tag: HTMLElement;
  mug: HTMLButtonElement;
  bottle: HTMLElement;
  bubbles: HTMLElement;
  marshmallow: HTMLElement;
  deskKey: string;
  spriteKey: string;
  bubbleKey: string;
  /** Where the Character is heading, as a key; undefined until first sight. */
  goal?: string;
  pose: Pose;
  face: "left" | "right" | "front";
  /** Classes from presence, me and selection. */
  state: string;
  pos: Pt;
  /** A running walk interval or trip pause timeout. */
  walk?: number;
  walking: boolean;
  fading: boolean;
  mugAt?: number;
  bottleAt?: number;
  seen: boolean;
}

export function createScene(handlers: SceneHandlers) {
  const el = h("div", { class: "scene", role: "group" });
  const parts = new Map<string, Parts>();
  let last: RoomView | undefined;

  const ball = h("button", { class: "football", "aria-label": "Football", onclick: kick });
  ball.append(svg(furniture.football));
  let ballKey = "";
  let ballAt: Pt = { x: 0, y: 0 };
  const couch = sprite(furniture.couch);
  place(couch, COUCH.x, COUCH.y, COUCH.feet);
  el.append(
    ...backdrop(),
    stand(furniture.refillMachine, REFILL_MACHINE.x, REFILL_MACHINE.y),
    stand(furniture.waterStation, WATER_STATION.x, WATER_STATION.y),
    stand(furniture.tallPlant, 9, ROOM_H - 4),
    stand(furniture.tallPlant, ROOM_W - 9, ROOM_H - 4, "prop mirror"),
    couch,
    ball,
    glow(),
  );

  const myKickable = () => {
    const me = last?.members.find((m) => m.isMe);
    return !!me && me.timer.phase === "break" && me.activity === "football";
  };
  function kick() {
    if (!myKickable()) return;
    const desksBottom = Math.max(...last!.members.map((m) => m.spot.desk.y + DESK_H));
    handlers.onKick?.(roll(last!.football, kickTarget(last!.football), footballFloor(desksBottom)));
  }

  function partsFor(m: MemberView): Parts {
    let p = parts.get(m.uid);
    if (p) return p;
    const deskTop = h("button", { class: "desk-top", onclick: () => handlers.onSelect(m.uid) }, sprite(furniture.desk, "desk-art"));
    for (const [name, markup] of Object.entries(deskProps)) deskTop.append(onDesk(sprite(markup), markup, propPlaces[name as keyof typeof deskProps]));
    const marshmallow = h("span", { class: "marshmallow", "aria-hidden": "true" });
    const mug = h("button", { class: "mug", onclick: () => (m.isMe ? handlers.onRefill() : handlers.onSelect(m.uid)) }, mugSprite(), marshmallow);
    const bottle = h("span", { class: "bottle", role: "img" }, bottleSprite());
    onDesk(mug, icons.mug, propPlaces.mug);
    onDesk(bottle, icons.bottle, propPlaces.bottle);
    const desk = h("div", { class: "desk" }, deskTop, mug, bottle);
    const chair = sprite(furniture.chair, "chair");
    const tag = h("span", { class: "name-tag" });
    const character = h("button", { class: "character-btn", onclick: () => handlers.onSelect(m.uid) }, tag);
    const bubbles = h("div", { class: "bubbles" });
    p = {
      desk, deskTop, chair, character, sprite: h("span"), tag, mug, bottle, bubbles, marshmallow,
      deskKey: "", spriteKey: "", bubbleKey: "", pose: "desk", face: "front", state: "", pos: m.spot.atDesk,
      walking: false, fading: false, seen: false,
    };
    character.prepend(p.sprite);
    el.append(desk, chair, character, bubbles);
    parts.set(m.uid, p);
    return p;
  }

  function paint(p: Parts) {
    const pose = p.walking ? "walk" : p.pose;
    p.character.className = `character-btn pose-${pose} face-${p.face}${p.fading ? " fading" : ""} ${p.state}`;
  }

  function put(p: Parts, at: Pt) {
    p.pos = at;
    place(p.character, at.x, at.y, at.y + 24);
    place(p.bubbles, at.x + 8, at.y - 9);
  }

  /** Walks along `waypoints` a few px per frame (or fades there), then calls `then`. */
  function walk(p: Parts, waypoints: Pt[], then?: () => void) {
    clearInterval(p.walk);
    p.walk = undefined;
    const end = waypoints[waypoints.length - 1];
    const frames = steps(waypoints);
    const arrive = () => {
      p.walk = undefined;
      p.walking = p.fading = false;
      put(p, end);
      paint(p);
      then?.();
    };
    if (!frames.length) return arrive();
    if (reducedMotion()) {
      p.fading = true;
      paint(p);
      p.walk = window.setTimeout(arrive, 400);
      return;
    }
    p.walking = true;
    let i = 0;
    p.walk = window.setInterval(() => {
      const f = frames[i++];
      if (f.x !== p.pos.x) p.face = f.x < p.pos.x ? "left" : "right";
      if (i >= frames.length) {
        clearInterval(p.walk);
        return arrive();
      }
      put(p, f);
      paint(p);
    }, 60);
  }

  const drink = (p: Parts) => {
    const s = p.sprite;
    s.classList.remove("drinking");
    void s.offsetWidth;
    s.classList.add("drinking");
    setTimeout(() => s.classList.remove("drinking"), 1500);
  };

  /** Where `m` should be and how: at their Desk, or a Break spot for their Break Activity. */
  function goalOf(m: MemberView, view: RoomView) {
    const { atDesk, facing } = m.spot;
    if (m.timer.phase !== "break") return { at: atDesk, pose: "desk" as Pose, face: facing };
    const same = view.members.filter((o) => o.timer.phase === "break" && o.activity === m.activity);
    const k = same.indexOf(m);
    if (m.activity === "football") {
      const { face, ...at } = footballSpot(view.football, k);
      return { at, pose: "play" as Pose, face };
    }
    if (m.activity === "stand") return { at: standSpot(k), pose: "stand" as Pose, face: "front" as const };
    return { at: couchSpot(k, same.length), pose: "couch" as Pose, face: "front" as const };
  }

  return {
    el,
    update(view: RoomView, selected: string | null, now: number) {
      last = view;
      el.setAttribute("aria-label", `${view.name} Room`);
      const seen = new Set<string>();
      for (const m of view.members) {
        seen.add(m.uid);
        const p = partsFor(m);
        const { desk, mirror, atDesk } = m.spot;

        const deskKey = JSON.stringify(m.spot);
        if (deskKey !== p.deskKey) {
          p.deskKey = deskKey;
          place(p.desk, desk.x, desk.y, desk.y + 20);
          p.desk.classList.toggle("mirror", mirror);
          place(p.chair, atDesk.x + 4, atDesk.y + 11, atDesk.y + 23);
        }
        const spriteKey = JSON.stringify(m.character);
        if (spriteKey !== p.spriteKey) {
          p.spriteKey = spriteKey;
          const s = characterSprite(m.character);
          p.sprite.replaceWith(s);
          p.sprite = s;
        }
        p.chair.classList.toggle("mine", m.isMe);
        p.chair.classList.toggle("empty", m.timer.phase === "break");

        // Walk to the Desk or Break spot when it changes; snap on first sight.
        const goal = goalOf(m, view);
        const goalKey = `${goal.pose} ${goal.at.x},${goal.at.y}`;
        if (goalKey !== p.goal) {
          const fromDesk = p.pose === "desk" || goal.pose === "desk";
          const first = p.goal === undefined;
          p.goal = goalKey;
          p.pose = goal.pose;
          const settle = () => {
            p.face = goal.face;
            paint(p);
          };
          if (first) {
            put(p, goal.at);
            settle();
          } else walk(p, route(p.pos, goal.at, fromDesk ? atDesk : undefined), settle);
        }

        // Refill trips: walk to the machine and back, on every client.
        const mugAt = m.mug.refilledAt, bottleAt = m.bottle.refilledAt;
        const mugNew = p.seen && mugAt !== undefined && mugAt > (p.mugAt ?? -Infinity);
        const bottleNew = p.seen && bottleAt !== undefined && bottleAt > (p.bottleAt ?? -Infinity);
        p.mugAt = mugAt;
        p.bottleAt = bottleAt;
        p.seen = true;
        if (mugNew || bottleNew) {
          if (p.pose === "desk" && p.walk === undefined) {
            const machine = mugNew ? REFILL_SPOT : WATER_SPOT;
            walk(p, route(atDesk, machine, machine), () => {
              p.walk = window.setTimeout(() => walk(p, route(machine, atDesk, machine), () => {
                p.face = m.spot.facing;
                paint(p);
                if (mugNew) drink(p);
              }), 700);
            });
          } else if (mugNew) drink(p);
        }

        p.state = `presence-${m.presence}${m.timer.phase === "break" ? " on-break" : ""}${m.isMe ? " me" : ""}${selected === m.uid ? " selected" : ""}`;
        paint(p);
        p.character.setAttribute(
          "aria-label",
          `${m.name}${m.isMe ? " (you)" : ""}, ${presenceLabel(m, now)}${m.isMe ? "" : selected === m.uid ? ", selected" : ", select"}`,
        );
        if (!m.isMe) p.character.setAttribute("aria-pressed", String(selected === m.uid));
        p.tag.textContent = m.name;
        p.deskTop.setAttribute("aria-label", m.isMe ? "Your Desk" : `${m.name}'s Desk, select ${m.name}`);

        setMug(p.mug, m.mug);
        const pct = Math.round(m.mug.level * 100);
        p.mug.setAttribute("aria-label", m.isMe ? `Your Mug, ${pct}% full. Refill` : `${m.name}'s Mug, ${m.mug.cold ? "cold" : `${pct}% full`}`);
        p.marshmallow.hidden = !m.mug.marshmallow;
        setBottle(p.bottle, m.bottle);
        p.bottle.setAttribute("aria-label", `${m.isMe ? "Your" : `${m.name}'s`} Water Bottle, ${Math.round(m.bottle.level * 100)}% full`);

        // Unreacted Actions stack over the receiver ("♥ ×3"). Mine are buttons.
        const bubbleKey = JSON.stringify(m.pending);
        if (bubbleKey !== p.bubbleKey) {
          p.bubbleKey = bubbleKey;
          p.bubbles.replaceChildren(
            ...m.pending.map((g) => {
              const text = [actionIcon(g.kind), g.count > 1 ? `×${g.count}` : ""];
              const label = `${actionArt[g.kind]?.label ?? g.kind}${g.count > 1 ? ` ×${g.count}` : ""} from ${g.fromName}`;
              return m.isMe
                ? h("button", { class: "bubble", "aria-label": `${label} for you. React`, onclick: () => handlers.onBubble(g) }, ...text)
                : h("span", { class: "bubble", role: "img", "aria-label": `${label} for ${m.name}` }, ...text);
            }),
          );
        }
      }
      for (const [uid, p] of parts) {
        if (seen.has(uid)) continue;
        p.desk.remove();
        p.chair.remove();
        p.character.remove();
        p.bubbles.remove();
        clearInterval(p.walk);
        parts.delete(uid);
      }

      // The Football: rolls from its old spot through its bounces to its new one when kicked.
      const f = view.football;
      // Not keyed on `at`: a kicker sees its own write twice (local estimate, then server time).
      const key = JSON.stringify([f.x, f.y, f.via]);
      if (key !== ballKey) {
        const animate = ballKey && !reducedMotion();
        ballKey = key;
        const at = (q: Pt) => ({ left: `${Math.round(q.x - 3)}px`, top: `${q.y - 7}px` });
        place(ball, Math.round(f.x - 3), f.y - 7, f.y);
        if (animate) {
          ball.classList.remove("rolling");
          void ball.offsetWidth;
          ball.classList.add("rolling");
          // Keyframes spaced by distance, so the speed is even along the whole roll.
          const pts = [ballAt, ...(f.via ?? []), f];
          const lens = pts.map((q, i) => (i ? Math.hypot(q.x - pts[i - 1].x, q.y - pts[i - 1].y) : 0));
          const total = lens.reduce((x, y) => x + y, 0) || 1;
          let run = 0;
          ball.animate(pts.map((q, i) => ({ ...at(q), offset: (run += lens[i]) / total })), { duration: 900, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" });
        }
        ballAt = { x: f.x, y: f.y };
      }
      const kickable = myKickable();
      ball.disabled = !kickable;
      ball.setAttribute("aria-label", kickable ? "Football. Kick it" : "Football");
    },
    /** Plays an Action or Reaction flying from sender to receiver, then popping. Uses where the Characters are now. */
    fly(e: EventView, _view?: RoomView) {
      const posOf = (uid: string) => {
        const c = parts.get(uid)?.character;
        return c && { x: parseFloat(c.style.left), y: parseFloat(c.style.top) };
      };
      const from = posOf(e.from);
      const to = posOf(e.to);
      if (!from || !to) return;
      const at = (s: Pt) => ({ left: `${s.x + 8}px`, top: `${s.y + 2}px` });
      const pop = () => {
        const p = h("span", { class: `pop ${e.type}`, style: at(to), "aria-hidden": "true" }, actionIcon(e.kind));
        el.append(p);
        setTimeout(() => p.remove(), 1200);
      };
      if (reducedMotion()) return pop();
      const shot = h("span", { class: `projectile ${e.type}`, style: at(from), "aria-hidden": "true" }, actionIcon(e.kind));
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
