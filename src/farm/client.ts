// The Room client's Farm writes.
import type { AnimalId } from "../content/animals";
import { serverTimestamp, type Store } from "../store";

/** Stored at `rooms/$room/farmPlay/$uid`: the animal someone last petted or played with, for the others there to see. */
export interface FarmPlay {
  animal: AnimalId;
  kind: "pet" | "play";
  at: number;
}

export function farmClient(store: Store, uid: () => string) {
  const room = (roomId: string) => `rooms/${roomId}`;
  return {
    /** Shows everyone at the Farm that I petted or played with `animal`. As often as I like: it gives nothing. */
    playWith: (roomId: string, animal: AnimalId, kind: FarmPlay["kind"]) => store.set(`${room(roomId)}/farmPlay/${uid()}`, { animal, kind, at: serverTimestamp() }),
  };
}
