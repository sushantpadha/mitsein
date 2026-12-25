/** There is no DOM here, so a stand-in covers what a small piece of screen touches. */
export class El {
  [key: string]: any;
  children: (El | string)[] = [];
  private text = "";
  private on: Record<string, (e: unknown) => void> = {};
  constructor(public tag: string) {}
  addEventListener(type: string, fn: (e: unknown) => void) {
    this.on[type] = fn;
  }
  click() {
    this.on.click({ currentTarget: this });
  }
  focus() {}
  setAttribute(name: string, v: string) {
    this[name] = v;
  }
  append(...kids: (El | string)[]) {
    this.children.push(...kids);
  }
  replaceChildren(...kids: (El | string)[]) {
    this.children = kids;
  }
  get textContent(): string {
    return this.text + this.children.map((c) => (typeof c === "string" ? c : c.textContent)).join("");
  }
  set textContent(t: string) {
    this.text = t;
    this.children = [];
  }
  /** Every button under this, in order. */
  buttons(): El[] {
    return this.children.flatMap((c) => (typeof c === "string" ? [] : c.tag === "button" ? [c] : c.buttons()));
  }
}
