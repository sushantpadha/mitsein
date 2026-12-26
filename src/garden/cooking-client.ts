// The Room client's cooking write: the ingredients leave the Pantry and the Dish enters it in one update, with the
// Dish's first find. Of two racing for one item, one lands whole and the other does nothing.
import { goalEntry } from "../goals-client";
import type { DishKind } from "../content/recipes";
import { EXISTS, serverTimestamp, type Expect, type Store } from "../store";
import { deriveTimer } from "../timers";
import { cookable, cooked, POT_MAX, POT_MIN } from "./cooking";
import { spotFrom } from "./fishing-client";
import { CAMPFIRE_SPOTS } from "./layout";

/** Stored at `rooms/$room/cooking/$uid`: where a cook stands, so nobody moves when another stops. Only counts while they cook. */
export interface RawCooking {
  spot: number;
  at: number;
}

export function cookingClient(store: Store, uid: () => string) {
  return {
    /** What a cook on this Break writes beside their Activity: the spot they had, else the first no other cook has. */
    async cookingEntry(roomId: string) {
      const room = `rooms/${roomId}`, mine = `${room}/cooking/${uid()}`;
      const [all, timers] = await Promise.all([store.get(`${room}/cooking`), store.get(`${room}/timers`)]);
      const taken = Object.entries((all ?? {}) as Record<string, RawCooking>)
        .filter(([id]) => id !== uid() && deriveTimer(timers?.[id], store.now()).phase === "break" && timers[id].activity === "cook")
        .map(([, c]) => c.spot);
      // Gone with the connection, if it drops. Sent ahead of the write, not waited for: the tap shows at once.
      store.onDisconnect(mine).remove().catch((e) => console.warn("Not cleared if I drop:", e));
      return { [`cooking/${uid()}`]: { spot: spotFrom(all?.[uid()]?.spot ?? 0, taken, CAMPFIRE_SPOTS.length), at: serverTimestamp() } };
    },
    /** Cooks Pantry items `ids` (two or three). "gone" if one has been used already, and then nothing changes. */
    async cook(roomId: string, ids: string[]): Promise<{ result: "cooked"; kind: DishKind; first: boolean } | { result: "gone" }> {
      if (new Set(ids).size !== ids.length || ids.length < POT_MIN || ids.length > POT_MAX) throw new Error(`cook with ${POT_MIN} or ${POT_MAX} items`);
      const room = `rooms/${roomId}`, pantry = `${room}/pantry`;
      const id = store.newKey(pantry);
      for (let tries = 0; ; tries++) {
        const items: ({ kind: string } | null)[] = await Promise.all(ids.map((x) => store.get(`${pantry}/${x}`)));
        if (items.some((x) => !x)) return { result: "gone" };
        const kinds = items.map((x) => x!.kind);
        if (!kinds.every(cookable)) throw new Error("not an ingredient");
        const kind = cooked(kinds);
        const found = `${room}/found/${kind}`, first = (await store.get(found)) === null;
        const changes: Record<string, unknown> = {
          ...(await goalEntry(store, roomId, id, kind)),
          // The ids of what went in, which the rules check left the Pantry in this write.
          [`${pantry}/${id}`]: { kind, by: uid(), at: serverTimestamp(), ...Object.fromEntries(ids.map((x, i) => [`used${i + 1}`, x])) },
          ...(first ? { [found]: { by: uid(), at: serverTimestamp() } } : {}),
        };
        const expect: Expect = first ? { [found]: null } : {};
        for (const x of ids) (changes[`${pantry}/${x}`] = null), (expect[`${pantry}/${x}`] = EXISTS);
        try {
          await store.update(changes, expect);
          return { result: "cooked", kind, first };
        } catch (e) {
          // An item used, or the find recorded, meanwhile: look again.
          if (tries === 3 || !/permission/i.test(String(e))) throw e;
        }
      }
    },
  };
}
