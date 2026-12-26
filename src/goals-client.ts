// The Room client's Season goal writes: noting the Pantry items that count (seasonal-goals.ts).
import { dayOf, weekKey, zoneOr } from "./calendar";
import { toCount, type GoalLog } from "./seasonal-goals";
import type { PantryItem } from "./garden/growth";
import type { Store } from "./store";
import type { Each } from "./upkeep";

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
  return {
    /** Writes only for an item not yet noted. `each` runs each write (upkeep.ts decides when and how often). */
    async countGoals(roomId: string, view: { pantry: PantryItem[]; goals: GoalLog; tz: string }, each: Each = async (_, write) => void (await write())) {
      const writes = toCount(view.pantry, view.goals, view.tz, store.now()).map(({ week, id, kind }) => each(`goal:${id}`, async () => {
        const path = `rooms/${roomId}/goals/${week}/${id}`;
        try {
          await store.update({ [path]: kind }, { [path]: null });
        } catch (e) {
          // Refused: someone else noted it, or it has left the Pantry.
          if (!/permission/i.test(String(e))) console.warn("Goal not counted:", e);
        }
      }));
      await Promise.all(writes);
    },
  };
}
