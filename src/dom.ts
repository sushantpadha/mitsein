import { current } from "./sprites";

type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, unknown>;

/** Tiny element builder: `on*` attrs become listeners, `class`/`style` are set as-is. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: Child[]) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v as EventListener);
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k in el && k !== "list" && typeof v !== "string") (el as any)[k] = v;
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  el.append(...(kids.filter((c) => c !== null && c !== undefined && c !== false) as (Node | string)[]).map(String2));
  return el;
}
const String2 = (c: Node | string | number) => (typeof c === "number" ? String(c) : c);

/** Parses trusted SVG markup (from the asset manifest) into a node. */
export function svg(markup: string): Element {
  const t = document.createElement("template");
  t.innerHTML = import.meta.env.DEV ? current(markup) : markup;
  return t.content.firstElementChild!;
}
