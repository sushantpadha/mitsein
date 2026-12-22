// A Store in memory, for tests and the sandbox: one `memoryServer` holds the data and the clock, and each
// person takes their own connection from it. It checks no security rules, only each write's `Expect`.
// Unlike Firebase, an offline connection doesn't see its own writes until it is back.
import { createClock, type Clock } from "./clock";
import { EXISTS, type Expect, type Store } from "./store";

export const NO_RULES = "The in-memory store does not evaluate security rules. Run this test on the emulators.";

export interface MemoryStore extends Store {
  /** Drops the connection: the server makes its on-disconnect writes, and everything else waits for `goOnline`. */
  goOffline(): void;
  goOnline(): void;
  /** For a test that needs the rules to refuse something: throws, saying to use the emulators. */
  expectDenied(): never;
}

/** A stored branch is a plain object, never empty, and is replaced rather than changed. */
type Branch = Record<string, unknown>;
const isBranch = (v: unknown): v is Branch => typeof v === "object" && v !== null;
const child = (node: unknown, key: string): unknown => (isBranch(node) && Object.hasOwn(node, key) ? node[key] : null);
const keysOf = (path: string) => path.split("/").filter(Boolean);
const under = (path: string, parent: string) => parent === "" || path === parent || path.startsWith(`${parent}/`);

/** A copy as `val()` would give it: keys in order, and mostly-dense numeric keys as an array. */
function copyOut(node: unknown): unknown {
  if (!isBranch(node)) return node;
  const keys = Object.keys(node);
  const isIndex = (k: string) => /^(0|[1-9]\d*)$/.test(k);
  keys.sort((a, b) => (isIndex(a) && isIndex(b) ? Number(a) - Number(b) : isIndex(a) ? -1 : isIndex(b) ? 1 : a < b ? -1 : 1));
  const array = keys.every(isIndex) && Number(keys[keys.length - 1]) < 2 * keys.length;
  const out: any = array ? [] : {};
  for (const k of keys) out[k] = copyOut(node[k]);
  return out;
}

/** `node` with `value` at `keys`; emptied branches go. */
function put(node: unknown, keys: string[], value: unknown): unknown {
  if (!keys.length) return value;
  if (value === null && !isBranch(node)) return node;
  const [key, ...rest] = keys;
  const out: Branch = isBranch(node) ? { ...node } : {};
  const next = put(child(out, key), rest, value);
  if (next === null) delete out[key];
  else out[key] = next;
  return Object.keys(out).length ? out : null;
}

export function memoryServer(clock: Clock = createClock()) {
  let root: unknown = null;
  let keyCount = 0;
  const watchers = new Set<{ path: string; online: () => boolean; cb: (v: any) => void; last?: string }>();
  const read = (path: string) => keysOf(path).reduce(child, root);

  /** What gets stored for `value`: server values resolved against what's there, nulls and empty objects dropped. */
  function clean(value: unknown, old: unknown, at: number): unknown {
    if (value === undefined || (typeof value === "number" && !Number.isFinite(value))) throw new Error(`can't store ${value}`);
    if (!isBranch(value)) return value;
    const sv = value[".sv"] as "timestamp" | { increment: number } | undefined;
    if (sv === "timestamp") return at;
    if (sv) return (typeof old === "number" ? old : 0) + sv.increment;
    const out: Branch = {};
    for (const [k, v] of Object.entries(value)) {
      if (/[.$#[\]/]/.test(k)) throw new Error(`invalid key ${k}`);
      const kept = clean(v, child(old, k), at);
      if (kept !== null) out[k] = kept;
    }
    return Object.keys(out).length ? out : null;
  }

  function deliver(w: typeof watchers extends Set<infer W> ? W : never) {
    if (!w.online()) return;
    const value = copyOut(read(w.path));
    const json = JSON.stringify(value);
    if (json === w.last) return;
    w.last = json;
    queueMicrotask(() => watchers.has(w) && w.cb(value));
  }

  function commit(changes: Record<string, unknown>, expect: Expect = {}) {
    for (const [path, want] of Object.entries(expect)) {
      const have = read(path);
      if (want === EXISTS ? have === null : JSON.stringify(copyOut(have)) !== JSON.stringify(want)) throw new Error(`PERMISSION_DENIED: unexpected value at ${path}`);
    }
    const paths = Object.keys(changes).map((p) => keysOf(p).join("/"));
    if (paths.some((a, i) => paths.some((b, j) => i !== j && under(a, b)))) throw new Error("update paths overlap");
    // Every value is resolved before any lands, so a bad one writes nothing.
    const at = clock.now();
    const writes = Object.entries(changes).map(([path, value]) => [keysOf(path), clean(value, read(path), at)] as const);
    for (const [keys, value] of writes) root = put(root, keys, value);
    for (const w of watchers) deliver(w);
    // A write takes a moment, as on a real server, so one after another never share a timestamp.
    clock.advance(1);
  }

  /** Push-id shaped: 8 characters of time, to the minute so that a scene's Room id is the same each load, then 12 that only go up. */
  function newKey() {
    const abc = "-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz";
    const chars = (n: number, length: number) => {
      let s = "";
      for (; s.length < length; n = Math.floor(n / 64)) s = abc[n % 64] + s;
      return s;
    };
    return chars(Math.floor(clock.now() / 60_000) * 60_000, 8) + chars(++keyCount, 12);
  }

  function connect(): MemoryStore {
    let online = true;
    let waiting: (() => void)[] = [];
    let onDrop: { path: string; value: unknown; expect?: Expect }[] = [];
    const connected = new Set<(c: boolean) => void>();
    const mine = () => online;
    /** Runs `op` on the server now, or once back online. */
    const send = <T>(op: () => T) =>
      new Promise<T>((resolve, reject) => {
        const run = () => {
          try {
            resolve(op());
          } catch (e) {
            reject(e);
          }
        };
        if (online) run();
        else waiting.push(run);
      });
    const tell = (cb: (c: boolean) => void, value: boolean) => queueMicrotask(() => connected.has(cb) && cb(value));
    const update = (changes: Record<string, unknown>, expect?: Expect) => {
      const sent = structuredClone(changes);
      return send(() => commit(sent, expect));
    };
    return {
      now: clock.now,
      get: (path) => send(() => copyOut(read(path))),
      childrenUpTo: (path, field, max) =>
        send(() => {
          const all = (copyOut(read(path)) ?? {}) as Record<string, any>;
          // As Firebase orders them: a child with no such field comes first.
          return Object.fromEntries(Object.entries(all).filter(([, v]) => (v?.[field] ?? -Infinity) <= max));
        }),
      set: (path, value) => update({ [path]: value }),
      update,
      transaction: (path, next) =>
        send(() => {
          const value = next(copyOut(read(path)));
          if (value !== undefined) commit({ [path]: value });
          return { committed: value !== undefined };
        }),
      watch(path, cb) {
        const w = { path, cb, online: mine };
        watchers.add(w);
        deliver(w);
        return () => void watchers.delete(w);
      },
      newKey,
      onDisconnect(path, expect) {
        const at = keysOf(path).join("/");
        const forget = () => void (onDrop = onDrop.filter((d) => !under(d.path, at)));
        const set = async (value: unknown) => {
          const sent = structuredClone(value);
          clean(sent, null, 0);
          return send(() => {
            forget();
            onDrop.push({ path: at, value: sent, expect });
          });
        };
        return { set, remove: () => set(null), cancel: () => send(forget) };
      },
      watchConnected(cb) {
        connected.add(cb);
        tell(cb, online);
        return () => void connected.delete(cb);
      },
      goOffline() {
        if (!online) return;
        online = false;
        for (const cb of connected) tell(cb, false);
        for (const d of onDrop.splice(0)) {
          try {
            commit({ [d.path]: d.value }, d.expect);
          } catch {
            // Refused, as the rules would.
          }
        }
      },
      goOnline() {
        if (online) return;
        online = true;
        for (const run of waiting.splice(0)) run();
        for (const cb of connected) tell(cb, true);
        for (const w of watchers) deliver(w);
      },
      expectDenied() {
        throw new Error(NO_RULES);
      },
    };
  }

  return { clock, connect };
}
