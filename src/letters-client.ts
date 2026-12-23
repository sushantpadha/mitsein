// The Room client's Letters. They live outside the Room, at `letters/$room/$reader`, as every Member can read all of a
// Room. A body is only ever fetched once it has opened: a listener the database refused would stay cancelled.
import { isZone, zoneOr } from "./calendar";
import { LETTER_MAX, opensAt, type Enclosed, type Envelope, type LetterBody } from "./letters";
import { EXISTS, serverTimestamp, type Store } from "./store";

/** Added to the server's time when working out an opening, so the write can't arrive under the four hours. */
const LEAD = 60_000;

const mine = (roomId: string, uid: string) => `letters/${roomId}/${uid}`;

/**
 * A child of the body whose name the reader can't know before it opens. Without it they could delete the named parts
 * one by one and learn, from what is refused, whether something is enclosed.
 */
const seal = () => `seal-${Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => "abcdefghijklmnopqrstuvwxyz234567"[b % 32]).join("")}`;

/** Streams my envelopes and which I've read. Never a body. */
export function watchLetters(store: Store, roomId: string, uid: string, on: (s: { letters?: Record<string, Envelope>; lettersRead?: Record<string, true> }) => void) {
  // Refused once I'm no longer a Member; the Room's own watch says so.
  const stops = [
    store.watch(`${mine(roomId, uid)}/envelopes`, (v) => on({ letters: v ?? undefined }), () => {}),
    store.watch(`${mine(roomId, uid)}/read`, (v) => on({ lettersRead: v ?? undefined }), () => {}),
  ];
  return () => stops.forEach((stop) => stop());
}

export function lettersClient(store: Store, uid: () => string) {
  const denied = (e: unknown) => /permission/i.test(String(e));

  return {
    /**
     * Sends a Letter to `to`, enclosing Pantry item `itemId` if given: the envelope, the body and the item leaving the
     * Pantry land together or not at all. "item-gone" if someone else used it first.
     */
    async sendLetter(roomId: string, to: string, text: string, itemId?: string): Promise<"sent" | "item-gone"> {
      const me = uid(), room = `rooms/${roomId}`;
      if (to === me) throw new Error("can't send a Letter to yourself");
      if (!text.trim() || text.length > LETTER_MAX) throw new Error(`a Letter is 1 to ${LETTER_MAX} characters`);
      const pantry = `${room}/pantry/${itemId}`;
      const [theirs, ours, item] = await Promise.all([store.get(`${room}/members/${to}/tz`), store.get(`${room}/meta/tz`), itemId ? store.get(pantry) : null]);
      if (itemId && !item) return "item-gone";
      // Never the item's id: the reader watches the Pantry, and would know what is coming.
      const id = store.newKey(`${mine(roomId, to)}/envelopes`);
      const envelope = `${mine(roomId, to)}/envelopes/${id}`, body = `${mine(roomId, to)}/bodies/${id}`;
      try {
        await store.update(
          {
            [envelope]: { from: me, sentAt: serverTimestamp(), opensAt: opensAt(store.now() + LEAD, isZone(theirs) ? theirs : zoneOr(ours)) },
            [body]: { text, ...(itemId ? { item: { ...item, id: itemId } } : {}), [seal()]: true },
            ...(itemId ? { [pantry]: null } : {}),
          },
          { [envelope]: null, [body]: null, [`${room}/members/${me}/desk`]: EXISTS, [`${room}/members/${to}/desk`]: EXISTS, ...(itemId ? { [pantry]: EXISTS } : {}) },
        );
      } catch (e) {
        if (denied(e) && itemId && (await store.get(pantry)) === null) return "item-gone";
        throw e;
      }
      return "sent";
    },

    /** Opens one of my Letters and marks it read. "early" if the server says it hasn't opened yet. */
    async readLetter(roomId: string, id: string): Promise<LetterBody | "early" | "gone"> {
      const path = mine(roomId, uid());
      const envelope: Envelope | null = await store.get(`${path}/envelopes/${id}`);
      if (!envelope) return "gone";
      if (envelope.opensAt > store.now()) return "early";
      let body: (LetterBody & { item?: Enclosed }) | null;
      try {
        body = await store.get(`${path}/bodies/${id}`);
      } catch (e) {
        // This device's idea of the server's clock ran ahead.
        if (denied(e)) return "early";
        throw e;
      }
      if (!body) return "gone";
      await store.set(`${path}/read/${id}`, true).catch((e) => console.warn("Not marked read:", e));
      return { text: body.text, ...(body.item ? { item: body.item } : {}) };
    },

    /** Deletes one of my Letters, and anything enclosed with it. */
    async deleteLetter(roomId: string, id: string): Promise<void> {
      const path = mine(roomId, uid());
      try {
        await store.update({ [`${path}/envelopes/${id}`]: null, [`${path}/bodies/${id}`]: null, [`${path}/read/${id}`]: null });
      } catch (e) {
        // Already deleted on another device.
        if (!denied(e) || (await store.get(`${path}/envelopes/${id}`)) !== null) throw e;
      }
    },
  };
}
