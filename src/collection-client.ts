// The Room client's Collection writes: the first find of a Pantry item's kind (at a harvest, and for whatever was in the
// Pantry before), and which finds I have been shown. A fish's catch records itself (garden/fishing-client.ts).
import type { PantryItem } from "./garden/growth";
import { CELEBRATE_FOR } from "./finds";
import type { Found } from "./garden/fishing-client";
import { EXISTS, type Store } from "./store";

/**
 * Records Pantry item `id` as its kind's first find, if the kind has none: by whoever grew or caught it, and when it got
 * there, which the rules hold to the item. Never fails the caller: a refused write means someone else recorded it, and
 * one that didn't save is made good the next time anyone opens the Room.
 */
export async function findFromPantry(store: Store, roomId: string, id: string) {
  try {
    const item: Omit<PantryItem, "id"> | null = await store.get(`rooms/${roomId}/pantry/${id}`);
    if (!item || item.gift) return;
    const path = `rooms/${roomId}/found/${item.kind}`;
    if ((await store.get(path)) !== null) return;
    const value: Found = { by: item.by, at: item.at, from: id };
    if (item.size !== undefined) Object.assign(value, { size: item.size, sizeBy: item.by });
    // Counted long after it got there: not news.
    if (store.now() - item.at > CELEBRATE_FOR) value.old = true;
    await store.update({ [path]: value }, { [path]: null });
  } catch (e) {
    if (!/permission/i.test(String(e))) console.warn("Find not recorded:", e);
  }
}

/**
 * Firebase shows a write here before the server has taken it, and takes it back if refused. So a find isn't news until
 * its write is in: every write that records one (cooking, a catch, a counted Pantry item) goes through this.
 */
export function trackingFinds(store: Store) {
  const pending: string[] = [];
  const update: Store["update"] = (changes, expect) => {
    const finds = Object.keys(changes).flatMap((p) => p.match(/^rooms\/[^/]+\/found\/[^/]+/)?.[0] ?? []);
    pending.push(...finds);
    return store.update(changes, expect).finally(() => finds.forEach((f) => pending.splice(pending.indexOf(f), 1)));
  };
  return { store: { ...store, update } as Store, findPending: (roomId: string, kind: string) => pending.includes(`rooms/${roomId}/found/${kind}`) };
}

export function collectionClient(store: Store, uid: () => string) {
  /** Kinds already tried, by Room: one attempt each while this client is open, so a refusal is never retried. */
  const tried = new Set<string>();
  return {
    /** Counts Pantry kinds missing from the Collection, the earliest item of each. Call it with every view; `pantry` is newest first. */
    async backfillFinds(roomId: string, pantry: PantryItem[], found: Record<string, Found>) {
      const writes: Promise<void>[] = [];
      for (let i = pantry.length - 1; i >= 0; i--) {
        const { id, kind, gift } = pantry[i], key = `${roomId}/${kind}`;
        if (gift || found[kind] || tried.has(key)) continue;
        tried.add(key);
        writes.push(findFromPantry(store, roomId, id));
      }
      await Promise.all(writes);
    },
    /** I have been shown the first finds of `kinds`. */
    async seenFinds(roomId: string, kinds: string[]) {
      if (!kinds.length) return;
      const me = `rooms/${roomId}/members/${uid()}`;
      // Not once I've left.
      await store.update(Object.fromEntries(kinds.map((k) => [`${me}/foundSeen/${k}`, true])), { [`${me}/desk`]: EXISTS });
    },
  };
}
