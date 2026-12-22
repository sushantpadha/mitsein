// What the Room client needs from a database. `firebase-store.ts` and `memory-store.ts` implement it, and
// `test/store-contract.ts` holds both to the same behaviour. Paths are "/"-separated from the root; values are JSON.

/** Resolved by the store when the write lands. Both use the Realtime Database's own wire form. */
export const serverTimestamp = () => ({ ".sv": "timestamp" });
export const increment = (n: number) => ({ ".sv": { increment: n } });

/** As an `Expect` value: something must be stored there. */
export const EXISTS = { exists: true } as const;

/**
 * What must still hold for a write to land: path to the value stored there (null for absent), or `EXISTS`.
 * Only for writes the security rules already refuse when this doesn't hold, such as a raced `seq`.
 * The Firebase store ignores it, because the rules enforce it; the in-memory store has no rules, so it checks
 * this and rejects with PERMISSION_DENIED. It is not a way to add checks of its own.
 */
export type Expect = Record<string, unknown>;

export interface Store {
  /** The server's clock, as best this connection knows it. */
  now(): number;
  /** The value at `path`, or null. Numeric keys may come back as an array. */
  get(path: string): Promise<any>;
  /** The children of `path` whose `field` is at most `max`. */
  childrenUpTo(path: string, field: string, max: number): Promise<Record<string, any>>;
  /** Replaces the value at `path`; null deletes. */
  set(path: string, value: unknown): Promise<void>;
  /** Writes several paths at once, all or nothing; null deletes. */
  update(changes: Record<string, unknown>, expect?: Expect): Promise<void>;
  /** Replaces the value with `next(old)` atomically. `next` returning undefined leaves it alone. */
  transaction(path: string, next: (old: any) => unknown): Promise<{ committed: boolean }>;
  /** Calls `onValue` with the value now and after each change. Returns unsubscribe. */
  watch(path: string, onValue: (value: any) => void, onError?: (e: Error) => void): () => void;
  /** A new child key under `path`. Keys sort in the order they were made. */
  newKey(path: string): string;
  /** A write the server makes if this connection drops. */
  onDisconnect(path: string, expect?: Expect): { set(value: unknown): Promise<void>; remove(): Promise<void>; cancel(): Promise<void> };
  /** Calls `onChange` when this connection comes up or drops. Returns unsubscribe. */
  watchConnected(onChange: (connected: boolean) => void): () => void;
}
