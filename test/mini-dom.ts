/**
 * A small DOM with real event dispatch (capture, bubble, stopPropagation, document then window), for the modules that
 * only need a tree, focus and boxes. No layout: a test sets an element's `rect` itself.
 */
type Listener = { type: string; f: (e: any) => void; capture: boolean };

export class Ev {
  defaultPrevented = false;
  stopped = false;
  target: any = null;
  constructor(public type: string, init: Record<string, unknown> = {}) {
    Object.assign(this, init);
  }
  preventDefault() {
    this.defaultPrevented = true;
  }
  stopPropagation() {
    this.stopped = true;
  }
}

export class Target {
  private listeners: Listener[] = [];
  parent: Target | null = null;
  addEventListener(type: string, f: (e: any) => void, capture: boolean | object = false) {
    this.listeners.push({ type, f, capture: capture === true });
  }
  removeEventListener(type: string, f: (e: any) => void) {
    this.listeners = this.listeners.filter((l) => l.type !== type || l.f !== f);
  }
  dispatchEvent(e: any): boolean {
    e.target ??= this;
    const path: Target[] = [];
    for (let n: Target | null = this; n; n = n.parent) path.push(n);
    const run = (n: Target, capture?: boolean) => n.listeners.filter((l) => l.type === e.type && (capture === undefined || l.capture === capture)).forEach((l) => l.f(e));
    for (let i = path.length - 1; i > 0 && !e.stopped; i--) run(path[i], true);
    if (!e.stopped) run(this);
    for (let i = 1; i < path.length && !e.stopped; i++) run(path[i], false);
    return !e.defaultPrevented;
  }
}

/** One compound selector: tag, .class, [attr], [attr="v"] and :not(compound). */
function matches(el: Node, selector: string): boolean {
  return selector.split(",").some((part) => {
    let rest = part.trim();
    const nots: string[] = [];
    rest = rest.replace(/:not\(([^)]*)\)/g, (_, s) => (nots.push(s), ""));
    const tokens = rest.match(/\[[^\]]*\]|\.[\w-]+|^[\w-]+/g) ?? [];
    return (
      tokens.every((t) => {
        if (t[0] === ".") return el.classList.contains(t.slice(1));
        if (t[0] !== "[") return el.tagName === t;
        const [name, v] = t.slice(1, -1).split("=");
        return el.getAttribute(name) !== null && (v === undefined || el.getAttribute(name) === v.replace(/"/g, ""));
      }) && !nots.some((n) => matches(el, n))
    );
  });
}

export class Node extends Target {
  childNodes: (Node | string)[] = [];
  private attrs: Record<string, string> = {};
  style: Record<string, string> = {};
  hidden = false;
  disabled = false;
  rect = { x: 0, y: 0, width: 0, height: 0 };
  offsetWidth = 0;
  offsetHeight = 0;
  clientWidth = 0;
  clientHeight = 0;
  clientLeft = 0;
  clientTop = 0;
  constructor(public tagName: string, public ownerDocument: Doc) {
    super();
  }
  get nodeType() {
    return 1;
  }
  get dataset(): Record<string, string> {
    return new Proxy({} as Record<string, string>, {
      get: (_, k: string) => this.attrs[`data-${k}`],
      set: (_, k: string, v) => ((this.attrs[`data-${k}`] = String(v)), true),
    });
  }
  get content() {
    return { firstElementChild: new Node("svg", this.ownerDocument) };
  }
  set innerHTML(_: string) {}
  get className() {
    return this.attrs.class ?? "";
  }
  set className(c: string) {
    this.attrs.class = c;
  }
  get classList() {
    const all = () => this.className.split(" ").filter(Boolean);
    const set = (c: string[]) => void (this.attrs.class = c.join(" "));
    const toggle = (c: string, on = !all().includes(c)) => (set([...all().filter((x) => x !== c), ...(on ? [c] : [])]), on);
    return { contains: (c: string) => all().includes(c), add: (c: string) => void toggle(c, true), remove: (...c: string[]) => set(all().filter((x) => !c.includes(x))), toggle };
  }
  setAttribute(name: string, v: string) {
    this.attrs[name] = v;
  }
  getAttribute(name: string): string | null {
    return this.attrs[name] ?? null;
  }
  get children(): Node[] {
    return this.childNodes.filter((c): c is Node => typeof c !== "string");
  }
  get parentElement(): Node | null {
    return this.parent instanceof Node ? this.parent : null;
  }
  get isConnected(): boolean {
    return this === this.ownerDocument.body || !!this.parentElement?.isConnected;
  }
  private adopt(kids: (Node | string)[]) {
    for (const k of kids) if (typeof k !== "string") (k.remove(), (k.parent = this));
    return kids;
  }
  append(...kids: (Node | string)[]) {
    this.childNodes.push(...this.adopt(kids));
  }
  prepend(...kids: (Node | string)[]) {
    this.childNodes.unshift(...this.adopt(kids));
  }
  replaceChildren(...kids: (Node | string)[]) {
    for (const k of this.children) k.remove();
    this.childNodes = [];
    this.append(...kids);
  }
  remove() {
    const p = this.parentElement;
    if (!p) return;
    // As a browser does, focus falls to the body when what held it leaves.
    if (this.contains(this.ownerDocument.activeElement)) this.ownerDocument.activeElement = this.ownerDocument.body;
    p.childNodes = p.childNodes.filter((c) => c !== this);
    this.parent = null;
  }
  contains(other: unknown): boolean {
    for (let n = other as Target | null; n; n = n.parent) if (n === this) return true;
    return false;
  }
  closest(selector: string): Node | null {
    return matches(this, selector) ? this : (this.parentElement?.closest(selector) ?? null);
  }
  querySelectorAll(selector: string): Node[] {
    return this.children.flatMap((c) => [...(matches(c, selector) ? [c] : []), ...c.querySelectorAll(selector)]);
  }
  querySelector(selector: string): Node | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  get textContent(): string {
    return this.childNodes.map((c) => (typeof c === "string" ? c : c.textContent)).join("");
  }
  set textContent(t: string) {
    this.replaceChildren(t);
  }
  focus() {
    if (this.isConnected && !this.disabled) this.ownerDocument.activeElement = this;
  }
  click() {
    if (!this.disabled) this.dispatchEvent(new Ev("click"));
  }
  getBoundingClientRect() {
    const { x, y, width, height } = this.rect;
    return { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height } as DOMRect;
  }
}

export class Doc extends Target {
  body: Node;
  activeElement: Node;
  defaultView: any = null;
  documentElement: Node;
  constructor() {
    super();
    this.body = new Node("body", this);
    this.body.parent = this;
    this.activeElement = this.body;
    this.documentElement = new Node("html", this);
  }
  createElement(tag: string) {
    return new Node(tag, this);
  }
}

/** Presses a key where the focus is, as a keyboard does. */
export function press(doc: Doc, key: string, init: Record<string, unknown> = {}) {
  const e = new Ev("keydown", { key, ...init });
  doc.activeElement.dispatchEvent(e);
  return e;
}

export class Observer {
  observe() {}
  disconnect() {}
}
