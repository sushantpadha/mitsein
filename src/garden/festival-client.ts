// The Room client's part in a festival. One write adds it, takes the Pantry item it is made of and, the first time the
// Room ever has that festival, its keepsake; the rules refuse it all if any of those has happened meanwhile.
import { dayOf, weekKey, zoneOr } from "../calendar";
import { snowParts, type SnowPart } from "../content/festivals";
import { cleanWish, festivalIn, isFestivalDay, type Contribution } from "../festivals";
import { EXISTS, serverTimestamp, type Expect, type Store } from "../store";

/** `item` is a Pantry id. */
export type GiftOf = { item: string } | { wish: string } | { part: SnowPart };
/** "already": I have taken part this weekend. "gone": the item was used meanwhile. "taken": the snowman has that part. */
export type Gave = "given" | "keepsake" | "already" | "gone" | "taken" | "closed";

export function festivalClient(store: Store, uid: () => string) {
  const room = (roomId: string) => `rooms/${roomId}`;
  return {
    /** Takes part in this weekend's festival; "keepsake" is "given", and the Room got its keepsake with it. `heldWeek` is `?edit`'s. */
    async takePart(roomId: string, gift: GiftOf, heldWeek?: string): Promise<Gave> {
      const day = dayOf(store.now(), zoneOr(await store.get(`${room(roomId)}/meta/tz`)));
      const week = (import.meta.env.DEV ? heldWeek : undefined) ?? (isFestivalDay(day) ? weekKey(day) : undefined);
      if (!week) return "closed";
      const me = uid(), entry = `${room(roomId)}/festivals/${week}/${me}`;
      const { gift: takes, keepsake } = festivalIn(week);
      if (!(takes in gift)) throw new Error("not what this festival takes");
      const item = "item" in gift ? `${room(roomId)}/pantry/${gift.item}` : undefined;
      const wish = "wish" in gift ? cleanWish(gift.wish) : undefined;
      if (wish === "") throw new Error("an empty wish");
      const piece = `${room(roomId)}/decorations/${keepsake}`;
      // Again if someone else's first contribution brought the keepsake between reading and writing.
      for (let tries = 1; ; tries++) {
        const [stored, owned, x] = await Promise.all([store.get(`${room(roomId)}/festivals/${week}`), store.get(piece), item ? store.get(item) : null]);
        if (stored?.[me]) return "already";
        if (item && !x) return "gone";
        if ("part" in gift) {
          const used = new Set(Object.values((stored ?? {}) as Record<string, Contribution>).map((c) => c.part));
          // With every part on, any may be given again.
          if (used.has(gift.part) && Object.keys(snowParts).some((p) => !used.has(p))) return "taken";
        }
        const value = {
          at: serverTimestamp(),
          ...("item" in gift ? { kind: x.kind, ...(x.size === undefined ? {} : { size: x.size }), item: gift.item } : "wish" in gift ? { wish } : { part: gift.part }),
        };
        const changes: Record<string, unknown> = { [entry]: value };
        const expect: Expect = { [entry]: null };
        if (item) (changes[item] = null), (expect[item] = EXISTS);
        if (!owned) (changes[piece] = { at: serverTimestamp(), by: me, week }), (expect[piece] = null);
        try {
          await store.update(changes, expect);
          return owned ? "given" : "keepsake";
        } catch (e) {
          if (!/permission/i.test(String(e))) throw e;
          if ((await store.get(entry)) !== null) return "already";
          if (item && (await store.get(item)) === null) return "gone";
          if (tries >= 3 || owned || (await store.get(piece)) === null) throw e;
        }
      }
    },
  };
}
