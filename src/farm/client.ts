// The Room client's Farm writes. Each is one update, guarded so that of two racing the same animal or Pantry item one
// lands whole and the other does nothing; the loser gets an answer, not an error.
import { dayOf, zoneOr } from "../calendar";
import { findFromPantry } from "../collection-client";
import { animalOf, species, type AnimalId } from "../content/animals";
import { befriend, cleanName } from "./bond";
import { PANTRY_CAP, type PantryItem } from "../garden/growth";
import { EXISTS, serverTimestamp, type Store } from "../store";
import { mealFor, raise, type RawAnimal } from "./growth";

/** Stored at `rooms/$room/farmPlay/$uid`: the animal someone last petted or played with, for the others there to see. */
export interface FarmPlay {
  animal: AnimalId;
  kind: "pet" | "play";
  at: number;
}

export function farmClient(store: Store, uid: () => string) {
  const room = (roomId: string) => `rooms/${roomId}`;
  const farmPath = (roomId: string, id: AnimalId) => `${room(roomId)}/farm/${id}`;
  /** False if the write was refused: someone else got there first. */
  const raced = (write: Promise<unknown>) =>
    write.then(
      () => true,
      (e) => {
        if (!/permission/i.test(String(e))) throw e;
        return false;
      },
    );
  /** The animal, and all that its growth is worked out from, read fresh. */
  const read = async (roomId: string, id: AnimalId) => {
    const get = (path: string) => store.get(`${room(roomId)}/${path}`);
    const [raw, tz, focusTotal, pantry] = await Promise.all([get(`farm/${id}`), get("meta/tz"), get("focusTotal"), get("pantry")]);
    const day = dayOf(store.now(), zoneOr(tz)), animal = animalOf(id)!;
    return { raw: raw as RawAnimal | null, day, focusTotal: focusTotal as number | null, pantry: (pantry ?? {}) as Record<string, Omit<PantryItem, "id">>, animal, now: raise(animal, raw, { day, focusTotal: focusTotal ?? 0 }) };
  };

  /** By roomId: my plays not yet answered by the server, which only then has given them their `at`. */
  const unanswered = new Map<string, number>();
  const answered = new Set<(roomId: string) => void>();

  return {
    /** Shows everyone at the Farm that I petted or played with `animal`. As often as I like: it gives nothing. */
    /** Also counts today toward that animal remembering me. */
    playWith(roomId: string, animal: AnimalId, kind: FarmPlay["kind"]) {
      unanswered.set(roomId, (unanswered.get(roomId) ?? 0) + 1);
      const done = () => (unanswered.set(roomId, unanswered.get(roomId)! - 1), answered.forEach((f) => f(roomId)));
      const played = store.set(`${room(roomId)}/farmPlay/${uid()}`, { animal, kind, at: serverTimestamp() }).finally(done);
      const bond = `${room(roomId)}/bonds/${uid()}/${animal}`;
      const counted = store
        .get(`${room(roomId)}/meta/tz`)
        .then((tz) => store.transaction(bond, (old) => befriend(old, Date.parse(dayOf(store.now(), zoneOr(tz))) / 86_400_000)))
        // The pet itself is done, whether or not the day counts.
        .catch((e) => console.warn("Farm:", e));
      return Promise.all([played, counted]).then(() => {});
    },

    /** Names `id` for the whole Room; an empty name gives back the one it came with. */
    nameAnimal(roomId: string, id: AnimalId, name: string) {
      return store.set(`${room(roomId)}/petNames/${id}`, cleanName(name) || null);
    },
    /** Whether a play of mine in `roomId` has no server time yet: only my own clock's guess. */
    playUnanswered: (roomId: string) => (unanswered.get(roomId) ?? 0) > 0,
    /** Calls `then` whenever such a play is answered, or refused. Returns the way to stop. */
    onPlayAnswered(then: (roomId: string) => void) {
      answered.add(then);
      return () => void answered.delete(then);
    },

    /** Puts what `id` has to give in the Pantry, its `n`th: two who both saw it make one item. */
    async collect(roomId: string, id: AnimalId, n: number): Promise<"collected" | "gone" | "unready" | "full"> {
      const path = farmPath(roomId, id), item = store.newKey(`${room(roomId)}/pantry`);
      // Again if a Focus was logged or it was fed between reading and writing, which the rules refuse.
      for (let tries = 0; tries < 3; tries++) {
        const { raw, focusTotal, pantry, animal, now } = await read(roomId, id);
        if (now.n !== n) return "gone";
        if (!now.ready) return "unready";
        if (Object.keys(pantry).length >= PANTRY_CAP) return "full";
        const { boost: _, ...kept } = raw ?? { n: 0, focus: 0 };
        const ok = await raced(
          store.update(
            {
              [path]: { ...kept, n: n + 1, focus: focusTotal ?? 0, last: item },
              [`${room(roomId)}/pantry/${item}`]: { kind: species[animal.species].gives, by: uid(), at: serverTimestamp(), from: id },
            },
            { [`${path}/n`]: raw?.n ?? null, [`${path}/fedOn`]: raw?.fedOn ?? null, [`${room(roomId)}/focusTotal`]: focusTotal },
          ),
        );
        if (!ok) continue;
        // After collecting, never with it: a find that is refused mustn't lose the item.
        await findFromPantry(store, roomId, item);
        return "collected";
      }
      return "gone";
    },

    /** Gives `id` a Pantry item, once a day. Only what is good for it. */
    async feed(roomId: string, id: AnimalId, item: string): Promise<"fed" | "done" | "ready" | "gone"> {
      const path = farmPath(roomId, id), food = `${room(roomId)}/pantry/${item}`;
      // Again if someone collected from it meanwhile, which the rules refuse.
      for (let tries = 0; tries < 3; tries++) {
        const { raw, day, pantry, animal, now } = await read(roomId, id);
        if (now.fed) return "done";
        // It would count for nothing.
        if (now.ready) return "ready";
        const meal = pantry[item];
        if (!meal) return "gone";
        const minutes = meal.size === undefined ? mealFor(animal, meal.kind) : 0;
        if (!minutes) throw new Error("not good for it");
        const { n = 0, focus = 0, boost = 0, last } = raw ?? {};
        const fed: RawAnimal = { n, focus, ...(last && { last }), boost: boost + minutes, fedOn: day, fedBy: uid(), fedWith: item };
        if (await raced(store.update({ [path]: fed, [food]: null }, { [`${path}/n`]: raw?.n ?? null, [`${path}/fedOn`]: raw?.fedOn ?? null, [food]: EXISTS }))) return "fed";
      }
      return "gone";
    },
  };
}
