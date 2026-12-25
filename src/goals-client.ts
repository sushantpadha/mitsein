// The Room client's one Season goal write: noting the Pantry items that count (seasonal-goals.ts).
import { toCount, type GoalLog } from "./seasonal-goals";
import type { PantryItem } from "./garden/growth";
import type { Store } from "./store";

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
