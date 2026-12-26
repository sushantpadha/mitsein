// The Tower Room: the Tower's own game screen. A huge Tower in the middle of a
// small room, the players standing around it, and the selector bar (status,
// steady-hand meter, Pull) along the bottom.
import { TOWER_BLOCK, towerArt, towerBlockArt } from "./assets";
import { h, svg } from "./dom";
import { FRESH_TOWER } from "./room-client";
import { characterSprite, fitScale } from "./room-scene";
import { matchStrip } from "./team-match-ui";
import { amberHalf, canPull, greenHalf, myTurn, pull, pullRisk, sweepMs, zoneAt } from "./tower";
import { easyMode } from "./easy";
import type { MemberView, RoomView } from "./view-model";

/** The Tower Room's logical size, like the Room's. On a tall screen it gets taller, up to `MAX_H`. */
const W = 176, MIN_H = 144, MAX_H = 300;
/** How far the Tower's feet are from the bottom, and the least room left over it. Tunable. */
const FOOT = 10, HEADROOM = 6;
/** The Tower's biggest pixel scale, which leaves its players somewhere to stand. Tunable. */
const MAX_K = 6;
/** A fallen block's scale. */
const RUBBLE = 3;
/** Where players stand: how far beside the Tower and above its feet (Character top-left), near left, near right, far left, far right. Tunable. */
const SPOTS = [
  { out: 7, up: 17, face: "right" },
  { out: 7, up: 17, face: "left" },
  { out: 27, up: 31, face: "right" },
  { out: 27, up: 31, face: "left" },
] as const;
const towerW = (k: number) => (TOWER_BLOCK.w * 3 + 2) * k;
/** The Tower's pixel scale in a room `h` tall: as big as fits, in half steps, with room to grow two layers. */
export const towerScale = (layers: number, h: number) =>
  Math.min(MAX_K, Math.max(1, Math.floor(((h - FOOT - HEADROOM) / ((layers + 2) * TOWER_BLOCK.h + 1)) * 2) / 2));

type Pick = { layer: number; slot: number };
export interface TowerRoom {
  el: HTMLElement;
  update(view: RoomView): void;
  close(): void;
}

export function towerRoom(opts: {
  me: string;
  /** Writes the Tower; rejects when another pull got there first. */
  write(t: { layers: string; seq: number; pulled?: Pick; fell?: true; best: number }): Promise<void>;
  /** "Add 5 minutes" to my Break. */
  addTime(): Promise<void>;
}): TowerRoom {
  let view: RoomView | undefined;
  let picked: Pick | null = null;
  let sending = false;
  let message = "";
  let raf = 0;
  let start = 0;
  let towerKey = "";
  let peopleKey = "";
  /** The room's height, the Tower's scale in it and where its feet stand. */
  let H = MIN_H, K = towerScale(18, MIN_H);
  const FEET = { x: W / 2, y: MIN_H - FOOT };

  // The room itself, drawn at 176x144 and scaled to fit like the Room.
  const tower = h("div", { class: "tr-tower" });
  const hit = h("button", { class: "tr-hit", "aria-label": "Tower: tap a block to pick it" });
  const pickMark = h("span", { class: "tr-pick", hidden: true });
  const rubble = h("div", { class: "tr-rubble", "aria-hidden": "true" });
  const people = h("div", { class: "tr-people" });
  const room = h("div", { class: "tr-room" }, h("div", { class: "tr-wall" }), h("div", { class: "tr-rug" }), people, tower, pickMark, hit, rubble);
  const roomBox = h("div", { class: "tr-room-box" }, room);
  const stageWrap = h("div", { class: "tr-stage" }, roomBox);

  // The selector bar.
  const status = h("p", { class: "tr-status", "aria-live": "polite" });
  const bar = h("div", { class: "tower-bar" }, h("span", { class: "meter-amber" }), h("span", { class: "meter-green" }), h("span", { class: "meter-mark" }));
  const pullBtn = h("button", { class: "btn primary", onclick: () => stop() }, "Pull");
  const rebuild = h("button", { class: "btn primary", onclick: () => send({ layers: FRESH_TOWER, best: view!.tower.best }) }, "Rebuild the Tower");
  const meterRow = h("div", { class: "tr-meter" }, bar, pullBtn);
  const selector = h("div", { class: "tr-selector frame" }, status, meterRow, rebuild);
  const strip = matchStrip({ over: "Your Break is over.", addTime: () => opts.addTime() });
  const el = h("div", { class: "tower-room", role: "group", "aria-label": "Tower", tabindex: -1, onkeydown: key }, strip.el, stageWrap, selector);

  const fit = () => {
    const sw = stageWrap.clientWidth, sh = stageWrap.clientHeight;
    const k = fitScale(sw, sh);
    H = Math.min(MAX_H, Math.max(MIN_H, Math.floor(sh / k)));
    FEET.y = H - FOOT;
    roomBox.style.width = `${W * k}px`;
    roomBox.style.height = `${H * k}px`;
    room.style.transform = `scale(${k})`;
    room.style.setProperty("--tr-h", `${H}px`);
    if (view) (drawTower(view), drawPeople(view), drawSelector());
  };
  const ro = new ResizeObserver(fit);
  ro.observe(stageWrap);

  const othersPlaying = (v: RoomView) => v.members.some((m) => !m.isMe && m.timer.phase === "break" && m.activity === "tower");
  const mine = (v: RoomView) => v.members.find((m) => m.isMe)!;
  /** A pull needs a Break. */
  const onBreak = (v: RoomView) => mine(v).timer.phase === "break";
  const canPlay = (v: RoomView) => onBreak(v) && myTurn(v.tower.by, opts.me, othersPlaying(v)) && !v.tower.fell && !sending;
  const players = (v: RoomView) => v.members.filter((m) => m.timer.phase === "break" && m.activity === "tower");

  /** The Tower's box in Room px: left, top, width, height. */
  const box = (layers: string) => {
    const w = towerW(K), hh = (layers.length * TOWER_BLOCK.h + 1) * K;
    return { x: FEET.x - w / 2, y: FEET.y - hh, w, h: hh };
  };
  /** A block's rectangle in Room px. */
  const blockAt = (layers: string, p: Pick) => {
    const b = box(layers), { w, h: bh } = TOWER_BLOCK;
    return { x: b.x + (1 + p.slot * w) * K, y: b.y + (layers.length - 1 - p.layer) * bh * K, w: w * K, h: bh * K };
  };

  function drawTower(v: RoomView) {
    const t = v.tower;
    K = towerScale(t.layers.length, H);
    const what = `${t.seq} ${t.layers} ${t.fell}`, key = `${what} ${H}`;
    if (key === towerKey) return;
    const animate = towerKey !== "" && !towerKey.startsWith(`${what} `) && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    towerKey = key;
    const b = box(t.layers);
    if (t.fell) {
      tower.replaceChildren();
      rubble.replaceChildren(
        ...scatter(t.layers, t.seq, FEET).map((q, i) => {
          const s = h("span", { class: "tr-block" });
          const art = svg(towerBlockArt);
          art.setAttribute("width", String(5 * RUBBLE));
          art.setAttribute("height", String(4 * RUBBLE));
          s.append(art);
          Object.assign(s.style, { left: `${q.x}px`, top: `${q.y}px`, transform: `rotate(${q.spin}deg)` });
          if (animate)
            s.animate(
              [{ transform: `translate(${FEET.x - q.x}px, ${b.y + (q.i % t.layers.length) * 4 - q.y}px)` }, { transform: `translate(0, 0) rotate(${q.spin}deg)` }],
              { duration: 550 + (i % 6) * 80, easing: "cubic-bezier(0.5, 0, 0.75, 0.4)" },
            );
          return s;
        }),
      );
    } else {
      rubble.replaceChildren();
      const s = svg(towerArt(t.layers));
      s.setAttribute("width", String(b.w));
      s.setAttribute("height", String(b.h));
      tower.replaceChildren(s);
      Object.assign(tower.style, { left: `${b.x}px`, top: `${b.y}px` });
      Object.assign(hit.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` });
      if (animate && t.pulled) {
        tower.classList.remove("wobble");
        void tower.offsetWidth;
        tower.classList.add("wobble");
      }
    }
    hit.hidden = t.fell;
  }

  function drawPeople(v: RoomView) {
    const ps = players(v).slice(0, SPOTS.length);
    const lastBy = v.tower.by;
    const key = JSON.stringify([ps.map((m) => [m.uid, m.name, m.character]), lastBy, v.tower.fell, othersPlaying(v), K, H]);
    if (key === peopleKey) return;
    peopleKey = key;
    const turn = (m: MemberView) => !v.tower.fell && (ps.length < 2 || m.uid !== lastBy);
    people.replaceChildren(
      ...ps.map((m, i) => {
        const at = SPOTS[i], left = at.face === "right";
        // Never off the room's edge, however wide the Tower is.
        const reach = Math.min(towerW(K) / 2 + at.out, W / 2 - 18);
        const s = { face: at.face, x: Math.round(left ? FEET.x - reach - 16 : FEET.x + reach), y: FEET.y - at.up };
        const ch = h("span", { class: `tr-person face-${s.face}${m.isMe ? " me" : ""}${turn(m) ? " turn" : ""}` }, h("span", { class: "tr-sprite" }, characterSprite(m.character)), h("span", { class: "tr-name" }, m.isMe ? "You" : m.name));
        Object.assign(ch.style, { left: `${s.x}px`, top: `${s.y}px`, zIndex: String(134 - at.up) });
        return ch;
      }),
    );
  }

  function drawSelector() {
    const v = view!, t = v.tower;
    const best = t.best ? ` · best ${t.best}` : "";
    const waitingFor = players(v).find((m) => !m.isMe)?.name ?? "the others";
    status.textContent =
      message ||
      (t.fell
        ? `${v.members.find((m) => m.uid === t.by)?.name ?? "Someone"} toppled it at ${t.layers.length}.${t.layers.length >= t.best ? ` That's your best Tower${v.members.length > 1 ? " together" : ""}!` : best}`
        : !onBreak(v)
          ? `${t.layers.length} layers.${best}`
          : !canPlay(v)
          ? `${t.layers.length} layers. ${sending ? "Pulling…" : `${waitingFor}'s turn.`}${best}`
          : picked
            ? `Stop the marker in the green, then Pull.`
            : `${t.layers.length} layers. Tap a block below the top two.${best}`);
    meterRow.hidden = !picked || t.fell;
    rebuild.hidden = !t.fell || !onBreak(v);
    if (picked) {
      const r = blockAt(t.layers, picked);
      Object.assign(pickMark.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
    }
    pickMark.hidden = !picked;
    hit.disabled = !canPlay(v);
  }

  /** The legal block nearest a point on the Tower (Room px), so small blocks are easy to hit on a phone. */
  function nearest(px: number, py: number): Pick | null {
    const t = view!.tower;
    let best: Pick | null = null, bestD = Infinity;
    for (let layer = 0; layer < t.layers.length; layer++)
      for (let slot = 0; slot < 3; slot++) {
        if (!canPull(t.layers, layer, slot)) continue;
        const r = blockAt(t.layers, { layer, slot });
        const d = Math.hypot(r.x + r.w / 2 - px, (r.y + r.h / 2 - py) * 1.5);
        if (d < bestD) (bestD = d), (best = { layer, slot });
      }
    return best;
  }
  hit.addEventListener("click", (e) => {
    if (!view || !canPlay(view)) return;
    const r = room.getBoundingClientRect(), k = r.width / W;
    const p = nearest((e.clientX - r.left) / k, (e.clientY - r.top) / k);
    if (p) pick(p);
  });

  function pick(p: Pick) {
    picked = p;
    message = "";
    const t = view!.tower, risk = pullRisk(t.layers, p.layer, p.slot);
    bar.style.setProperty("--green", `${greenHalf(risk, t.layers.length, easyMode()) * 200}%`);
    bar.style.setProperty("--amber", `${amberHalf(risk, t.layers.length, easyMode()) * 200}%`);
    start = performance.now();
    cancelAnimationFrame(raf);
    const period = sweepMs(t.layers);
    const mark = bar.querySelector(".meter-mark") as HTMLElement;
    const frame = (now: number) => {
      mark.style.left = `${pos(now, period) * 100}%`;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    drawSelector();
  }
  /** Arrow keys move the pick between legal blocks; Space or Enter pulls. */
  function key(e: KeyboardEvent) {
    if (!view || !canPlay(view)) return;
    const t = view.tower;
    if ((e.key === " " || e.key === "Enter") && picked && e.target !== pullBtn) return e.preventDefault(), stop();
    const d = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    let p = picked ?? nearest(FEET.x, FEET.y - 20);
    if (!p) return;
    if (picked)
      for (let i = 1; i < 60; i++) {
        const q = { layer: p.layer + d[0] * i, slot: p.slot + d[1] * i };
        if (q.layer < 0 || q.layer >= t.layers.length || q.slot < 0 || q.slot > 2) break;
        if (canPull(t.layers, q.layer, q.slot)) {
          p = q;
          break;
        }
      }
    pick(p);
  }
  /** The marker sweeps back and forth: 0..1..0 over two periods. */
  const pos = (now: number, period: number) => {
    const p = ((now - start) / period) % 2;
    return p < 1 ? p : 2 - p;
  };
  function stop() {
    if (!picked || !view || sending) return;
    cancelAnimationFrame(raf);
    const t = view.tower;
    const zone = zoneAt(pos(performance.now(), sweepMs(t.layers)), pullRisk(t.layers, picked.layer, picked.slot), t.layers.length, easyMode());
    const r = pull(t.layers, picked.layer, picked.slot, Math.random(), zone);
    const p = picked;
    picked = null;
    send({ layers: r.layers, pulled: p, ...(r.fell ? { fell: true as const } : {}), best: Math.max(t.best, r.fell ? t.layers.length : r.layers.length) }, zone);
  }
  function send(next: { layers: string; pulled?: Pick; fell?: true; best: number }, zone?: string) {
    if (!view) return;
    sending = true;
    message = "";
    drawSelector();
    opts
      .write({ ...next, seq: view.tower.seq + 1 })
      .then(() => (message = next.fell ? "It's going over!" : zone === "green" ? "Steady hands. Phew!" : zone === "red" ? "Shaky… but it held!" : next.pulled ? "It held!" : "Fresh Tower."))
      .catch(() => (message = "Someone pulled first. Try again."))
      .finally(() => {
        sending = false;
        if (view) update(view);
        // The result stays a moment, then the status goes back to the game.
        setTimeout(() => ((message = ""), view && drawSelector()), 1800);
      });
  }
  function update(v: RoomView) {
    view = v;
    // A pick goes stale when the Tower changed under it, or my Break ran out.
    if (picked && (!onBreak(v) || !canPull(v.tower.layers, picked.layer, picked.slot))) (picked = null), cancelAnimationFrame(raf);
    strip.update({ timer: mine(v).timer, running: true, playing: true, gone: [], canEnd: false });
    drawTower(v);
    drawPeople(v);
    drawSelector();
  }
  return {
    el,
    update,
    close() {
      cancelAnimationFrame(raf);
      ro.disconnect();
    },
  };
}

/** Where a fallen Tower's blocks land (top-left, Tower Room px), the same on every screen for the same `seq`. */
function scatter(layers: string, seq: number, feet: { x: number; y: number }) {
  let x = (seq * 2654435761) >>> 0;
  const rand = () => (x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const n = Math.min(30, [...layers].reduce((a, d) => a + (+d & 4 ? 1 : 0) + (+d & 2 ? 1 : 0) + (+d & 1 ? 1 : 0), 0));
  return Array.from({ length: n }, (_, i) => {
    const a = rand() * Math.PI * 2, r = 10 + rand() * 60;
    return { i, x: Math.round(Math.min(W - 6, Math.max(2, feet.x - 2 + Math.cos(a) * r))), y: Math.round(Math.min(feet.y + 4, Math.max(feet.y - 64, feet.y - 4 + Math.sin(a) * r * 0.35))), spin: Math.round(rand() * 3) * 90 };
  });
}
