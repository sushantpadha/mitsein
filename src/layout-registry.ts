// The things the dev Layout Editor (`?edit`) can move or tune. Each is registered once, next to its value,
// inside `if (import.meta.env.DEV)`, so production builds carry none of this. Plain data: the editor builds
// its panel, overlay and copy block from it.

export type Pt = { x: number; y: number };
export type Box = { x0: number; y0: number; x1: number; y1: number };
export type SceneId = "room" | "garden" | "farm";

/** What the editor reads off the live scene for values drawn relative to something in it. */
export interface Ctx {
  /** The lowest Desk's bottom edge. */
  desksBottom: number;
  /** The Football's feet. */
  ball: Pt;
  /** A left-hand Desk box's top-left. */
  desk: Pt;
}

interface Common<V> {
  /** Unique: also the key in the saved state. */
  name: string;
  /** Default "room". */
  scene?: SceneId;
  /** The source file the copy block's lines belong in. */
  file: string;
  /** Lines sharing a group get it as a heading, as "propPlaces:". */
  group?: string;
  /** The live value. */
  get(): V;
  /** Changes the live value in place, so existing imports see it. */
  set(v: V): void;
  /** The replacement code for `v`. */
  code(v: V): string;
  /** What counts as a change, for a value the code derives from another: `read` gives the other one. */
  rel?(v: V, read: <T>(name: string) => T): unknown;
}

export type Tunable<V = any> = Common<V> &
  (
    | { type: "desk" }
    | {
        type: "point";
        /** (x, y) is the thing's feet (bottom-centre) or its top-left. */
        anchor: "feet" | "topleft";
        /** The overlay's checkbox that shows its handle. */
        layer: "furniture" | "spots";
        /** `data-name` of the scene element(s) that move with it. */
        el?: string;
        /** Anything else that moves with it. */
        also?: string;
        /** The handle's size; without it the handle is `el`'s own box. */
        size?: [number, number];
        /** For a value that is an offset: what it is added to. */
        origin?(ctx: Ctx): Pt;
      }
    | { type: "box"; box(ctx: Ctx): Box; setEdge(edge: keyof Box, v: number, ctx: Ctx): void; color: string }
    | { type: "number"; min: number; max: number; step: number; section?: string }
  );

export type Entry = Tunable & {
  /** The code's own value, from before any edit. */
  initial: any;
};

export const entries = new Map<string, Entry>();
/** Extra panel sections (world controls and the like), by title. */
export const sections = new Map<string, () => HTMLElement>();
export const scenes = new Map<SceneId, string>([["room", "Room"]]);

let listener: ((e?: Entry) => void) | undefined;
/** The editor's hook: replays what is registered, then hears of anything registered later (a lazily loaded scene). */
export function onRegister(fn: (e?: Entry) => void) {
  listener = fn;
  entries.forEach(fn);
}

export function register<V>(t: Tunable<V>) {
  const entry = { ...t, initial: structuredClone(t.get()) } as Entry;
  entries.set(t.name, entry);
  listener?.(entry);
}

export function registerSection(title: string, build: () => HTMLElement) {
  sections.set(title, build);
  listener?.();
}

type PointOptions = Partial<Omit<Extract<Tunable<Pt>, { type: "point" }>, "type" | "name" | "get">> & { anchor: "feet" | "topleft" };
/** A `{ x, y }` const: one line per movable thing. */
export const registerPoint = (name: string, value: Pt, o: PointOptions) =>
  register<Pt>({
    type: "point",
    name,
    file: "src/desk-layout.ts",
    layer: "furniture",
    get: () => value,
    set: (v) => void Object.assign(value, v),
    code: (v) => `export const ${name} = { x: ${v.x}, y: ${v.y} };`,
    ...o,
  });

/** "ROOM_H - 4": `n` written as its distance from a named value. */
export const signed = (base: string, off: number) => (off ? `${base} ${off < 0 ? "-" : "+"} ${Math.abs(off)}` : base);
