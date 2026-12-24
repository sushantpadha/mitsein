// What lives in the Pond, as a plain table; the game is in garden/fishing.ts and the art in fish-art.ts. A new fish is a
// row here and one there. An unset condition means any.
import type { LightPhase } from "../lighting";
import type { Season, Weather } from "./weather";

export interface Fish {
  name: string;
  /** How likely it is against the others that can bite; lower is rarer. */
  weight: number;
  seasons?: readonly Season[];
  weathers?: readonly Weather[];
  /** The angler's own Lighting phases. */
  times?: readonly LightPhase[];
  /** Smallest and biggest, in cm. */
  size: readonly [number, number];
  /** 0 is placid, 1 darts about. */
  difficulty: number;
  /** Where to look, for the Collection. */
  hint: string;
}
export const fish = {
  minnow: { name: "Minnow", weight: 10, size: [4, 10], difficulty: 0.15, hint: "Always about, whatever the day." },
  perch: { name: "Perch", weight: 8, size: [12, 40], difficulty: 0.35, hint: "Not fussy about the weather." },
  bluegill: { name: "Bluegill", weight: 7, seasons: ["spring", "summer"], times: ["dawn", "day", "dusk"], size: [10, 30], difficulty: 0.25, hint: "Suns itself in the warm seasons." },
  carp: { name: "Carp", weight: 6, seasons: ["spring", "summer", "autumn"], size: [25, 80], difficulty: 0.45, hint: "Slow and heavy, until the water freezes." },
  "rainbow-trout": { name: "Rainbow trout", weight: 5, seasons: ["spring", "autumn"], weathers: ["rain", "cloudy", "wind"], size: [20, 60], difficulty: 0.6, hint: "Likes a grey spring or autumn day." },
  bass: { name: "Bass", weight: 5, seasons: ["summer", "autumn"], times: ["dawn", "dusk", "day"], size: [20, 60], difficulty: 0.55, hint: "Hunts in summer and autumn, by daylight." },
  pike: { name: "Pike", weight: 3, seasons: ["autumn", "winter", "spring"], times: ["dawn", "day", "dusk"], size: [40, 110], difficulty: 0.8, hint: "Lurks in the cool seasons, never at night." },
  catfish: { name: "Catfish", weight: 4, times: ["dusk", "night"], size: [30, 120], difficulty: 0.65, hint: "Stirs after sunset." },
  eel: { name: "Eel", weight: 3, weathers: ["rain", "cloudy"], times: ["dusk", "night", "dawn"], size: [35, 90], difficulty: 0.75, hint: "Comes out on dim, damp nights." },
  salmon: { name: "Salmon", weight: 3, seasons: ["autumn"], size: [45, 100], difficulty: 0.85, hint: "Passes through in autumn." },
  goldfish: { name: "Goldfish", weight: 2, weathers: ["clear"], times: ["day", "dawn"], size: [5, 25], difficulty: 0.3, hint: "Glints on a clear day." },
  koi: { name: "Koi", weight: 1, seasons: ["spring", "summer"], weathers: ["clear", "rain"], size: [30, 80], difficulty: 0.7, hint: "A rare visitor to a spring or summer Pond." },
  smelt: { name: "Smelt", weight: 7, seasons: ["winter"], size: [10, 25], difficulty: 0.2, hint: "Shoals under the winter ice." },
  char: { name: "Arctic char", weight: 4, seasons: ["winter"], weathers: ["snow", "cloudy", "clear"], size: [25, 70], difficulty: 0.6, hint: "Likes it properly cold." },
  sturgeon: { name: "Sturgeon", weight: 1, weathers: ["wind", "snow", "rain"], times: ["night", "dawn"], size: [60, 160], difficulty: 1, hint: "Old, huge and shy: rough nights." },
  "old-boot": { name: "Old boot", weight: 1, size: [22, 34], difficulty: 0.1, hint: "Somebody is missing this." },
} satisfies Record<string, Fish>;
export type FishKind = keyof typeof fish;

/** Undefined for a kind this build doesn't know. */
export const fishOf = (kind: string): Fish | undefined => (Object.hasOwn(fish, kind) ? (fish as Record<string, Fish>)[kind] : undefined);
/** Whether `kind` does for "any fish", in the pot and with the Merchant: the old boot doesn't. */
export const countsAsFish = (kind: string) => !!fishOf(kind) && kind !== "old-boot";

export interface Water {
  season: Season;
  weather: Weather;
  phase: LightPhase;
}
/** The fish that can bite in this water. */
export const biting = ({ season, weather, phase }: Water): FishKind[] =>
  (Object.keys(fish) as FishKind[]).filter((k) => {
    const f: Fish = fish[k];
    return (f.seasons?.includes(season) ?? true) && (f.weathers?.includes(weather) ?? true) && (f.times?.includes(phase) ?? true);
  });
