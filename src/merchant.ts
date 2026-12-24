// The Merchant: when it visits and what it offers, worked out from the Room, the date and what the Room owned before
// the visit, so every Member sees the same and nothing is stored. Pure, and in the main bundle (the view model).
import { addDays, dayOf, hash, seasonOf, weekday, weekKey, zoneOr, type Season, type Weekday } from "./calendar";
import { cropOf, seedsIn } from "./content/crops";
import { decorations, merchantKinds, woolKinds } from "./content/decorations";
import { goodOf } from "./content/goods";
import { asks, type Want } from "./content/offers";
import { countsAsFish } from "./content/fish";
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
  /** Beside those: something made of wool, one piece a visit, until the Room has them all. */
  wool?: Offer;
  /** `?edit` holds the day or the visit. */
  held?: true;
}

type Item = { kind: string; size?: number };
/** Whether `item` is what `want` asks for. A fish has a size; a crop or a Dish never does. */
export function gives(want: Want, { kind, size }: Item): boolean {
  if (want === "fish" || size !== undefined) return want === "fish" && size !== undefined && countsAsFish(kind);
  if (want === "dish") return isDish(kind);
  if (goodOf(kind)) return want === kind;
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

/** All it carries this visit, the woollen piece last. */
export const onOffer = (m: MerchantView): Offer[] => [...m.offers, ...(m.wool ? [m.wool] : [])];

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
  const free = (kinds: string[]) => kinds.filter((k) => !owned[k] || dayOf(owned[k].at, tz) >= start);
  const mark = (o: Offer) => (owned[o.kind] ? { ...o, owner: owned[o.kind].by } : o);
  // One traded for this visit stays the visit's piece; the next comes next week. The smallest first.
  const mine = free(woolKinds()), kind = mine.find((k) => owned[k]) ?? mine[0];
  return { here, next, offers: offersFor(roomId, week, free(merchantKinds())).map(mark), ...(kind && { wool: mark({ kind, wants: Array(decorations[kind].wool).fill("wool") }) }) };
}

/**
 * The ids to give for a want of `n`, out of `fitting` (the default first): what was `picked` and is still there. Unset,
 * or once a pick has been used by someone, or with nothing to choose between, the default fills up to `n`.
 */
export function picks(fitting: { id: string }[], picked: Set<string> | undefined, n: number): Set<string> {
  const ids = fitting.map((x) => x.id);
  const kept = ids.filter((id) => picked?.has(id));
  const fill = !picked || kept.length < picked.size || ids.length <= n;
  return new Set(fill ? [...kept, ...ids.filter((id) => !picked?.has(id))].slice(0, n) : kept);
}

/** "Wednesday 30 December". */
export const longDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).replace(",", "");
/** `longDay`, saying whose time it is when the reader's clock differs from the Room's (zone `tz`). */
export function visitDay(day: string, tz: string, now: number) {
  const clock = (timeZone?: string) => new Date(now).toLocaleString("en-US", { timeZone });
  return `${longDay(day)}${clock(zoneOr(tz)) === clock() ? "" : " (Room time)"}`;
}
