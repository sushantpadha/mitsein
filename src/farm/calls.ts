// What the Farm sounds like, decided apart from drawing it. Pure, but for the timer.
import type { Species } from "../content/animals";
import type { SoundId } from "../sound-policy";

/** A young animal calls this much higher. */
export const YOUNG_PITCH = 1.35;
export const pitchOf = (young: boolean) => (young ? YOUNG_PITCH : 1);
/** The same sound by the same Member is not heard again this soon at the Farm. */
export const REPEAT_MS = 500;
/** One background call for the whole Farm every so often. */
export const CALL_MIN_MS = 20_000;
export const CALL_MAX_MS = 60_000;

/** Records that `sound` by `by` is heard at `now`, unless their last was under REPEAT_MS ago: then false. */
export function hearable(heard: Record<string, number>, by: string, sound: SoundId, now: number) {
  const key = `${by} ${sound}`;
  if (now - (heard[key] ?? -Infinity) < REPEAT_MS) return false;
  heard[key] = now;
  return true;
}
/** Whether an animal was fed between two views. A refused feeding taken back puts the day before back: not a feeding. */
export const newlyFed = (was: { fedOn?: string }, now: { fedOn?: string }) => (now.fedOn ?? "") > (was.fedOn ?? "");
/** What petting or playing with an animal sounds like. */
export const playSound = (kind: "pet" | "play", a: { species: Species; young: boolean }): [SoundId, number] => (kind === "play" ? ["ball", 1] : [a.species, pitchOf(a.young)]);

export type Doing = "feed" | "collect";
const gives: Record<Species, SoundId> = { hen: "egg", cow: "milk", sheep: "wool" };
const soundOf = (did: Doing, species: Species): SoundId => (did === "feed" ? `${species}Eat` : gives[species]);

/** What my own feeding or collecting sounds like once the server has answered: only when it went through. */
export const mineSound = (did: Doing, result: string, species: Species) => (result === (did === "feed" ? "fed" : "collected") ? soundOf(did, species) : undefined);
/** What I hear of another Member's, from the view. Mine comes from the bubble, as the server may still refuse it. */
export const othersSound = (did: Doing, by: string | undefined, me: string | undefined, species: Species) => (by && by !== me ? soundOf(did, species) : undefined);

/** Milliseconds to the next background call, from 20 to 60 s, new each time. */
export const callGap = (random = Math.random) => CALL_MIN_MS + random() * (CALL_MAX_MS - CALL_MIN_MS);

/** Which animal calls: any of them. */
export function caller<T>(animals: readonly T[], random = Math.random): T | undefined {
  return animals[Math.min(animals.length - 1, Math.floor(random() * animals.length))];
}

/** Background calls while on: one pending at a time, each a fresh gap after the last. */
export function farmCalls(o: { animals(): readonly { species: Species; young: boolean }[]; call(species: Species, pitch: number): void; random?: () => number }) {
  const random = o.random ?? Math.random;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const next = () => {
    timer = setTimeout(() => {
      const a = caller(o.animals(), random);
      if (a) o.call(a.species, pitchOf(a.young));
      next();
    }, callGap(random));
  };
  return {
    start() {
      if (timer === undefined) next();
    },
    stop() {
      clearTimeout(timer);
      timer = undefined;
    },
  };
}
