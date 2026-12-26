// The Room client's Season goal writes: noting the Pantry items that count (seasonal-goals.ts).
import { dayOf, weekKey, zoneOr } from "./calendar";
import { toCount, type GoalLog } from "./seasonal-goals";
import type { PantryItem } from "./garden/growth";
import type { Store } from "./store";

/**
 * What to write beside a new Pantry item so it counts at once, as it may be used before any screen notes it. Empty when
 * it counts for nothing.
 */
export async function goalEntry(store: Store, roomId: string, id: string, kind: string, size?: number): Promise<Record<string, string>> {
  const now = store.now();
  const tz = zoneOr(await store.get(`rooms/${roomId}/meta/tz`));
  const week = weekKey(dayOf(now, tz));
  const noted = (await store.get(`rooms/${roomId}/goals/${week}`)) ?? {};
  const [counts] = toCount([{ id, kind, by: "", at: now, size }], { [week]: noted }, tz, now);
  return counts ? { [`rooms/${roomId}/goals/${week}/${id}`]: kind } : {};
}

export function goalsClient(store: Store) {
  /** Items already tried, by Room: one attempt each while this client is open, as `backfillFinds` does. */
  const tried = new Set<string>();
  return {
    /** Call with every view: it writes only for an item not yet noted. */
    async countGoals(roomId: string, view: { pantry: PantryItem[]; goals: GoalLog; tz: string }) {
      const writes = toCount(view.pantry, view.goals, view.tz, store.now()).map(async ({ week, id, kind }) => {
        if (tried.has(`${roomId}/${id}`)) return;
        tried.add(`${roomId}/${id}`);
        const path = `rooms/${roomId}/goals/${week}/${id}`;
        try {
          await store.update({ [path]: kind }, { [path]: null });
        } catch (e) {
          // Refused: someone else noted it, or it has left the Pantry.
          if (!/permission/i.test(String(e))) console.warn("Goal not counted:", e);
        }
      });
      await Promise.all(writes);
    },
  };
}
