// The Room client's fishing writes: what others see of an angler, the catch, and the Room's record of what was ever
// found. What can bite and how the game goes are not here (fishing.ts).
import { goalEntry } from "../goals-client";
import { serverTimestamp, type Store } from "../store";
import { deriveTimer } from "../timers";
import { PANTRY_CAP } from "./growth";
import { FISHING_SPOTS } from "./layout";

export type FishingPose = "idle" | "wait" | "bite" | "catch";
/** Stored at `rooms/$room/fishing/$uid`: an angler's spot and what they're at. Only counts while they're fishing. */
export interface RawFishing {
  spot: number;
  pose: FishingPose;
  at: number;
  /** The catch being held up. */
  kind?: string;
  size?: number;
}
/** Stored at `rooms/$room/found/$kind`: who found it first and when, which never change, and the biggest, which only grows. */
export interface Found {
  by: string;
  at: number;
  size?: number;
  sizeBy?: string;
  /** The Pantry item a first find was counted from, which `by` and `at` are copied from. */
  from?: string;
  /** Counted well after it got to the Pantry, so not news. */
  old?: true;
}

/** The first spot from `wanted` not in `taken`. */
export function spotFrom(wanted: number, taken: number[], n = FISHING_SPOTS.length) {
  for (let i = 0; i < n; i++) if (!taken.includes((wanted + i) % n)) return (wanted + i) % n;
  return wanted % n;
}

export function fishingClient(store: Store, uid: () => string) {
  const room = (roomId: string) => `rooms/${roomId}`;
  const mine = (roomId: string) => `${room(roomId)}/fishing/${uid()}`;
  /** My spot: the one I have, else the first no other angler has. */
  const spot = async (roomId: string): Promise<number> => {
    const [all, timers] = await Promise.all([store.get(`${room(roomId)}/fishing`), store.get(`${room(roomId)}/timers`)]);
    const taken = Object.entries((all ?? {}) as Record<string, RawFishing>)
      .filter(([id]) => {
        const t = deriveTimer(timers?.[id], store.now());
        return id !== uid() && t.phase === "break" && timers[id].activity === "fish";
      })
      .map(([, f]) => f.spot);
    return spotFrom(all?.[uid()]?.spot ?? 0, taken);
  };
  const entry = async (roomId: string, pose: FishingPose, catch_?: { kind: string; size: number }) => {
    const value = { spot: await spot(roomId), pose, at: serverTimestamp(), ...catch_ };
    // Gone with the connection, if it drops. Sent ahead of the write, not waited for: the tap shows at once.
    store.onDisconnect(mine(roomId)).remove().catch((e) => console.warn("Not cleared if I drop:", e));
    return value;
  };

  /**
   * Records `kind` (of `size` cm, for a fish) as found: the first find, or a new biggest. Races are settled by the rules:
   * the loser reads again. `first` and `biggest` say what this did.
   */
  async function foundUpdate(roomId: string, kind: string, size?: number): Promise<{ first: boolean; biggest: boolean }> {
    const path = `${room(roomId)}/found/${kind}`;
    for (let tries = 0; ; tries++) {
      const old: Found | null = await store.get(path);
      const sized = size === undefined ? {} : { size, sizeBy: uid() };
      try {
        if (!old) await store.update({ [path]: { by: uid(), at: serverTimestamp(), ...sized } }, { [path]: null });
        else if (size !== undefined && size > (old.size ?? 0))
          await store.update({ [`${path}/size`]: size, [`${path}/sizeBy`]: uid() }, { [`${path}/size`]: old.size ?? null });
        else return { first: false, biggest: false };
        return { first: !old, biggest: !!old && size !== undefined };
      } catch (e) {
        if (tries === 5 || !/permission/i.test(String(e))) throw e;
      }
    }
  }

  return {
    foundUpdate,
    /** What a fisher on this Break writes beside their Activity: a spot to stand at, the line not yet out. */
    async fishingEntry(roomId: string) {
      return { [`fishing/${uid()}`]: await entry(roomId, "idle") };
    },
    /** What others see me do at the Pond. */
    async setFishing(roomId: string, pose: FishingPose, catch_?: { kind: string; size: number }) {
      await store.set(mine(roomId), await entry(roomId, pose, catch_));
    },
    async clearFishing(roomId: string) {
      await store.set(mine(roomId), null);
    },
    /** A fish is out of the water, kept or not: hold it up and record it. */
    async landed(roomId: string, kind: string, size: number) {
      const [record] = await Promise.all([foundUpdate(roomId, kind, size), entry(roomId, "catch", { kind, size }).then((v) => store.set(mine(roomId), v))]);
      return record;
    },
    /** Puts a catch in the Pantry under `id`, so pressing twice keeps one. */
    async keepFish(roomId: string, id: string, kind: string, size: number): Promise<"kept" | "full"> {
      const pantry = `${room(roomId)}/pantry`;
      const items = (await store.get(pantry)) ?? {};
      if (items[id]) return "kept";
      if (Object.keys(items).length >= PANTRY_CAP) return "full";
      const goal = await goalEntry(store, roomId, id, kind, size);
      await store.update({ ...goal, [`${pantry}/${id}`]: { kind, by: uid(), at: serverTimestamp(), size } });
      return "kept";
    },
    newItemId: (roomId: string) => store.newKey(`${room(roomId)}/pantry`),
  };
}
