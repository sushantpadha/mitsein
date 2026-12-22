// What both stores must do. `store-contract.test.ts` runs it in memory, `store-contract.emu.test.ts` on the emulators.
import { beforeEach, describe, expect, it } from "vitest";
import { EXISTS, increment, serverTimestamp, type Store } from "../src/store";

export interface Connection {
  store: Store;
  offline(): void;
  online(): void;
}

/** Resolves with the first value at `path` that satisfies `pred`, as `store` watches it. */
const see = (store: Store, path: string, pred: (v: any) => boolean) =>
  new Promise<any>((resolve, reject) => {
    let last: unknown;
    const t = setTimeout(() => (stop(), reject(new Error(`timed out; last value: ${JSON.stringify(last)}`))), 5000);
    const stop = store.watch(
      path,
      (v) => {
        if (!pred((last = v))) return;
        clearTimeout(t);
        queueMicrotask(() => stop());
        resolve(v);
      },
      reject,
    );
  });

export function storeContract(
  /** A new person's connection to the shared data. */
  connect: () => Connection,
  /** True for a store that has no rules and so checks `Expect` itself. */
  checksExpect: boolean,
) {
  let a: Connection, b: Connection, root: string;
  const at = (path: string) => `${root}/${path}`;
  beforeEach(() => {
    root = `t${Math.random().toString(36).slice(2)}`;
    [a, b] = [connect(), connect()];
  });

  describe("reading and writing", () => {
    it("reads back what was set, null where there's nothing, as a copy", async () => {
      expect(await a.store.get(at("x"))).toBeNull();
      const value = { n: 1, s: "two", b: false, deep: { er: 3 } };
      await a.store.set(at("x"), value);
      value.deep.er = 4;
      const read = await b.store.get(at("x"));
      expect(read).toEqual({ n: 1, s: "two", b: false, deep: { er: 3 } });
      read.deep.er = 5;
      expect(await b.store.get(at("x/deep/er"))).toBe(3);
    });

    it("keeps no nulls or empty objects", async () => {
      await a.store.set(at("x"), { a: { b: 1 }, gone: null, empty: {} });
      expect(await a.store.get(at("x"))).toEqual({ a: { b: 1 } });
      await a.store.set(at("x/a/b"), null);
      expect(await a.store.get(at("x"))).toBeNull();
    });

    it("writing under a plain value replaces it; deleting under one leaves it", async () => {
      await a.store.set(at("x"), 5);
      await a.store.set(at("x/child"), null);
      expect(await a.store.get(at("x"))).toBe(5);
      await a.store.set(at("x/child"), 1);
      expect(await a.store.get(at("x"))).toEqual({ child: 1 });
    });

    it("gives mostly-dense numeric keys back as an array", async () => {
      await a.store.set(at("x"), { 0: "a", 2: "c" });
      const dense = await a.store.get(at("x"));
      expect(Array.isArray(dense)).toBe(true);
      expect(dense).toEqual(["a", undefined, "c"]);
      await a.store.set(at("x"), { 3: "d" });
      expect(await a.store.get(at("x"))).toEqual({ 3: "d" });
      await a.store.set(at("x"), [{ x: 1 }, { x: 2 }]);
      expect(await a.store.get(at("x"))).toEqual([{ x: 1 }, { x: 2 }]);
    });

    it("refuses undefined and bad keys, writing nothing", async () => {
      await expect(a.store.update({ [at("x/ok")]: 1, [at("x/bad")]: { u: undefined } })).rejects.toThrow();
      await expect(a.store.update({ [at("x/ok")]: 1, [at("x/bad")]: { "a.b": 1 } })).rejects.toThrow();
      expect(await a.store.get(at("x"))).toBeNull();
    });

    it("updates several paths at once, deleting with null, and others see it in one step", async () => {
      await a.store.set(at("x"), { keep: 1, drop: 2 });
      const seen: unknown[] = [];
      const stop = b.store.watch(at("x"), (v) => seen.push(v));
      await see(b.store, at("x"), (v) => v !== null);
      await a.store.update({ [at("x/drop")]: null, [at("x/one")]: 1, [at("x/two")]: 2 });
      await see(b.store, at("x"), (v) => v.two === 2);
      expect(seen).toEqual([{ keep: 1, drop: 2 }, { keep: 1, one: 1, two: 2 }]);
      stop();
    });

    it("refuses an update whose paths overlap", async () => {
      await expect(a.store.update({ [at("x")]: { y: 1 }, [at("x/y")]: 2 })).rejects.toThrow();
      expect(await a.store.get(at("x"))).toBeNull();
    });

    it("fills in the server's time and increments as the write lands", async () => {
      const before = a.store.now();
      await a.store.set(at("x"), { at: serverTimestamp(), n: increment(2) });
      await a.store.update({ [at("x/n")]: increment(3) });
      const x = await b.store.get(at("x"));
      expect(x.n).toBe(5);
      expect(Math.abs(x.at - before)).toBeLessThan(2000);
    });

    it("lists the children whose field is at most a value", async () => {
      await a.store.set(at("items"), { a: { at: 1 }, b: { at: 2 }, c: { at: 3 } });
      expect(Object.keys(await a.store.childrenUpTo(at("items"), "at", 2))).toEqual(["a", "b"]);
      expect(await a.store.childrenUpTo(at("none"), "at", 2)).toEqual({});
    });

    it("makes keys that sort in the order they were made", () => {
      const keys = Array.from({ length: 50 }, () => a.store.newKey(at("list")));
      expect(new Set(keys).size).toBe(50);
      expect([...keys].sort()).toEqual(keys);
    });
  });

  describe("expect", () => {
    it("lets a write through when what it names still holds", async () => {
      await a.store.set(at("seq"), 1);
      await a.store.update({ [at("seq")]: 2, [at("desk")]: "a" }, { [at("seq")]: 1, [at("desk")]: null });
      await a.store.update({ [at("mine")]: true }, { [at("desk")]: EXISTS });
      expect(await a.store.get(root)).toEqual({ seq: 2, desk: "a", mine: true });
    });

    it(checksExpect ? "refuses the whole write, as permission_denied, when it doesn't" : "is left to the rules", async () => {
      await a.store.set(at("desk"), "a");
      for (const expected of [{ [at("desk")]: null }, { [at("seq")]: EXISTS }]) {
        const write = b.store.update({ [at("desk")]: "b", [at("other")]: 1 }, expected);
        if (checksExpect) await expect(write).rejects.toThrow(/permission_denied/i);
        else await write;
      }
      expect(await a.store.get(root)).toEqual(checksExpect ? { desk: "a" } : { desk: "b", other: 1 });
    });
  });

  describe("transactions", () => {
    it("commits the new value, or leaves it alone on undefined", async () => {
      expect((await a.store.transaction(at("x"), (old) => (old === null ? "first" : undefined))).committed).toBe(true);
      expect((await b.store.transaction(at("x"), (old) => (old === null ? "second" : undefined))).committed).toBe(false);
      expect(await b.store.get(at("x"))).toBe("first");
    });

    it("loses nothing when two people change one value at once", async () => {
      const bump = (c: Connection) => c.store.transaction(at("n"), (n) => (n ?? 0) + 1);
      const results = await Promise.all(Array.from({ length: 20 }, (_, i) => bump(i % 2 ? a : b)));
      expect(results.every((r) => r.committed)).toBe(true);
      await see(a.store, at("n"), (n) => n === 20);
    });
  });

  describe("watching", () => {
    it("gives the value now, then each change to it or below it, until unsubscribed", async () => {
      const seen: unknown[] = [];
      const stop = a.store.watch(at("x"), (v) => seen.push(v));
      await see(a.store, at("x"), (v) => v === null);
      await b.store.set(at("x/child"), 1);
      await see(a.store, at("x/child"), (v) => v === 1);
      await b.store.set(at("sibling"), 1);
      await b.store.set(at("x/child"), 1);
      await b.store.set(at("x/child"), 2);
      await see(a.store, at("x/child"), (v) => v === 2);
      stop();
      await b.store.set(at("x/child"), 3);
      await see(a.store, at("x/child"), (v) => v === 3);
      expect(seen).toEqual([null, { child: 1 }, { child: 2 }]);
    });
  });

  describe("going offline", () => {
    it("tells the connection it dropped and came back", async () => {
      const seen: boolean[] = [];
      let next = () => {};
      const stop = a.store.watchConnected((c) => (seen.push(c), next()));
      const until = async (c: boolean) => {
        while (seen.at(-1) !== c) await new Promise<void>((r) => (next = r));
      };
      await until(true);
      a.offline();
      await until(false);
      a.online();
      await until(true);
      stop();
    });

    it("holds writes back until it is online again", async () => {
      await a.store.set(at("x"), 1);
      a.offline();
      const write = a.store.set(at("x"), 2);
      await b.store.set(at("y"), 1);
      expect(await b.store.get(at("x"))).toBe(1);
      a.online();
      await write;
      await see(b.store, at("x"), (v) => v === 2);
      await see(a.store, at("y"), (v) => v === 1);
    });

    it("makes the on-disconnect writes when the connection drops, but not the cancelled ones", async () => {
      await a.store.update({ [at("conn")]: true, [at("stays")]: true });
      await a.store.onDisconnect(at("conn")).remove();
      await a.store.onDisconnect(at("seen")).set(serverTimestamp());
      await a.store.onDisconnect(at("stays")).remove();
      await a.store.onDisconnect(at("stays")).cancel();
      const before = a.store.now();
      expect(await b.store.get(at("conn"))).toBe(true);
      a.offline();
      await see(b.store, root, (v) => !v.conn && !!v.seen);
      expect(Math.abs((await b.store.get(at("seen"))) - before)).toBeLessThan(2000);
      expect(await b.store.get(at("stays"))).toBe(true);
      a.online();
    });
  });
}
