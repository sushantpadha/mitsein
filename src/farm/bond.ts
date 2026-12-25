// What an animal remembers: the name the Room gave it (`petNames/$animal`), and for each Member how many days they have
// petted or played with it (`bonds/$uid/$animal`), which only ever grows. Petting at the same time is told from
// `farmPlay`. Pure.
import type { AnimalId } from "../content/animals";
import type { FarmPlay } from "./client";

/** Days of Pet or Play after which an animal follows that Member about the Farm. */
export const BOND_DAYS = 5;
export interface RawBond {
  days: number;
  /** The last day counted, in days since 1970 by the Room's calendar. */
  day: number;
}
export type Bonds = Record<string, Partial<Record<AnimalId, RawBond>>>;

/** `old` with `day` counted, or undefined if it already is. */
export const befriend = (old: RawBond | null | undefined, day: number): RawBond | undefined => (old && day <= old.day ? undefined : { days: (old?.days ?? 0) + 1, day });

export const NAME_MAX = 16;
/** A typed name as it is kept: single spaces, no more than `NAME_MAX`; empty puts the old name back. */
export const cleanName = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, NAME_MAX).trim();

/** Two pets this close together are one, shared. */
export const TOGETHER_MS = 6000;
/** Who else was petting `animal` when `uid` last petted it. */
export function pettingWith(plays: Record<string, FarmPlay>, uid: string, animal: AnimalId): string[] {
  const mine = plays[uid];
  if (mine?.animal !== animal || mine.kind !== "pet") return [];
  return Object.keys(plays).filter((u) => u !== uid && plays[u].animal === animal && plays[u].kind === "pet" && Math.abs(plays[u].at - mine.at) <= TOGETHER_MS);
}
