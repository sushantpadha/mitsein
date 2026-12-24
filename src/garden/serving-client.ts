// The Room client's Serve and bite. Serving is one update: the Dish leaves the Pantry, appears on the Desk and, to
// someone else, is told as a Physical Action. Of two racing for one Dish or one Desk, one lands whole and the other
// does nothing.
import { isDish } from "../content/recipes";
import { EXISTS, serverTimestamp, type Store } from "../store";

/** Bites in a Dish as served. */
export const DISH_BITES = 3;

/** Stored at `rooms/$room/dishes/$uid`: the Dish on their Desk. Gone once eaten. `id` is the Pantry item it was. */
export interface RawDish {
  id: string;
  kind: string;
  from: string;
  at: number;
  bites: number;
}

export function servingClient(store: Store, uid: () => string) {
  return {
    /** Serves Pantry Dish `id` to `to`, who may be me. "gone" if the Dish has been used, "taken" if their Desk has one; either way nothing changes. */
    async serve(roomId: string, to: string, id: string): Promise<"served" | "gone" | "taken"> {
      const room = `rooms/${roomId}`, item = `${room}/pantry/${id}`, desk = `${room}/dishes/${to}`;
      const [dish, there] = await Promise.all([store.get(item), store.get(desk)]);
      if (!dish) return "gone";
      if (!isDish(dish.kind)) throw new Error("not a Dish");
      if (there) return "taken";
      const me = uid();
      try {
        await store.update(
          {
            [item]: null,
            [desk]: { id, kind: dish.kind, from: me, at: serverTimestamp(), bites: DISH_BITES },
            // No Inbox line to myself.
            ...(to === me ? {} : { [`${room}/events/${store.newKey(`${room}/events`)}`]: { type: "physical", from: me, to, kind: "serve", dish: dish.kind, at: serverTimestamp() } }),
          },
          { [item]: EXISTS, [desk]: null, [`${room}/members/${to}/desk`]: EXISTS },
        );
        return "served";
      } catch (e) {
        if (!/permission/i.test(String(e))) throw e;
        if ((await store.get(item)) === null) return "gone";
        if ((await store.get(desk)) !== null) return "taken";
        throw e;
      }
    },
    /** Takes one bite of the Dish on my Desk; the last one clears it. */
    async bite(roomId: string): Promise<void> {
      await store.transaction(`rooms/${roomId}/dishes/${uid()}`, (old: RawDish | null) =>
        // Null stays null: Firebase may try once before it has the value.
        old && old.bites > 1 ? { ...old, bites: old.bites - 1 } : null,
      );
    },
  };
}
