// The Room client's Decoration writes. The Room owns pieces (`decorations/$kind`); free placement writes
// `decorSpots/$kind` (`{ scene, x, y }` or `false` when put away), never touching legacy `decor`. Desk pieces use
// `deskDecor/$uid` independently.
import type { DecorSpot } from "./decor";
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

    /** Stands `kind` at `spot` (bottom centre, scene px, integers). Last write wins. */
    async placeDecorSpot(roomId: string, kind: string, spot: DecorSpot): Promise<"placed" | "not-owned"> {
      if (!(await owns(roomId, kind))) return "not-owned";
      await store.update(
        { [`${room(roomId)}/decorSpots/${kind}`]: { scene: spot.scene, x: Math.round(spot.x), y: Math.round(spot.y) } },
        { [`${room(roomId)}/decorations/${kind}`]: EXISTS },
      );
      return "placed";
    },

    /** Puts `kind` away (`false`, so legacy `decor` does not bring it back). The Room keeps the piece. */
    async putAwayDecor(roomId: string, kind: string): Promise<void> {
      await store.set(`${room(roomId)}/decorSpots/${kind}`, false);
    },

    /** Puts `kind` on my Desk, or clears it with null. Any number of Desks may show one piece. */
    async setDeskDecor(roomId: string, kind: string | null) {
      await store.set(`${room(roomId)}/deskDecor/${uid()}`, kind);
    },
  };
}
