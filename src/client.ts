// The app's one Room client: on Firebase (`startFirebase`), or in memory in the dev sandbox.
// A live binding, set before any screen opens, so don't read it at import time.
import type { RoomClient } from "./room-client";

export let client: RoomClient;
export const useClient = (c: RoomClient) => void (client = c);
