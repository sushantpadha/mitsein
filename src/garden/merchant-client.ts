// The Room client's trade with the Merchant. One write takes the items and adds the piece, so it is all or nothing:
// the rules refuse it if the piece is owned already or an item is gone (`paid1..3` name what was given).
import { dayOf, zoneOr } from "../calendar";
import { fits, merchantOn, onOffer } from "../merchant";
import { EXISTS, serverTimestamp, type Store } from "../store";

/** "sold": the Room has the piece already. "gone": an item was used meanwhile. "unfit": not what is asked. */
export type Trade = "traded" | "sold" | "gone" | "unfit" | "away";

export function merchantClient(store: Store, uid: () => string) {
  const room = (roomId: string) => `rooms/${roomId}`;
  return {
    /** Gives the Pantry items `ids` for piece `kind`, if the Merchant is here offering it. `heldDay` is `?edit`'s. */
    async trade(roomId: string, kind: string, ids: string[], heldDay?: string): Promise<Trade> {
      const piece = `${room(roomId)}/decorations/${kind}`, pantry = `${room(roomId)}/pantry`;
      const held = import.meta.env.DEV ? heldDay : undefined;
      const [tz, owned, items] = await Promise.all([store.get(`${room(roomId)}/meta/tz`), store.get(`${room(roomId)}/decorations`), store.get(pantry)]);
      if (owned?.[kind]) return "sold";
      const zone = zoneOr(tz);
      const merchant = merchantOn(roomId, held ?? dayOf(store.now(), zone), zone, owned ?? {}, held ? true : undefined);
      const offer = onOffer(merchant).find((o) => o.kind === kind);
      if (!offer) return "away";
      if (ids.some((id) => !items?.[id])) return "gone";
      if (new Set(ids).size !== ids.length || !fits(offer.wants, ids.map((id) => items[id]))) return "unfit";
      const paid = Object.fromEntries(ids.map((id, i) => [`paid${i + 1}`, id]));
      try {
        await store.update(
          { [piece]: { at: serverTimestamp(), by: uid(), ...paid }, ...Object.fromEntries(ids.map((id) => [`${pantry}/${id}`, null])) },
          { [piece]: null, ...Object.fromEntries(ids.map((id) => [`${pantry}/${id}`, EXISTS])) },
        );
        return "traded";
      } catch (e) {
        if (!/permission/i.test(String(e))) throw e;
        // Someone got there first, with the piece or with one of the items.
        if ((await store.get(piece)) !== null) return "sold";
        const left = await store.get(pantry);
        if (ids.some((id) => !left?.[id])) return "gone";
        throw e;
      }
    },
  };
}
