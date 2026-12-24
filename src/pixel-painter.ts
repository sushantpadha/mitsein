// The dev-only pixel painter, the Layout Editor's "Paint" mode: click a sprite, repaint it, and every copy
// on the page follows. Imported only by the editor, so production builds drop it.
import { basePalette, render } from "./assets";
import { h, svg } from "./dom";
import { addColor, type Cell, commit, type History, line, type Named, nameSprites, paint, printSprite, redo, resize, same, setColor, type Side, start, undo, widthOf } from "./pixel-edit";
import { current, idOf, original, setEdit, type Sprite } from "./sprites";

// Where sprites live. Anything exported from these is named without further work.
const found = import.meta.glob<object>(["./assets.ts", "./garden/**/*.ts", "./**/*-art.ts"], { eager: true });
export const manifest = () =>
  nameSprites(
    Object.entries(found)
      .sort(([a], [b]) => Number(b === "./assets.ts") - Number(a === "./assets.ts") || a.localeCompare(b))
      .map(([path, m]) => [path.replace("./", "src/"), m]),
    idOf,
  );

const draw = (s: Sprite) => render(s.rows, s.colors, s.scenic);

/** The copy block's lines for every edited sprite, by file. */
export function spriteBlocks(edits: Record<string, Sprite>, names = manifest()): string[] {
  const files = new Map<string, string[]>();
  for (const [name, edit] of Object.entries(edits)) {
    const n = names.get(name);
    if (!n || draw(edit) === draw(original(n.id).sprite)) continue;
    let also = n.also.length ? ` (also ${n.also.join(", ")})` : "";
    const { site } = original(n.id);
    const sharing = [...names.values()].filter((o) => o.id !== n.id && original(o.id).site === site);
    if (sharing.length) also += ` (one pix() call also draws ${sharing.map((o) => o.name).join(", ")}: give this one its own rows, don't replace the call)`;
    files.set(n.file, [...(files.get(n.file) ?? []), `${name}${also}:\n${printSprite(edit)}`]);
  }
  return [...files].map(([file, out]) => [`Pixel painter changes for ${file} (each replaces that sprite's pix() or scenic() call, unless it says the call is shared):`, ...out].join("\n"));
}

/** Brings one drawn copy of a sprite up to date, keeping its feet where they were if its size changed. */
function sync(el: SVGElement) {
  const fresh = svg(current(original(Number(el.dataset.sprite)).markup));
  const size = (e: Element) => [Number(e.getAttribute("width")), Number(e.getAttribute("height"))];
  const [w0, h0] = size(el), [w, hh] = size(fresh);
  if (w === w0 && hh === h0 && fresh.innerHTML === el.innerHTML) return;
  for (const a of ["viewBox", "width", "height"]) el.setAttribute(a, fresh.getAttribute(a)!);
  if (fresh.hasAttribute("data-edge")) el.setAttribute("data-edge", fresh.getAttribute("data-edge")!);
  else el.removeAttribute("data-edge");
  el.replaceChildren(...fresh.childNodes);
  // Things placed from their sprite's size: the wrapper (or the Mug or Water Bottle button) holds left and top.
  let at = el.parentElement;
  if (at?.matches(".mug-sprite, .bottle-sprite")) at = at.parentElement;
  if (at?.style.left && (w !== w0 || hh !== h0)) {
    at.style.left = `${parseFloat(at.style.left) - (w - w0) / 2}px`;
    at.style.top = `${parseFloat(at.style.top) - (hh - h0)}px`;
  }
}
const syncAll = (root: Element | Document) => root.querySelectorAll<SVGElement>("svg[data-sprite]").forEach((el) => !el.closest("[data-editor]") && sync(el));

export interface PainterHost {
  /** The Room scene: in Paint mode its clicks pick a sprite instead of reaching the Room. */
  room: Element;
  /** The saved edits, by sprite name; changed in place. */
  sprites: Record<string, Sprite>;
  save(): void;
  /** Pins an art note to something that can't be painted. */
  note(name: string, el: Element): void;
}

export function createPainter(host: PainterHost) {
  const names = manifest();
  const histories = new Map<string, History>();
  /** Takes every listener off the page again (see destroy). */
  const gone = new AbortController();
  const { signal } = gone;
  const apply = (n: Named, s: Sprite) => {
    const markup = draw(s);
    setEdit(n.id, markup === draw(original(n.id).sprite) ? undefined : markup);
    syncAll(document);
  };
  for (const [name, s] of Object.entries(host.sprites)) {
    const n = names.get(name);
    if (n) apply(n, s);
  }
  // Copies built earlier and attached later (a tab's panel) catch up as they appear.
  const observer = new MutationObserver((changes) => {
    for (const c of changes)
      for (const node of c.addedNodes) {
        if (!(node instanceof Element) || node.closest("[data-editor]")) continue;
        if (node.matches("svg[data-sprite]")) sync(node as SVGElement);
        syncAll(node);
      }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  let on = false;
  let open: Named | undefined;
  let tool: "paint" | "erase" | "pick" = "paint";
  let letter = "o";
  let tint = "#f2c48d";
  /** Other sprites under the last click, topmost first. */
  let under: string[] = [];

  const box = h("div", { class: "pixel-painter", "data-editor": "", hidden: true, role: "dialog", "aria-label": "Pixel painter" });
  const narrow = matchMedia("(max-width: 600px)");
  Object.assign(box.style, { position: "fixed", zIndex: "10001", background: "#1d1a2bf5", color: "#fbf5ef", font: "12px/1.4 monospace", padding: "8px", borderRadius: "6px", overflow: "auto", boxSizing: "border-box" });
  const dock = () =>
    Object.assign(box.style, narrow.matches ? { left: "0", right: "0", bottom: "0", top: "auto", width: "auto", maxHeight: "68vh" } : { left: "auto", right: "8px", top: "8px", bottom: "auto", width: "340px", maxHeight: "calc(100vh - 16px)" });
  dock();
  narrow.addEventListener("change", dock, { signal });
  document.body.append(box);

  const history = () => histories.get(open!.name)!;
  function show(name: string) {
    open = names.get(name)!;
    if (!histories.has(name)) histories.set(name, start(host.sprites[name] ?? original(open.id).sprite));
    redraw();
  }
  /** Keeps `h`'s sprite as the edit, on screen and in storage. */
  function set(next: History) {
    histories.set(open!.name, next);
    if (draw(next.now) === draw(original(open!.id).sprite) && same(next.now, original(open!.id).sprite)) delete host.sprites[open!.name];
    else host.sprites[open!.name] = next.now;
    apply(open!, next.now);
    host.save();
    redraw();
  }
  const change = (s: Sprite) => set(commit(history(), s));

  const NS = "http://www.w3.org/2000/svg";
  const canvas = document.createElementNS(NS, "svg");
  canvas.setAttribute("aria-label", "Sprite canvas");
  canvas.setAttribute("role", "img");
  Object.assign(canvas.style, { display: "block", margin: "6px auto", touchAction: "none", cursor: "crosshair", userSelect: "none" });
  function drawCanvas(s: Sprite) {
    const w = widthOf(s), hh = s.rows.length, colors: Record<string, string> = { ...basePalette, ...s.colors };
    canvas.setAttribute("viewBox", `0 0 ${w} ${hh}`);
    canvas.setAttribute("shape-rendering", "crispEdges");
    Object.assign(canvas.style, { width: `min(100%, ${w * 24}px, ${(34 * w) / hh}vh)`, aspectRatio: `${w} / ${hh}`, color: tint });
    const cells: Element[] = [];
    for (let y = 0; y < hh; y++)
      for (let x = 0; x < w; x++) {
        const rect = document.createElementNS(NS, "rect");
        const fill = colors[s.rows[y][x]] ?? ((x + y) % 2 ? "#4a4660" : "#5b5774");
        for (const [k, v] of Object.entries({ x, y, width: 1, height: 1, fill, stroke: "#0006", "stroke-width": 0.04 })) rect.setAttribute(k, String(v));
        cells.push(rect);
      }
    canvas.replaceChildren(...cells);
  }
  const cellAt = (e: PointerEvent): Cell => {
    const r = canvas.getBoundingClientRect(), s = history().now;
    return [Math.floor(((e.clientX - r.left) / r.width) * widthOf(s)), Math.floor(((e.clientY - r.top) / r.height) * s.rows.length)];
  };
  canvas.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();
    let at = cellAt(ev);
    if (tool === "pick") {
      const c = history().now.rows[at[1]]?.[at[0]] ?? ".";
      if (c in { ...basePalette, ...history().now.colors }) (letter = c), (tool = "paint");
      else tool = "erase";
      return redraw();
    }
    const ink = tool === "erase" ? "." : letter;
    let stroke = paint(history().now, [at], ink);
    const preview = () => (drawCanvas(stroke), apply(open!, stroke));
    preview();
    canvas.setPointerCapture(ev.pointerId);
    const move = (m: PointerEvent) => {
      if (m.pointerId !== ev.pointerId) return;
      const to = cellAt(m);
      stroke = paint(stroke, line(at, to), ink);
      at = to;
      preview();
    };
    const up = (m: PointerEvent) => {
      if (m.pointerId !== ev.pointerId) return;
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      change(stroke);
    };
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
  });

  const button = (label: string, onclick: () => void, pressed?: boolean, disabled = false) =>
    h("button", { type: "button", "aria-pressed": pressed === undefined ? undefined : String(pressed), disabled, onclick, style: { minWidth: "40px", minHeight: "40px", margin: "2px", border: pressed ? "3px solid #fd6" : "1px solid #888" } }, label);
  const row = (...kids: (Node | string)[]) => h("div", {}, ...kids);
  const picker = () => {
    const s = h("select", { "aria-label": "Sprite", style: { minHeight: "40px", maxWidth: "calc(100% - 90px)" } }, ...[...names.keys()].sort().map((n) => h("option", { value: n, selected: n === open?.name }, n)));
    s.addEventListener("change", () => ((under = []), show(s.value)));
    return s;
  };

  function redraw() {
    if (!open) return;
    const past = history(), s = past.now;
    const colors: Record<string, string> = { ...basePalette, ...s.colors };
    // Undo can take away the colour on the brush.
    if (!colors[letter]) letter = "o";
    const swatch = ([c, v]: [string, string]) => {
      const b = button(v === "currentColor" ? `${c} tint` : c, () => ((letter = c), (tool = "paint"), redraw()), tool === "paint" && letter === c);
      Object.assign(b.style, { background: v === "currentColor" ? tint : v, color: "#fff", textShadow: "0 0 3px #000, 0 0 3px #000" });
      b.setAttribute("aria-label", `Colour ${c}: ${v === "currentColor" ? "the Character's tint" : v}`);
      return b;
    };
    const fixed = /^#[0-9a-f]{6}$/i.test(colors[letter] ?? "");
    const well = h("input", { type: "color", "aria-label": `Change colour ${letter}`, disabled: !fixed, value: fixed ? colors[letter] : "#000000", style: { width: "48px", height: "40px", verticalAlign: "middle" } });
    well.addEventListener("input", () => apply(open!, setColor(s, letter, well.value)));
    well.addEventListener("change", () => change(setColor(s, letter, well.value)));
    const size = (side: Side, t: string) => h("span", { style: { whiteSpace: "nowrap", marginRight: "8px" } }, `${t} `, ...([1, -1] as const).map((by) => {
      const b = button(by > 0 ? "+" : "−", () => change(resize(s, side, by)));
      b.setAttribute("aria-label", `${by > 0 ? "Add" : "Remove"} ${side === "top" || side === "bottom" ? "row" : "column"} at ${side}`);
      return b;
    }));
    drawCanvas(s);
    box.replaceChildren(
      row(picker(), " ", button("Close", () => ((box.hidden = true), (open = undefined)))),
      ...(under.length > 1 ? [row("Also here: ", ...under.filter((n) => n !== open!.name).map((n) => button(n, () => show(n))))] : []),
      row(`${widthOf(s)} x ${s.rows.length}, ${open.file}`),
      canvas,
      row(
        button("Paint", () => ((tool = "paint"), redraw()), tool === "paint"),
        button("Erase", () => ((tool = "erase"), redraw()), tool === "erase"),
        button("Pick", () => ((tool = "pick"), redraw()), tool === "pick"),
        button("Undo", () => set(undo(history())), undefined, !past.past.length),
        button("Redo", () => set(redo(history())), undefined, !past.future.length),
        button("Revert", () => change(original(open!.id).sprite), undefined, same(s, original(open.id).sprite)),
      ),
      row(...Object.entries(colors).map(swatch), well, button("+ Colour", () => {
        const added = addColor(s, basePalette, "#888888");
        letter = added.letter;
        tool = "paint";
        change(added.sprite);
      })),
      row(size("top", "Top"), size("bottom", "Bottom"), size("left", "Left"), size("right", "Right")),
    );
    box.hidden = false;
  }

  /** Something with no pix() rows behind it: say so, and offer a note. */
  function codeDrawn(el: Element) {
    open = undefined;
    const target = el.closest("[data-name]") ?? el.closest("[class]") ?? el;
    const name = target.getAttribute("data-name") ?? target.getAttribute("class")?.split(" ")[0] ?? "background";
    box.replaceChildren(
      row(`${name}: drawn by code: not paintable`),
      row(button("Add note", () => host.note(name, target)), button("Close", () => (box.hidden = true))),
    );
    box.hidden = false;
  }

  /** The topmost sprite at a point, ignoring what only catches the pointer. */
  function pickAt(x: number, y: number) {
    const all = h("style", {}, "* { pointer-events: auto !important; }");
    document.head.append(all);
    const hits = document.elementsFromPoint(x, y).filter((e) => !e.closest("[data-editor]") && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
    all.remove();
    const nameOf = (el: Element | null) => {
      const id = Number(el?.getAttribute("data-sprite"));
      return id ? [...names.values()].find((n) => n.id === id)?.name : undefined;
    };
    under = [...new Set(hits.flatMap((e) => nameOf(e.closest("svg")) ?? []))];
    // A painted pixel counts before a sprite's empty corner or hollow, unless code drew it: then a sprite
    // lying above it wins (the Mug's middle, over the Desk).
    const pixel = hits.findIndex((e) => e.tagName === "rect");
    const painted = hits[pixel]?.closest("svg");
    const above = hits.slice(0, pixel < 0 ? hits.length : pixel).find((e) => nameOf(e.closest("svg")))?.closest("svg");
    const el = nameOf(painted ?? null) ? painted : (above ?? painted);
    const name = nameOf(el ?? null);
    if (!name) return codeDrawn(el ?? hits[0] ?? document.body);
    const owner = el!.parentElement;
    if (owner) tint = getComputedStyle(owner).color;
    show(name);
  }

  // In Paint mode a click on the Room, or on a sprite elsewhere (a Send button's icon), picks it. Anything
  // else on the page works as usual.
  for (const type of ["pointerdown", "click"] as const)
    document.addEventListener(
      type,
      (e) => {
        const target = e.target as Element;
        if (!on || target.closest("[data-editor]") || !(host.room.contains(target) || target.closest("svg[data-sprite]"))) return;
        e.stopPropagation();
        if (type === "pointerdown") return;
        e.preventDefault();
        pickAt((e as MouseEvent).clientX, (e as MouseEvent).clientY);
      },
      { capture: true, signal },
    );
  addEventListener(
    "keydown",
    (e) => {
      const k = e.key.toLowerCase();
      if (!open || box.hidden || !(e.ctrlKey || e.metaKey) || (k !== "z" && k !== "y")) return;
      // A text field keeps its own undo.
      if ((e.target as Element).closest?.("input:not([type=color], [type=range], [type=checkbox]), textarea, [contenteditable]")) return;
      e.preventDefault();
      set(k === "y" || e.shiftKey ? redo(history()) : undo(history()));
    },
    { signal },
  );

  return {
    get on() {
      return on;
    },
    toggle(value = !on) {
      on = value;
      if (on) return;
      box.hidden = true;
      open = undefined;
    },
    blocks: () => spriteBlocks(host.sprites, names),
    destroy() {
      gone.abort();
      observer.disconnect();
      box.remove();
      on = false;
    },
  };
}
