// Emulator helpers for getting a Decoration the way the rules allow: by paying with Pantry items. A Member may put a
// fish of their own in the Pantry, which is what these pay with.
import { ref, serverTimestamp, set, update } from "firebase/database";
import type { Person } from "./people";

/** A fish of `who`'s, straight into the Pantry; its id. */
export async function fish(who: Person, roomId: string) {
  const id = who.store.newKey(`rooms/${roomId}/pantry`);
  await set(ref(who.db, `rooms/${roomId}/pantry/${id}`), { kind: "minnow", size: 8, by: who.uid, at: serverTimestamp() });
  return id;
}

/** The one write that takes `ids` and adds `kind`, for `update` on the Room. `over` changes the piece stored. */
export const paying = (who: Person, kind: string, ids: string[], over: Record<string, unknown> = {}) => ({
  [`decorations/${kind}`]: { at: serverTimestamp(), by: who.uid, ...Object.fromEntries(ids.map((id, i) => [`paid${i + 1}`, id])), ...over },
  ...Object.fromEntries(ids.map((id) => [`pantry/${id}`, null])),
});

/** `who` buys `kind` for the Room with one new fish. */
export async function buy(who: Person, roomId: string, kind: string) {
  await update(ref(who.db, `rooms/${roomId}`), paying(who, kind, [await fish(who, roomId)]));
}
