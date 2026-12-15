// Dev-only Layout Editor (`?edit` on the dev server): drag Desk props, tune the seat, see and drag the
// invisible walls, pin art notes, then "Copy for Claude". Lazy-imported behind `import.meta.env.DEV`,
// so production builds drop it. State lives in localStorage only; nothing goes to Firebase or files.
import { deskProps, icons } from "./assets";
import {
  COUCH, COUCH_BLOCK, DESK_H, FLOOR_EDGE, footballFloor, getSitIn, KICK, propPlaces, ROOM_H, ROOM_W, setSitIn, standSpot, WALL, type Box,
} from "./desk-layout";
import { h } from "./dom";
import { onDesk } from "./room-scene";

type PropName = keyof typeof propPlaces;
type Note = { name: string; at: string; text: string };
export interface EditState {
  props: Record<PropName, [number, number]>;
  sitIn: number;
  couch: Box;
  floor: typeof FLOOR_EDGE;
  kick: typeof KICK;
  notes: Note[];
}
const KEY = "mitsein.layoutEditor";
const snapshot = (): EditState => ({
  props: Object.fromEntries(Object.entries(propPlaces).map(([k, v]) => [k, [...v]])) as EditState["props"],
  sitIn: getSitIn(),
  couch: { ...COUCH_BLOCK },
  floor: { ...FLOOR_EDGE },
  kick: { ...KICK },
  notes: [],
});
/** The code's own values, before any edit. */
const ORIGINAL = snapshot();

/** A Desk-local (u, v) moved by a room-px drag (dx, dy), snapped to 0.5. Inverse of `iso`. */
export const dragUV = ([u, v]: readonly [number, number], dx: number, dy: number): [number, number] => {
  const half = (n: number) => Math.round(n * 2) / 2;
  return [half(u + dy + dx / 2), half(v + dy - dx / 2)];
};

const signed = (base: string, off: number) => (off ? `${base} ${off < 0 ? "-" : "+"} ${Math.abs(off)}` : base);
/** The plain-text hand-off: every changed value as the code it replaces, then the notes. */
export function handoff(s: EditState, o: EditState = ORIGINAL): string {
  const out: string[] = [];
  const props = (Object.keys(s.props) as PropName[]).filter((k) => String(s.props[k]) !== String(o.props[k]));
  if (props.length) out.push("propPlaces:", ...props.map((k) => `  ${k}: [${s.props[k].join(", ")}],`));
  if (s.sitIn !== o.sitIn) out.push(`const SIT_IN = ${s.sitIn};`);
  if (JSON.stringify(s.couch) !== JSON.stringify(o.couch)) {
    const c = s.couch;
    out.push(
      `export const COUCH_BLOCK: Box = { x0: ${signed("standSpot(0).x", c.x0 - standSpot(0).x)}, y0: ${signed("COUCH.y", c.y0 - COUCH.y)}, ` +
        `x1: ${signed("standSpot(1).x", c.x1 - standSpot(1).x)}, y1: ${signed("COUCH.feet", c.y1 - COUCH.feet)} };`,
    );
  }
  if (JSON.stringify(s.floor) !== JSON.stringify(o.floor))
    out.push(`export const FLOOR_EDGE = { side: ${s.floor.side}, underDesks: ${s.floor.underDesks}, bottom: ${s.floor.bottom} };`);
  if (JSON.stringify(s.kick) !== JSON.stringify(o.kick)) out.push(`export const KICK = { x: ${s.kick.x}, y: ${s.kick.y} };`);
  const code = out.length ? ["Layout Editor changes for src/desk-layout.ts:", ...out] : [];
  const notes = s.notes.length ? ["Art notes:", ...s.notes.map((n) => `- ${n.name} (${n.at}): ${n.text}`)] : [];
  return [...code, ...(code.length && notes.length ? [""] : []), ...notes].join("\n") || "No layout changes or notes.";
}

function load(): EditState {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (saved) return { ...snapshot(), ...saved };
  } catch {}
  return snapshot();
}
/** Pushes `s` into the live geometry the Room reads. */
function apply(s: EditState) {
  for (const k of Object.keys(s.props) as PropName[]) if (k in propPlaces) propPlaces[k] = s.props[k];
  setSitIn(s.sitIn);
  Object.assign(COUCH_BLOCK, s.couch);
  Object.assign(FLOOR_EDGE, s.floor);
  Object.assign(KICK, s.kick);
}

const markupOf = (k: PropName) => (k === "mug" ? icons.mug : k === "bottle" ? icons.bottle : deskProps[k as keyof typeof deskProps]);
const SVGNS = "http://www.w3.org/2000/svg";
const LAYERS = { couch: "Couch block", floor: "Football floor", kick: "Kick range", wall: "WALL", walkup: "Walk-up route" } as const;
type Layer = keyof typeof LAYERS;

/** `extra`: a section shown at the end of the panel (the Effects viewer). */
export function attachEditor(scene: HTMLElement, extra?: HTMLElement) {
  const s = load();
  apply(s);
  const save = () => {
    s.couch = { ...COUCH_BLOCK };
    s.floor = { ...FLOOR_EDGE };
    s.kick = { ...KICK };
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {}
    render();
  };
  const show = new Set<Layer>(Object.keys(LAYERS) as Layer[]);
  let noting = false;

  /** Client px to Room px. */
  const toRoom = (e: { clientX: number; clientY: number }) => {
    const r = scene.getBoundingClientRect(), k = r.width / ROOM_W;
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
  };
  const relayout = (k: PropName) => scene.querySelectorAll<HTMLElement>(`[data-prop="${k}"]`).forEach((el) => onDesk(el, markupOf(k), propPlaces[k]));

  // Props: drag on a left-hand Desk. Notes: click anything named. Both swallow the Room's own clicks.
  scene.addEventListener(
    "pointerdown",
    (e) => {
      const el = (e.target as Element).closest<HTMLElement>("[data-prop]");
      if (noting || !el || el.closest(".desk.mirror")) return;
      e.preventDefault();
      e.stopPropagation();
      const k = el.dataset.prop as PropName, start = toRoom(e), from = s.props[k];
      const move = (ev: PointerEvent) => {
        const p = toRoom(ev);
        s.props[k] = propPlaces[k] = dragUV(from, p.x - start.x, p.y - start.y);
        relayout(k);
        render();
      };
      const up = () => (removeEventListener("pointermove", move), save());
      addEventListener("pointermove", move);
      addEventListener("pointerup", up, { once: true });
    },
    true,
  );
  scene.addEventListener(
    "click",
    (e) => {
      const el = (e.target as Element).closest<HTMLElement>("[data-name]");
      if (!el || !(noting || (el.dataset.prop && !el.closest(".desk.mirror")))) return;
      e.preventDefault();
      e.stopPropagation();
      if (!noting) return;
      const name = el.dataset.name!, i = s.notes.findIndex((n) => n.name === name);
      const text = prompt(`Note on ${name} (empty deletes)`, s.notes[i]?.text ?? "");
      if (text === null) return;
      const r = el.getBoundingClientRect(), p = toRoom({ clientX: r.left + r.width / 2, clientY: r.bottom });
      const uv = el.dataset.prop ? `u, v ${propPlaces[el.dataset.prop as PropName].join(", ")}; ` : "";
      const note = { name, at: `${uv}room x ${Math.round(p.x)}, y ${Math.round(p.y)}`, text: text.trim() };
      if (i >= 0) s.notes.splice(i, 1);
      if (note.text) s.notes.push(note);
      save();
    },
    true,
  );

  // The overlay: wall outlines with draggable edges, note markers. In Room px, scaled with the scene.
  const overlay = document.createElementNS(SVGNS, "svg");
  overlay.setAttribute("viewBox", `0 0 ${ROOM_W} ${ROOM_H}`);
  Object.assign(overlay.style, { position: "absolute", inset: "0", width: `${ROOM_W}px`, height: `${ROOM_H}px`, zIndex: "1000", pointerEvents: "none", overflow: "hidden" });
  scene.append(overlay);

  const panel = h("div", { class: "layout-editor", style: { position: "fixed", right: "8px", bottom: "8px", zIndex: "10000", background: "#1d1a2bee", color: "#fbf5ef", font: "11px/1.4 monospace", padding: "8px", borderRadius: "6px", maxWidth: "min(320px, calc(100vw - 32px))", maxHeight: "60vh", overflow: "auto" } });
  document.body.append(panel);

  // Before the Room's first update nothing is placed yet: skip those.
  const desksBottom = () => Math.max(0, ...[...scene.querySelectorAll<HTMLElement>(".desk")].map((d) => parseFloat(d.style.top) + DESK_H).filter(Number.isFinite));
  const ballFeet = () => {
    const b = scene.querySelector<HTMLElement>(".football");
    return b?.style.left ? { x: parseFloat(b.style.left) + 3, y: parseFloat(b.style.top) + 7 } : { x: ROOM_W / 2, y: ROOM_H / 2 };
  };

  type Edge = { x0: number; y0: number; x1: number; y1: number; label: string; set(v: number): void };
  let dragging: Edge | undefined;
  /** A box's four edges; `set` gets the new edge coordinate in Room px. */
  const edges = (b: Box, set: Record<keyof Box, (v: number) => void>): Edge[] => [
    { x0: b.x0, y0: b.y0, x1: b.x0, y1: b.y1, label: `x0 ${b.x0}`, set: set.x0 },
    { x0: b.x1, y0: b.y0, x1: b.x1, y1: b.y1, label: `x1 ${b.x1}`, set: set.x1 },
    { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y0, label: `y0 ${b.y0}`, set: set.y0 },
    { x0: b.x0, y0: b.y1, x1: b.x1, y1: b.y1, label: `y1 ${b.y1}`, set: set.y1 },
  ];
  const line = (x0: number, y0: number, x1: number, y1: number, color: string, extra: Record<string, string> = {}) => {
    const l = document.createElementNS(SVGNS, "line");
    for (const [k, v] of Object.entries({ x1: x0, y1: y0, x2: x1, y2: y1, stroke: color, "stroke-width": "0.5", ...extra })) l.setAttribute(k, String(v));
    return l;
  };
  const text = (x: number, y: number, t: string, color: string) => {
    const el = document.createElementNS(SVGNS, "text");
    for (const [k, v] of Object.entries({ x, y, fill: color, "font-size": "3", "font-family": "monospace", "paint-order": "stroke", stroke: "#000", "stroke-width": "0.6" })) el.setAttribute(k, String(v));
    el.textContent = t;
    return el;
  };
  const box = (es: Edge[], color: string, name: string) => {
    overlay.append(text(es[0].x0 + 1, es[2].y0 - 1, name, color));
    for (const e of es) {
      const thin = line(e.x0, e.y0, e.x1, e.y1, color);
      const grab = line(e.x0, e.y0, e.x1, e.y1, "transparent", { "stroke-width": "3", style: `pointer-events:stroke;cursor:${e.x0 === e.x1 ? "ew" : "ns"}-resize` });
      grab.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const vertical = e.x0 === e.x1;
        dragging = e;
        const move = (m: PointerEvent) => {
          const p = toRoom(m);
          dragging?.set(Math.round(vertical ? p.x : p.y));
          drawOverlay();
        };
        addEventListener("pointermove", move);
        addEventListener("pointerup", () => (removeEventListener("pointermove", move), (dragging = undefined), save()), { once: true });
      });
      overlay.append(thin, grab, text(e.x0 === e.x1 ? e.x0 + 1 : (e.x0 + e.x1) / 2, e.x0 === e.x1 ? (e.y0 + e.y1) / 2 : e.y0 - 1, e.label, color));
    }
  };

  const render = () => (drawOverlay(), drawPanel());
  function drawOverlay() {
    overlay.replaceChildren();
    const db = desksBottom();
    if (show.has("wall")) overlay.append(line(0, WALL, ROOM_W, WALL, "#7cf"), text(2, WALL - 1, `WALL ${WALL}`, "#7cf"));
    if (show.has("walkup")) overlay.append(line(0, db - 12, ROOM_W, db - 12, "#fd6", { "stroke-dasharray": "2 1" }), text(2, db - 13, `walk-up front ${db - 12} (desksBottom - 12)`, "#fd6"));
    if (show.has("floor"))
      box(
        edges(footballFloor(db), {
          x0: (v) => (FLOOR_EDGE.side = Math.max(0, v)),
          x1: (v) => (FLOOR_EDGE.side = Math.max(0, ROOM_W - v)),
          y0: (v) => (FLOOR_EDGE.underDesks = v - db),
          y1: (v) => (FLOOR_EDGE.bottom = Math.max(0, ROOM_H - v)),
        }),
        "#6f6",
        "footballFloor",
      );
    if (show.has("couch"))
      box(edges(COUCH_BLOCK, { x0: (v) => (COUCH_BLOCK.x0 = v), x1: (v) => (COUCH_BLOCK.x1 = v), y0: (v) => (COUCH_BLOCK.y0 = v), y1: (v) => (COUCH_BLOCK.y1 = v) }), "#f66", "COUCH_BLOCK");
    if (show.has("kick")) {
      const b = ballFeet();
      box(
        edges({ x0: b.x - KICK.x, y0: b.y - KICK.y, x1: b.x + KICK.x, y1: b.y + KICK.y }, {
          x0: (v) => (KICK.x = Math.max(0, Math.round(b.x - v))),
          x1: (v) => (KICK.x = Math.max(0, Math.round(v - b.x))),
          y0: (v) => (KICK.y = Math.max(0, Math.round(b.y - v))),
          y1: (v) => (KICK.y = Math.max(0, Math.round(v - b.y))),
        }),
        "#c8f",
        "KICK",
      );
    }
    for (const n of s.notes) {
      const m = n.at.match(/room x (-?\d+), y (-?\d+)/);
      if (m) overlay.append(text(+m[1] - 2, +m[2], "✎", "#ff0"));
    }
  }
  function drawPanel() {
    const readout = (Object.keys(propPlaces) as PropName[]).map((k) => `${k}: [${propPlaces[k].join(", ")}]`).join("\n");
    const sit = h("input", { type: "number", value: String(s.sitIn), step: "1", style: { width: "4em" } });
    sit.addEventListener("change", () => {
      s.sitIn = Number(sit.value);
      setSitIn(s.sitIn);
      save();
    });
    panel.replaceChildren(
      h("strong", {}, "Layout Editor"),
      h("pre", { style: { margin: "4px 0" } }, readout),
      h("label", {}, "SIT_IN ", sit),
      h("div", {}, ...(Object.keys(LAYERS) as Layer[]).map((l) => {
        const c = h("input", { type: "checkbox", checked: show.has(l) });
        c.addEventListener("change", () => (c.checked ? show.add(l) : show.delete(l), render()));
        return h("label", { style: { display: "block" } }, c, ` ${LAYERS[l]}`);
      })),
      h("button", { type: "button", "aria-pressed": String(noting), onclick: () => ((noting = !noting), render()) }, noting ? "Notes: on (click an item)" : "Notes: off"),
      h("pre", { style: { margin: "4px 0", whiteSpace: "pre-wrap" } }, s.notes.map((n) => `✎ ${n.name}: ${n.text}`).join("\n")),
      h("button", { type: "button", onclick: copy }, "Copy for Claude"),
      " ",
      h("button", { type: "button", onclick: () => (localStorage.removeItem(KEY), location.reload()) }, "Reset"),
      ...(extra ? [extra] : []),
    );
  }
  async function copy() {
    const t = handoff(s);
    try {
      await navigator.clipboard.writeText(t);
    } catch {
      prompt("Copy this:", t);
    }
  }
  render();
  // Desks and the Football move with the live Room; keep the outlines on them.
  setInterval(() => !dragging && drawOverlay(), 1000);
}
