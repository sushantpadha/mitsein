// The Merchant: when it visits and what it offers, worked out from the Room, the date and what the Room owned before
// the visit, so every Member sees the same and nothing is stored. Pure, and in the main bundle (the view model).
import { addDays, dayOf, hash, seasonOf, weekday, weekKey, type Season, type Weekday } from "./calendar";
import { cropOf, seedsIn } from "./content/crops";
import { merchantKinds } from "./content/decorations";
import { asks, type Want } from "./content/offers";
import { isDish } from "./content/recipes";

export const VISIT_DAYS: Weekday[] = ["wed", "thu"];
export const OFFERS = 3;

export interface Offer {
  /** The Decoration on offer. */
  kind: string;
  wants: Want[];
  /** Who traded for it during this visit; it stays in its place in the list. */
  owner?: string;
}
export interface MerchantView {
  here: boolean;
  /** The first day ("YYYY-MM-DD") of the next visit after this one, or of the one coming. */
  next: string;
  /** Empty while it is away, or once the Room has every piece it carries. */
  offers: Offer[];
  /** `?edit` holds the day or the visit. */
  held?: true;
}

type Item = { kind: string; size?: number };
/** Whether `item` is what `want` asks for. A fish has a size; a crop or a Dish never does. */
export function gives(want: Want, { kind, size }: Item): boolean {
  if (want === "fish" || size !== undefined) return want === "fish" && size !== undefined;
  if (want === "dish") return isDish(kind);
  const crop = cropOf(kind);
  return !!crop && (want === "crop" || (want === "flower" ? !!crop.flower : want === kind));
}
/** Whether `items` are exactly what `wants` asks. */
export function fits(wants: Want[], items: Item[]): boolean {
  const left = [...wants];
  return items.length === wants.length && items.every((item) => {
    const i = left.findIndex((w) => gives(w, item));
    return i >= 0 && !!left.splice(i, 1);
  });
}

/** Whether every crop `wants` names can be planted in `season`. */
export const inSeason = (wants: Want[], season: Season) => wants.every((w) => !cropOf(w) || (seedsIn(season) as string[]).includes(w));
/** Asks only for what grows all year. */
export const yearRound = (wants: Want[]) => wants.every((w) => w === "crop" || w === "flower" || (!!cropOf(w) && !cropOf(w)!.seasons));

/**
 * Up to three of the `free` pieces and what each costs, for the week starting `week` (a Monday). The first ask needs
 * only year-round crops.
 */
export function offersFor(roomId: string, week: string, free: string[]): Offer[] {
  const seed = (s: string) => hash(`${roomId}:${week}:${s}`);
  const shuffle = <T>(list: T[], key: (x: T) => string) => [...list].sort((a, b) => seed(key(a)) - seed(key(b)));
  const season = seasonOf(week);
  const key = (w: Want[]) => w.join("+");
  const staple = shuffle(asks.filter(yearRound), key)[0];
  const rest = shuffle(asks.filter((w) => w !== staple && inSeason(w, season)), key);
  return shuffle(free, (k) => k).slice(0, OFFERS).map((kind, i) => ({ kind, wants: i ? rest[i - 1] : staple }));
}

/**
 * The Merchant on `day` in a Room that owns `owned`. `here` is only passed to force it (`?edit`). A piece traded for
 * during the visit keeps its offer, marked with its `owner`; the others don't change.
 */
export function merchantOn(roomId: string, day: string, tz: string, owned: Record<string, { at: number; by: string }> = {}, here = VISIT_DAYS.includes(weekday(day))): MerchantView {
  const week = weekKey(day), first = addDays(week, 2);
  const next = here || day >= first ? addDays(first, 7) : first;
  if (!here) return { here, next, offers: [] };
  // The visit starts on its first day; a forced one, earlier in the week, starts on the day looked at.
  const start = day < first ? day : first;
  const free = merchantKinds().filter((k) => !owned[k] || dayOf(owned[k].at, tz) >= start);
  return { here, next, offers: offersFor(roomId, week, free).map((o) => (owned[o.kind] ? { ...o, owner: owned[o.kind].by } : o)) };
}

/** "Wednesday 30 December". */
export const longDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).replace(",", "");
