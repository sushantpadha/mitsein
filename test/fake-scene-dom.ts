// A stand-in DOM, enough for `createScene`, so the Room scene's choreography runs under Vitest's fake timers.
// Set `record` to a list to have every change to the drawing written to it, in order.
import { vi } from "vitest";

export const record: { lines?: string[] } = {};
let ids = 0;
const note = (el: FakeEl, what: string) => record.lines?.push(`${Date.now()} ${el.label()} ${what}`);
const dashed = (k: string) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

function styleOf(el: FakeEl) {
  const values: Record<string, string> = {};
  const set = (k: string, v: unknown) => {
    if (values[k] === String(v)) return;
    values[k] = String(v);
    note(el, `style ${k}=${v}`);
  };
  return new Proxy(values, {
    get(_, k: string) {
      if (k === "setProperty") return (name: string, v: string) => set(name, v);
      if (k === "getPropertyValue") return (name: string) => values[name] ?? "";
      if (k === "removeProperty") return (name: string) => void delete values[name];
      return values[k] ?? "";
    },
    set: (_, k: string, v) => (set(k === "cssText" ? k : dashed(k), v), true),
  });
}

/** `tag`, `.class` and `[data-x="y"]`, joined, as a list of alternatives. */
function matches(el: FakeEl, selector: string) {
  return selector.split(",").some((one) => {
    const parts = one.trim().match(/^[a-z]+|\.[\w-]+|\[[\w-]+(="[^"]*")?\]|>|\s+/g) ?? [];
    return parts.every((p) => {
      if (p.startsWith(".")) return el.classList.contains(p.slice(1));
      if (p.startsWith("[")) {
        const [name, value] = p.slice(1, -1).split("=");
        const has = el.getAttribute(name);
        return has !== null && (value === undefined || has === value.slice(1, -1));
      }
      return el.tag === p;
    });
  });
}

export class FakeEl {
  id = ++ids;
  children: (FakeEl | string)[] = [];
  parent?: FakeEl;
  private attrs: Record<string, string> = {};
  private listeners: Record<string, ((e: unknown) => void)[]> = {};
  style: any = styleOf(this);
  dataset: Record<string, string> = new Proxy({} as Record<string, string>, {
    set: (t, k: string, v) => (t[k] !== String(v) && note(this, `data ${k}=${v}`), (t[k] = String(v)), true),
    deleteProperty: (t, k: string) => (k in t && note(this, `data -${k}`), delete t[k], true),
  });
  [key: string]: any;
  constructor(public tag: string) {}

  label() {
    return `${this.tag}#${this.id}`;
  }
  get className(): string {
    return this.attrs.class ?? "";
  }
  set className(v: string) {
    this.setAttribute("class", v);
  }
  get classList() {
    const list = () => this.className.split(/\s+/).filter(Boolean);
    const write = (c: string[]) => (this.className = c.join(" "));
    return {
      contains: (c: string) => list().includes(c),
      add: (...cs: string[]) => void write([...new Set([...list(), ...cs])]),
      remove: (...cs: string[]) => void write(list().filter((c) => !cs.includes(c))),
      toggle: (c: string, on = !list().includes(c)) => (write(on ? [...new Set([...list(), c])] : list().filter((x) => x !== c)), on),
    };
  }
  setAttribute(name: string, v: unknown) {
    if (name.startsWith("data-")) return void (this.dataset[name.slice(5)] = String(v));
    if (this.attrs[name] === String(v)) return;
    this.attrs[name] = String(v);
    note(this, `${name}=${v}`);
  }
  getAttribute(name: string): string | null {
    return (name.startsWith("data-") ? this.dataset[name.slice(5)] : this.attrs[name]) ?? null;
  }
  removeAttribute(name: string) {
    delete this.attrs[name];
  }
  hasAttribute(name: string) {
    return this.getAttribute(name) !== null;
  }
  toggleAttribute(name: string, on = !this.hasAttribute(name)) {
    if (on) this.setAttribute(name, "");
    else this.removeAttribute(name);
    return on;
  }
  get hidden(): boolean {
    return this.hasAttribute("hidden");
  }
  set hidden(on: boolean) {
    this.toggleAttribute("hidden", on);
  }
  addEventListener(type: string, f: (e: unknown) => void) {
    (this.listeners[type] ??= []).push(f);
  }
  removeEventListener(type: string, f: (e: unknown) => void) {
    this.listeners[type] = (this.listeners[type] ?? []).filter((x) => x !== f);
  }
  private adopt(kids: (FakeEl | string)[]) {
    for (const k of kids) if (typeof k !== "string") (k.detach(), (k.parent = this), note(this, `+ ${k.label()}`));
    return kids;
  }
  private detach() {
    if (!this.parent) return;
    this.parent.children = this.parent.children.filter((c) => c !== this);
    this.parent = undefined;
  }
  append(...kids: (FakeEl | string)[]) {
    this.children.push(...this.adopt(kids));
  }
  prepend(...kids: (FakeEl | string)[]) {
    this.children.unshift(...this.adopt(kids));
  }
  replaceChildren(...kids: (FakeEl | string)[]) {
    if (this.children.length) note(this, "emptied");
    for (const c of [...this.children]) if (typeof c !== "string") c.parent = undefined;
    this.children = [];
    this.append(...kids);
  }
  replaceWith(other: FakeEl) {
    const p = this.parent;
    if (!p) return;
    const i = p.children.indexOf(this);
    note(p, `${this.label()} -> ${other.label()}`);
    other.detach();
    p.children[i] = other;
    other.parent = p;
    this.parent = undefined;
  }
  before(other: FakeEl) {
    const p = this.parent!;
    other.detach();
    p.children.splice(p.children.indexOf(this), 0, other);
    other.parent = p;
  }
  remove() {
    if (this.parent) note(this, "removed");
    this.detach();
  }
  get textContent(): string {
    return this.children.map((c) => (typeof c === "string" ? c : c.textContent)).join("");
  }
  set textContent(t: string) {
    if (t === this.textContent) return;
    note(this, `text ${t}`);
    this.children = t ? [String(t)] : [];
  }
  private elements(): FakeEl[] {
    return this.children.filter((c): c is FakeEl => typeof c !== "string");
  }
  get firstElementChild() {
    return this.elements()[0] ?? null;
  }
  querySelectorAll(selector: string): FakeEl[] {
    return this.elements().flatMap((c) => [...(matches(c, selector) ? [c] : []), ...c.querySelectorAll(selector)]);
  }
  querySelector(selector: string): FakeEl | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  closest(selector: string): FakeEl | null {
    return matches(this, selector) ? this : (this.parent?.closest(selector) ?? null);
  }
  contains(other: FakeEl): boolean {
    return other === this || this.elements().some((c) => c.contains(other));
  }
  get isConnected() {
    return true;
  }
  get offsetWidth() {
    return 0;
  }
  get ownerDocument() {
    return (globalThis as any).document;
  }
  getClientRects() {
    return [{}];
  }
  focus() {}
  animate() {}
}

const reduced = { motion: false };
export const reduceMotion = (on: boolean) => (reduced.motion = on);

/** Puts the stand-ins where the scene looks for them, under fake timers that start at `start`. */
export function installDom(start: number) {
  vi.useFakeTimers({ now: start });
  ids = 0;
  reduced.motion = false;
  const document = {
    createElement: (tag: string) => {
      const el = new FakeEl(tag);
      // `svg()` reads a template's parsed markup back as one node.
      if (tag === "template")
        Object.defineProperty(el, "innerHTML", {
          set(markup: string) {
            const art = new FakeEl("svg");
            art.outerHTML = markup;
            el.content = { firstElementChild: art };
          },
        });
      return el;
    },
    documentElement: new FakeEl("html"),
    addEventListener() {},
    activeElement: null,
    hidden: false,
  };
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("location", { search: "" });
  vi.stubGlobal("matchMedia", () => ({ matches: reduced.motion }));
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {}, removeItem() {} });
  vi.stubGlobal("requestAnimationFrame", (f: () => void) => setTimeout(f, 16));
  vi.stubGlobal("MutationObserver", class { observe() {} disconnect() {} });
}

export function removeDom() {
  record.lines = undefined;
  vi.unstubAllGlobals();
  vi.useRealTimers();
}
