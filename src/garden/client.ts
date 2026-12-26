// The Room client's Garden writes. Each is one update or transaction, guarded so that of two racing the same crop or
// item one lands whole and the other does nothing; the loser gets an answer, not an error.
import { goalEntry } from "../goals-client";
import { dayOf, seasonOf, zoneOr } from "../calendar";
import { findFromPantry } from "../collection-client";
import { cropOf } from "../content/crops";
import { EXISTS, serverTimestamp, type Expect, type Store } from "../store";
import { boosts, growCrop, PANTRY_CAP, type RawCrop } from "./growth";

export function gardenClient(store: Store, uid: () => string) {
  const room = (roomId: string) => `rooms/${roomId}`;
  const plotPath = (roomId: string, i: number) => `${room(roomId)}/plots/${i}`;
  const cropAt = (roomId: string, i: number): Promise<RawCrop | null> => store.get(plotPath(roomId, i));
  /** False if the write was refused: someone else got there first. */
  const raced = async (write: Promise<unknown>) => {
    try {
      await write;
      return true;
    } catch (e) {
      if (!/permission/i.test(String(e))) throw e;
      return false;
    }
  };
  /** What growth and the date are worked out from, read fresh. */
  const sky = async (roomId: string) => {
    const [tz, focusTotal] = await Promise.all([store.get(`${room(roomId)}/meta/tz`), store.get(`${room(roomId)}/focusTotal`)]);
    const zone = zoneOr(tz);
    return { roomId, tz: zone, day: dayOf(store.now(), zone), focusTotal: (focusTotal ?? 0) as number };
  };

  return {
    /** Plants `kind` in empty Plot `i` (0..5). Seeds are free. */
    async plant(roomId: string, i: number, kind: string): Promise<"planted" | "taken"> {
      const crop = cropOf(kind);
      const { day } = await sky(roomId);
      if (!crop || (crop.seasons && !crop.seasons.includes(seasonOf(day)))) throw new Error("not a seed for this season");
      const path = plotPath(roomId, i), total = `${room(roomId)}/focusTotal`;
      // Again if a Focus was logged between reading the total and planting, which the rules refuse.
      for (let tries = 0; tries < 3; tries++) {
        if ((await cropAt(roomId, i)) !== null) break;
        const focus: number | null = await store.get(total);
        const value = { id: store.newKey(`${room(roomId)}/pantry`), kind, by: uid(), at: serverTimestamp(), focus: focus ?? 0 };
        if (await raced(store.update({ [path]: value }, { [path]: null, [total]: focus }))) return "planted";
      }
      return "taken";
    },

    /** Waters crop `id` in Plot `i`, once a day; it helps more on someone else's. */
    async water(roomId: string, i: number, id: string): Promise<"watered" | "done" | "gone"> {
      const [crop, now] = await Promise.all([cropAt(roomId, i), sky(roomId)]);
      if (crop?.id !== id) return "gone";
      if (growCrop(crop, now).watered) return "done";
      const path = plotPath(roomId, i);
      const boost = (crop.boost ?? 0) + (crop.by === uid() ? boosts.own : boosts.other);
      // Writing the id back makes the rules refuse if another crop is there by now.
      const ok = await raced(
        store.update({ [`${path}/id`]: id, [`${path}/boost`]: boost, [`${path}/wateredOn`]: now.day }, { [`${path}/id`]: id, [`${path}/wateredOn`]: crop.wateredOn ?? null }),
      );
      return ok ? "watered" : (await cropAt(roomId, i))?.id === id ? "done" : "gone";
    },

    /** Moves ripe crop `id` into the Pantry, under its own id, so two harvests make one item. */
    async harvest(roomId: string, i: number, id: string): Promise<"harvested" | "gone" | "unripe" | "full"> {
      const [crop, now] = await Promise.all([cropAt(roomId, i), sky(roomId)]);
      if (crop?.id !== id) return "gone";
      if (growCrop(crop, now).left) return "unripe";
      const pantry = `${room(roomId)}/pantry`;
      if (Object.keys((await store.get(pantry)) ?? {}).length >= PANTRY_CAP) return "full";
      const path = plotPath(roomId, i), item = `${pantry}/${id}`;
      const goal = await goalEntry(store, roomId, id, crop.kind);
      const ok = await raced(store.update({ ...goal, [path]: null, [item]: { kind: crop.kind, by: crop.by, at: serverTimestamp() } }, { [`${path}/id`]: id, [item]: null }));
      // After the harvest, never with it: a find that is refused mustn't lose the crop.
      if (ok) await findFromPantry(store, roomId, id);
      return ok ? "harvested" : "gone";
    },

    /** Digs up crop `id`, if it is still the one in Plot `i`. */
    async clearPlot(roomId: string, i: number, id: string): Promise<"cleared" | "gone"> {
      let found = false, committed = false;
      await raced(
        store
          .transaction(plotPath(roomId, i), (old: RawCrop | null) => {
            found = old?.id === id;
            // Null stays null: Firebase may try once before it has the value.
            return old === null || found ? null : undefined;
          })
          .then((r) => (committed = r.committed)),
      );
      return found && committed ? "cleared" : "gone";
    },

    /**
     * Uses up Pantry items, together with `changes` (and `expect`) of the caller's own: all of it lands, or, if any
     * item has been used already, none of it, and this is false.
     */
    consume(roomId: string, ids: string[], changes: Record<string, unknown> = {}, expect: Expect = {}): Promise<boolean> {
      const paths = ids.map((id) => `${room(roomId)}/pantry/${id}`);
      return raced(store.update({ ...changes, ...Object.fromEntries(paths.map((p) => [p, null])) }, { ...expect, ...Object.fromEntries(paths.map((p) => [p, EXISTS])) }));
    },
  };
}
