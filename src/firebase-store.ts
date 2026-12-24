// The Store on the Realtime Database. `Expect` is left to the security rules.
import { endAt, get, onDisconnect, onValue, orderByChild, push, query, ref, runTransaction, set, update, type Database } from "firebase/database";
import { now } from "./clock";
import type { Store } from "./store";

export function firebaseStore(db: Database): Store {
  const r = (path: string) => (path ? ref(db, path) : ref(db));
  let serverOffset = 0;
  onValue(r(".info/serverTimeOffset"), (s) => (serverOffset = s.val() ?? 0));
  return {
    now: () => now() + serverOffset,
    get: async (path) => (await get(r(path))).val(),
    childrenUpTo: async (path, field, max) => (await get(query(r(path), orderByChild(field), endAt(max)))).val() ?? {},
    // async, so bad values reject instead of throwing.
    set: async (path, value) => set(r(path), value),
    update: async (changes) => update(r(""), changes),
    transaction: async (path, next) => ({ committed: (await runTransaction(r(path), next)).committed }),
    watch: (path, cb, onError) => onValue(r(path), (s) => cb(s.val()), onError),
    newKey: (path) => push(r(path)).key!,
    onDisconnect(path) {
      const d = onDisconnect(r(path));
      return { set: (value) => d.set(value), remove: () => d.remove(), cancel: () => d.cancel() };
    },
    watchConnected: (cb) => onValue(r(".info/connected"), (s) => cb(s.val() === true)),
  };
}
