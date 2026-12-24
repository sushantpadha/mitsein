// The Room client's Decoration writes. The Room owns pieces (`decorations/$kind`), places hold a kind (`decor/$place`,
// `deskDecor/$uid`), so changing or clearing a place never loses a piece.
import { slotOf } from "./content/decorations";
import { decorPlaces } from "./decor";
import { EXISTS, serverTimestamp, type Store } from "./store";

export function decorClient(store: Store, uid: () => string) {
  const room = (roomId: string) => `rooms/${roomId}`;
  const owns = async (roomId: string, kind: string) => (await store.get(`${room(roomId)}/decorations/${kind}`)) !== null;
  return {
    /**
     * Gives the Room `kind` for nothing. Not a product path: it is for the in-memory store (sandbox scenes and
     * tests), and the rules refuse it on Firebase, where a piece is paid for (`trade`).
     */
    async grantDecoration(roomId: string, kind: string): Promise<void> {
      const path = `${room(roomId)}/decorations/${kind}`;
      if (await owns(roomId, kind)) return;
      try {
        await store.update({ [path]: { at: serverTimestamp(), by: uid() } }, { [path]: null });
      } catch (e) {
        if (!/permission/i.test(String(e)) || !(await owns(roomId, kind))) throw e;
      }
    },

    /** Stands `kind` in shared place `place`, taking it from wherever else it stood. */
    async placeDecoration(roomId: string, place: string, kind: string): Promise<"placed" | "not-owned"> {
      if (!(await owns(roomId, kind))) return "not-owned";
      const decor = `${room(roomId)}/decor`;
      const siblings = decorPlaces.filter((p) => p.id !== place && p.slot === slotOf(kind)).map((p) => p.id);
      // Again if a place changed meanwhile, which the rules refuse: the piece may not stand in two places, and clearing
      // its old place may not take down what someone has put there since.
      for (let tries = 1; ; tries++) {
        const held: (string | null)[] = await Promise.all(siblings.map((id) => store.get(`${decor}/${id}`)));
        const changes: Record<string, unknown> = { [`${decor}/${place}`]: kind };
        siblings.forEach((id, i) => held[i] === kind && (changes[`${decor}/${id}`] = null));
        try {
          await store.update(changes, {
            [`${room(roomId)}/decorations/${kind}`]: EXISTS,
            ...Object.fromEntries(siblings.map((id, i) => [`${decor}/${id}`, held[i]])),
          });
          return "placed";
        } catch (e) {
          if (tries >= 3 || !/permission/i.test(String(e))) throw e;
        }
      }
    },

    /** Empties shared place `place`. The Room keeps the piece. */
    async takeDown(roomId: string, place: string) {
      await store.set(`${room(roomId)}/decor/${place}`, null);
    },

    /** Puts `kind` on my Desk, or clears it with null. Any number of Desks may show one piece. */
    async setDeskDecor(roomId: string, kind: string | null) {
      await store.set(`${room(roomId)}/deskDecor/${uid()}`, kind);
    },
  };
}
