// Dev-only Layout Editor (`?edit` on the dev server): drag whatever is in the registry (see
// layout-registry.ts), tune numbers, see and drag the invisible walls, pin art notes, then "Copy for Claude".
// Lazy-imported behind `import.meta.env.DEV`, so production builds drop it. State lives in localStorage
// only; nothing goes to Firebase or files.
import { deskProps, icons, partyArt, plateArt } from "./assets";
import { deskLayout, DESK_H, propPlaces, ROOM_H, ROOM_W, WALL } from "./desk-layout";
import { findPath, TOP } from "./paths";
import { REACH, sceneThings, thingsOnScreen } from "./things";
import { sceneFloor, spotAt } from "./places";
import type { RoomTheme } from "./room-client";
import { h } from "./dom";
import { type Box, type Ctx, entries, type Entry, onRegister, type Pt, type SceneId, scenes, sections } from "./layout-registry";
import { onDesk } from "./room-scene";
import { createPainter } from "./pixel-painter";
import type { Sprite } from "./sprites";

type PropName = keyof typeof propPlaces;
type Note = { name: string; at: string; text: string };
/** What the editor remembers: each changed value by its registered name, then the notes. */
export interface Saved {
  values: Record<string, unknown>;
  notes: Note[];
  /** Repainted sprites, by name. */
  sprites?: Record<string, Sprite>;
}
/** The shape saved before the registry; still read. */
export interface EditState {
  props: Record<PropName, [number, number]>;
  sitIn: number;
  couch: Box;
  floor: { side: number; underDesks: number; bottom: number };
  kick: { x: number; y: number };
  notes: Note[];
}
const KEY = "mitsein.layoutEditor";

/** Reads a saved state of either shape (or none). */
export function migrate(s: Partial<EditState & Saved> | null | undefined): Saved {
  const old = { ...s?.props, SIT_IN: s?.sitIn, COUCH_BLOCK: s?.couch, FLOOR_EDGE: s?.floor, KICK: s?.kick };
  return { values: Object.fromEntries(Object.entries({ ...old, ...s?.values }).filter(([, v]) => v !== undefined)), notes: s?.notes ?? [], ...(s?.sprites && { sprites: s.sprites }) };
}

const reader = (s: Saved) => <T,>(name: string) => (s.values[name] ?? entries.get(name)!.initial) as T;
/** Whether `e` differs between the two states. */
function differs(e: Entry, s: Saved, o: Saved) {
  const of = (x: Saved) => {
    const v = reader(x)(e.name);
    return JSON.stringify(e.rel ? e.rel(v, reader(x)) : v);
  };
  return of(s) !== of(o);
}
/** The live values of everything registered. */
const snapshot = (): Saved => ({ values: Object.fromEntries([...entries.values()].map((e) => [e.name, structuredClone(e.get())])), notes: [] });

/** A Desk-local (u, v) moved by a room-px drag (dx, dy), snapped to 0.5. Inverse of `iso`. */
export const dragUV = ([u, v]: readonly [number, number], dx: number, dy: number): [number, number] => {
  const half = (n: number) => Math.round(n * 2) / 2;
  return [half(u + dy + dx / 2), half(v + dy - dx / 2)];
};

/** The plain-text hand-off: every changed value as the code it replaces, by file, then the repainted sprites, then the notes. Unsaved ones are the code's. */
export function handoff(state: EditState | Saved, original: EditState | Saved = { values: {}, notes: [] }, sprites: string[] = []): string {
  const s = migrate(state), o = migrate(original);
  const files = new Map<string, { out: string[]; group?: string }>();
  for (const e of entries.values()) {
    if (!differs(e, s, o)) continue;
    const f = files.get(e.file) ?? { out: [] };
    files.set(e.file, f);
    if (e.group && e.group !== f.group) f.out.push(`${e.group}:`);
    f.group = e.group;
    f.out.push(e.code(reader(s)(e.name)));
  }
  const code = [...files].map(([file, f]) => [`Layout Editor changes for ${file}:`, ...f.out].join("\n"));
  const notes = s.notes.length ? [["Art notes:", ...s.notes.map((n) => `- ${n.name} (${n.at}): ${n.text}`)].join("\n")] : [];
  return [...code, ...sprites, ...notes].join("\n\n") || "No layout changes or notes.";
}

function load(): Saved {
  try {
    return migrate(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {}
  return migrate(null);
}

const markupOf = (k: PropName) => (k === "cake" ? partyArt.cake : k === "dish" ? plateArt[2] : k === "mug" ? icons.mug : k === "bottle" ? icons.bottle : deskProps[k as keyof typeof deskProps]);
const SVGNS = "http://www.w3.org/2000/svg";
const LAYERS = {
  furniture: "Furniture", spots: "Standing spots and cups",
  COUCH_BLOCK: "Couch block", FLOOR_EDGE: "Football floor", KICK: "Kick range", wall: "WALL", walkup: "Walk-up route",
  blocked: "Blocked areas", path: "Path to pointer", taps: "Tap targets and where to stand",
} as Record<string, string>;
const LABEL: Record<string, string> = { FLOOR_EDGE: "footballFloor" };

/**
 * Puts `value` into the live geometry, and moves what the scene has already drawn from it. (A thing drawn
 * later, or redrawn by the Room's next update, reads the new value itself.)
 */
function applyValue(e: Entry, value: unknown, root: HTMLElement) {
  const before = structuredClone(e.get()) as any;
  e.set(value as never);
  if (e.type === "desk") root.querySelectorAll<HTMLElement>(`[data-prop="${e.name}"]`).forEach((el) => onDesk(el, markupOf(e.name as PropName) ?? el.innerHTML, e.get() as [number, number]));
  if (e.type !== "point") return;
  const now = e.get() as Pt, dx = now.x - before.x, dy = now.y - before.y;
  const selector = [e.el && `[data-name="${e.el}"]`, e.also].filter(Boolean).join();
  if (!selector || !(dx || dy)) return;
  for (const el of root.querySelectorAll<HTMLElement>(selector)) {
    const s = el.style;
    // Not placed yet.
    if (!s.left) continue;
    s.left = `${parseFloat(s.left) + (el.hasAttribute("data-mirror") ? -dx : dx)}px`;
    s.top = `${parseFloat(s.top) + dy}px`;
    // Floor things stack by their feet; the Desk sign stacks with its Desk.
    if (s.zIndex && !e.origin) s.zIndex = String(Number(s.zIndex) + dy);
  }
}

/** `extra`: a section shown at the end of the panel (the Effects viewer). */
/** Takes the last editor's listeners and timer off the page: the Room can be opened again without a reload. */
let detach: (() => void) | undefined;

export function attachEditor(scene: HTMLElement, extra?: HTMLElement, showScene?: (id?: SceneId) => void) {
  detach?.();
  const saved = load();
  const sprites = (saved.sprites ??= {});
  /** The scene picked by hand; else the one on screen is edited. */
  let picked: SceneId | undefined;
  const onScreen = () => (scene.dataset.view ?? "room") as SceneId;
  let current = onScreen();
  const save = () => {
    const now = snapshot(), code: Saved = { values: {}, notes: [] };
    // Only what differs from the code is kept, so the rest follows the code; names not loaded yet stay as they were.
    for (const e of entries.values()) {
      if (differs(e, now, code)) saved.values[e.name] = now.values[e.name];
      else delete saved.values[e.name];
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(saved));
    } catch {}
    render();
  };
  const show = new Set(Object.keys(LAYERS).filter((l) => !["spots", "blocked", "path", "taps"].includes(l)));
  let noting = false;
  let dragging = false;
  const narrow = matchMedia("(max-width: 600px)").matches, coarse = matchMedia("(pointer: coarse)").matches;
  let open = !narrow;

  /** Client px to Room px. */
  const toRoom = (e: { clientX: number; clientY: number }) => {
    const r = scene.getBoundingClientRect(), k = r.width / ROOM_W;
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
  };
  /** Follows one pointer from `ev` (mouse, pen or finger): `move` gets the room-px distance and position. */
  const drag = (ev: PointerEvent, move: (dx: number, dy: number, at: Pt) => void, end: (moved: boolean) => void) => {
    ev.preventDefault();
    ev.stopPropagation();
    // The scene outlives the overlay's redraws.
    try {
      scene.setPointerCapture(ev.pointerId);
    } catch {}
    const start = toRoom(ev);
    let moved = false;
    dragging = true;
    const on = (m: PointerEvent) => {
      if (m.pointerId !== ev.pointerId) return;
      const p = toRoom(m);
      moved ||= Math.hypot(p.x - start.x, p.y - start.y) > 1;
      if (moved) move(p.x - start.x, p.y - start.y, p);
    };
    const up = (m: PointerEvent) => {
      if (m.pointerId !== ev.pointerId) return;
      removeEventListener("pointermove", on);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      dragging = false;
      // A cancelled touch is not a tap.
      end(moved || m.type === "pointercancel");
    };
    addEventListener("pointermove", on);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
  };

  // Props: drag on a left-hand Desk. Notes: click anything named. Both swallow the Room's own clicks.
  scene.addEventListener(
    "pointerdown",
    (ev) => {
      const el = (ev.target as Element).closest<HTMLElement>("[data-prop]");
      if (noting || !el || el.closest(".desk.mirror")) return;
      const e = entries.get(el.dataset.prop!)!, from = structuredClone(e.get()) as [number, number];
      drag(ev, (dx, dy) => (applyValue(e, dragUV(from, dx, dy), scene), render()), save);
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
      if (noting) addNote(el.dataset.name!, el);
    },
    true,
  );
  function addNote(name: string, el: Element) {
    const i = saved.notes.findIndex((n) => n.name === name);
    const text = prompt(`Note on ${name} (empty deletes)`, saved.notes[i]?.text ?? "");
    if (text === null) return;
    const r = el.getBoundingClientRect(), p = toRoom({ clientX: r.left + r.width / 2, clientY: r.bottom });
    const prop = el.getAttribute("data-prop");
    const uv = prop ? `u, v ${propPlaces[prop as PropName].join(", ")}; ` : "";
    const note = { name, at: `${uv}room x ${Math.round(p.x)}, y ${Math.round(p.y)}`, text: text.trim() };
    if (i >= 0) saved.notes.splice(i, 1);
    if (note.text) saved.notes.push(note);
    save();
  }

  // The overlay: outlines drawn in SVG, grab areas as elements (touch-action works on those), in Room px.
  const layer = (z: string) => ({ position: "absolute", left: "0", top: "0", width: `${ROOM_W}px`, height: `${ROOM_H}px`, zIndex: z, pointerEvents: "none" });
  const overlay = document.createElementNS(SVGNS, "svg");
  overlay.setAttribute("data-editor", "");
  // Shown whichever scene is.
  overlay.setAttribute("data-in", "both");
  overlay.setAttribute("viewBox", `0 0 ${ROOM_W} ${ROOM_H}`);
  Object.assign(overlay.style, layer("1000"), { overflow: "hidden" });
  const grabs = h("div", { class: "layout-grabs", "data-editor": "", "data-in": "both", style: { ...layer("1001"), overflow: "hidden" } });
  // A finger on a Desk prop drags it instead of scrolling; the "Working on" sign shows so it can be placed.
  const style = h("style", {}, ".scene [data-prop] { touch-action: none; pointer-events: auto !important; } .scene .desk-sign { visibility: visible; }");
  scene.append(overlay, grabs, style);

  const panel = h("div", { class: "layout-editor", "data-editor": "", style: { position: "fixed", right: "8px", bottom: "8px", zIndex: "10000", background: "#1d1a2bee", color: "#fbf5ef", font: "11px/1.4 monospace", padding: "8px", borderRadius: "6px", maxWidth: "min(320px, calc(100vw - 32px))", maxHeight: narrow ? "45vh" : "60vh", overflow: "auto" } });
  document.querySelectorAll(".layout-editor, .pixel-painter").forEach((el) => el.remove());
  document.body.append(panel);
  const painter = createPainter({ room: scene, sprites, save: () => save(), note: addNote });

  const placed = (el: HTMLElement | null) => (el?.style.left ? { x: parseFloat(el.style.left), y: parseFloat(el.style.top) } : undefined);
  // Before the Room's first update nothing is placed yet: skip those.
  const context = (): Ctx => {
    const ball = placed(scene.querySelector<HTMLElement>(".football"));
    return {
      desksBottom: Math.max(0, ...[...scene.querySelectorAll<HTMLElement>(".desk")].map((d) => parseFloat(d.style.top) + DESK_H).filter(Number.isFinite)),
      ball: ball ? { x: ball.x + 3, y: ball.y + 7 } : { x: ROOM_W / 2, y: ROOM_H / 2 },
      desk: placed(scene.querySelector<HTMLElement>(".desk:not(.mirror)")) ?? { x: 0, y: 0 },
    };
  };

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
  const grab = (name: string, x: number, y: number, w: number, hh: number, cursor: string, onpointerdown: (ev: PointerEvent) => void) => {
    const g = h("div", { "data-grab": name, style: { position: "absolute", left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${hh}px`, cursor, touchAction: "none", pointerEvents: noting || painter.on ? "none" : "auto" } });
    g.addEventListener("pointerdown", onpointerdown);
    grabs.append(g);
  };

  /** A box's four edges, each draggable. */
  const drawBox = (e: Extract<Entry, { type: "box" }>, ctx: Ctx) => {
    const b = e.box(ctx), t = coarse ? 10 : 3;
    overlay.append(text(b.x0 + 1, b.y0 - 1, LABEL[e.name] ?? e.name, e.color));
    for (const edge of ["x0", "x1", "y0", "y1"] as const) {
      const vertical = edge[0] === "x", at = b[edge];
      const [x0, y0, x1, y1] = vertical ? [at, b.y0, at, b.y1] : [b.x0, at, b.x1, at];
      overlay.append(line(x0, y0, x1, y1, e.color), text(vertical ? x0 + 1 : (x0 + x1) / 2, vertical ? (y0 + y1) / 2 : y0 - 1, `${edge} ${at}`, e.color));
      grab(`${e.name}.${edge}`, x0 - (vertical ? t / 2 : 0), y0 - (vertical ? 0 : t / 2), vertical ? t : x1 - x0, vertical ? y1 - y0 : t, vertical ? "ew-resize" : "ns-resize", (ev) =>
        drag(ev, (_dx, _dy, p) => (e.setEdge(edge, Math.round(vertical ? p.x : p.y), ctx), drawOverlay()), save));
    }
  };
  /** A point's handle: the thing's own box, or one of its size at its value. */
  const handleBox = (e: Extract<Entry, { type: "point" }>, ctx: Ctx) => {
    if (e.size) {
      const v = e.get() as Pt, o = e.origin?.(ctx) ?? { x: 0, y: 0 }, [w, hh] = e.size;
      return { x: o.x + v.x - (e.anchor === "feet" ? w / 2 : 0), y: o.y + v.y - (e.anchor === "feet" ? hh : 0), w, h: hh };
    }
    const el = scene.querySelector<HTMLElement>(`[data-name="${e.el}"]`), at = placed(el);
    return el && at ? { ...at, w: el.offsetWidth, h: el.offsetHeight } : undefined;
  };
  const drawPoints = (ctx: Ctx) => {
    const found = [...entries.values()].flatMap((e) => {
      if (e.type !== "point" || !show.has(e.layer) || (e.scene ?? "room") !== current) return [];
      const b = handleBox(e, ctx);
      return b ? [{ e, b }] : [];
    });
    // Small ones last, on top of what they overlap.
    for (const { e, b } of found.sort((p, q) => q.b.w * q.b.h - p.b.w * p.b.h)) {
      const outline = document.createElementNS(SVGNS, "rect");
      for (const [k, v] of Object.entries({ x: b.x, y: b.y, width: b.w, height: b.h, fill: "none", stroke: "#fd6", "stroke-width": "0.5", "stroke-dasharray": "1 1" })) outline.setAttribute(k, String(v));
      overlay.append(outline, text(b.x, b.y - 0.5, e.name, "#fd6"));
      const min = coarse ? 14 : 8, w = Math.max(b.w, min), hh = Math.max(b.h, min);
      grab(e.name, b.x - (w - b.w) / 2, b.y - (hh - b.h) / 2, w, hh, "move", (ev) => {
        const from = structuredClone(e.get()) as Pt;
        drag(
          ev,
          (dx, dy) => (applyValue(e, { ...from, x: from.x + Math.round(dx), y: from.y + Math.round(dy) }, scene), render()),
          // A tap without a drag still reaches the thing under the handle.
          (moved) => (moved ? save() : e.el && scene.querySelector<HTMLElement>(`[data-name="${e.el}"]`)?.click()),
        );
      });
    }
  };

  /** The floor as walks see it, for the Desks and theme on screen. */
  const walkFloor = () => {
    const desks = scene.querySelectorAll(".desk").length || 1;
    return sceneFloor(current, desks, (scene.dataset.theme ?? "lofi") as RoomTheme);
  };
  /** Red where a Character can't stand, around where its feet would be. */
  const drawBlocked = () => {
    const floor = walkFloor(), W = ROOM_W - 16 + 1;
    let d = "";
    for (let i = 0, run = 0; i < floor.main.length; i++) {
      if (!floor.main[i]) run++;
      // Each run of blocked cells in a row, drawn around the Character's feet (8 right, 15 down from its top-left).
      if (run && (floor.main[i] || i % W === W - 1)) {
        const end = (i % W) + (floor.main[i] ? 0 : 1);
        d += `M${end - run + 7.5} ${TOP + ((i / W) | 0) + 14.5}h${run}v1h${-run}z`;
        run = 0;
      }
    }
    const path = document.createElementNS(SVGNS, "path");
    path.setAttribute("d", d);
    path.setAttribute("fill", "#f4405040");
    overlay.append(path);
  };
  /** The walk from my Character's place on screen to under the pointer, drawn at its feet. */
  const walkLine = document.createElementNS(SVGNS, "polyline");
  for (const [k, v] of Object.entries({ fill: "none", stroke: "#4f8", "stroke-width": "0.8" })) walkLine.setAttribute(k, v);
  scene.addEventListener("pointermove", (ev) => {
    const me = scene.querySelector<HTMLElement>(`.character-btn.me[data-in="${current}"]`);
    if (!show.has("path") || dragging || !me?.style.left) return walkLine.setAttribute("points", "");
    const floor = walkFloor(), from = placed(me)!;
    // Where a tap here would end up.
    const to = spotAt(floor, toRoom(ev), [...scene.querySelectorAll<HTMLElement>(`.character-btn:not(.me)[data-in="${current}"]`)].flatMap((el) => placed(el) ?? []));
    walkLine.setAttribute("points", findPath(floor, from, to).map((p) => `${p.x + 8},${p.y + 15}`).join(" "));
  });

  /** Each thing's tap box, the reach around it at this size, and where a Character stands to use it (at its feet). */
  const drawThings = () => {
    const c = thingsOnScreen(scene);
    if (!c) return;
    const r = REACH / (scene.getBoundingClientRect().width / ROOM_W);
    const rect = (x: number, y: number, w: number, hh: number, extra: Record<string, string>) => {
      const el = document.createElementNS(SVGNS, "rect");
      for (const [k, v] of Object.entries({ x, y, width: w, height: hh, fill: "none", stroke: "#f6f", "stroke-width": "0.5", ...extra })) el.setAttribute(k, String(v));
      overlay.append(el);
    };
    for (const t of sceneThings[current]) {
      const b = t.box(c);
      rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, {});
      rect(b.x0 - r, b.y0 - r, b.x1 - b.x0 + 2 * r, b.y1 - b.y0 + 2 * r, { rx: String(r), "stroke-width": "0.3", "stroke-dasharray": "1 1" });
      overlay.append(text(b.x0, b.y1 + 3, t.label, "#f6f"));
      for (const p of t.spots(c)) rect(p.x + 6, p.y + 14, 4, 2, { fill: "#f6f" });
    }
  };

  const render = () => (drawOverlay(), drawPanel());
  function drawOverlay() {
    // Notes and paint click the sprites themselves.
    scene.toggleAttribute("data-picking", noting || painter.on);
    overlay.replaceChildren();
    grabs.replaceChildren();
    const ctx = context(), db = ctx.desksBottom;
    if (show.has("blocked")) drawBlocked();
    if (show.has("path")) overlay.append(walkLine);
    if (show.has("taps")) drawThings();
    if (current === "room") {
      if (show.has("wall")) overlay.append(line(0, WALL, ROOM_W, WALL, "#7cf"), text(2, WALL - 1, `WALL ${WALL}`, "#7cf"));
      if (show.has("walkup")) overlay.append(line(0, db - 12, ROOM_W, db - 12, "#fd6", { "stroke-dasharray": "2 1" }), text(2, db - 13, `walk-up front ${db - 12} (desksBottom - 12)`, "#fd6"));
      for (const n of saved.notes) {
        const m = n.at.match(/room x (-?\d+), y (-?\d+)/);
        if (m) overlay.append(text(+m[1] - 2, +m[2], "✎", "#ff0"));
      }
    }
    // Points under the box edges, so an edge crossing a handle stays grabbable.
    drawPoints(ctx);
    for (const e of entries.values()) if (e.type === "box" && show.has(e.name) && (e.scene ?? "room") === current) drawBox(e, ctx);
  }

  const heading = (t: string) => h("strong", { style: { display: "block", marginTop: "6px" } }, t);
  const slider = (e: Extract<Entry, { type: "number" }>) => {
    const range = h("input", { type: "range", min: String(e.min), max: String(e.max), step: String(e.step), "aria-label": `${e.name} slider`, style: { verticalAlign: "middle", maxWidth: "140px" } });
    const num = h("input", { type: "number", step: String(e.step), "aria-label": e.name, style: { width: "4em" } });
    range.value = num.value = String(e.get());
    const set = (from: HTMLInputElement) => {
      applyValue(e, Number(from.value), scene);
      range.value = num.value = String(e.get());
      drawOverlay();
    };
    range.addEventListener("input", () => set(range));
    range.addEventListener("change", save);
    num.addEventListener("change", () => (set(num), save()));
    return h("div", {}, `${e.name} `, range, " ", num);
  };
  /** Registered sections are built once, so they keep their state across redraws. */
  const built = new Map<string, HTMLElement>();
  function drawPanel() {
    const readout = (Object.keys(propPlaces) as PropName[]).map((k) => `${k}: [${propPlaces[k].join(", ")}]`).join("\n");
    const here = [...entries.values()].filter((e) => (e.scene ?? "room") === current);
    const moved = here.filter((e) => e.type === "point" && differs(e, snapshot(), { values: {}, notes: [] })).map((e) => `${e.name}: ${(e.get() as Pt).x}, ${(e.get() as Pt).y}`);
    const numbers = here.filter((e): e is Extract<Entry, { type: "number" }> => e.type === "number");
    const titles = new Set([...numbers.flatMap((e) => e.section ?? []), ...sections.keys()]);
    const picker = h("select", { "aria-label": "Scene" }, ...[["", "My view"], ...scenes].map(([id, t]) => h("option", { value: id, selected: id === (picked ?? "") }, t)));
    picker.addEventListener("change", () => {
      picked = (picker.value || undefined) as SceneId | undefined;
      showScene?.(picked);
      current = picked ?? onScreen();
      render();
    });
    const toggle = h("button", { type: "button", "aria-expanded": String(open), onclick: () => ((open = !open), drawPanel()) }, `Layout Editor ${open ? "▾" : "▸"}`);
    // Hidden, not removed, while collapsed: the sections keep themselves up to date only while on the page.
    const body = h("div", { hidden: !open },
      h("label", {}, "Scene ", picker),
      h("pre", { style: { margin: "4px 0" } }, [current === "room" ? readout : "", ...moved].filter(Boolean).join("\n")),
      ...numbers.filter((e) => !e.section).map(slider),
      h("div", {}, ...Object.keys(LAYERS).map((l) => {
        const c = h("input", { type: "checkbox", checked: show.has(l) });
        c.addEventListener("change", () => (c.checked ? show.add(l) : show.delete(l), render()));
        return h("label", { style: { display: "block" } }, c, ` ${LAYERS[l]}`);
      })),
      h("button", { type: "button", "aria-pressed": String(noting), onclick: () => ((noting = !noting), painter.toggle(false), render()) }, noting ? "Notes: on (click an item)" : "Notes: off"),
      " ",
      // Collapses the panel on a phone, out of the painter's and the Room's way.
      h("button", { type: "button", "aria-pressed": String(painter.on), onclick: () => (painter.toggle(), (noting = false), narrow && painter.on && (open = false), render()) }, painter.on ? "Paint: on (click a sprite)" : "Paint: off"),
      h("pre", { style: { margin: "4px 0", whiteSpace: "pre-wrap" } }, saved.notes.map((n) => `✎ ${n.name}: ${n.text}`).join("\n")),
      h("button", { type: "button", onclick: copy }, "Copy for Claude"),
      " ",
      h("button", { type: "button", onclick: () => (localStorage.removeItem(KEY), location.reload()) }, "Reset"),
      ...[...titles].flatMap((t) => {
        const build = sections.get(t);
        if (build && !built.has(t)) built.set(t, build());
        return [heading(t), ...numbers.filter((e) => e.section === t).map(slider), ...(build ? [built.get(t)!] : [])];
      }),
      ...(extra ? [extra] : []),
    );
    panel.replaceChildren(toggle, body);
  }
  async function copy() {
    const t = handoff({ ...snapshot(), notes: saved.notes }, undefined, painter.blocks());
    try {
      await navigator.clipboard.writeText(t);
    } catch {
      prompt("Copy this:", t);
    }
  }
  // Applies the saved edits, in registration order (a value that follows another comes after it).
  onRegister((e) => {
    if (e && e.name in saved.values) applyValue(e, saved.values[e.name], scene);
    render();
  });
  // Desks and the Football move with the live Room; keep the outlines on them.
  const tick = setInterval(() => !dragging && drawOverlay(), 1000);
  const views = new MutationObserver(() => {
    if (!picked && onScreen() !== current) ((current = onScreen()), render());
  });
  views.observe(scene, { attributeFilter: ["data-view"] });
  detach = () => (clearInterval(tick), views.disconnect(), painter.destroy());
}
