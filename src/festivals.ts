// The weekend's festival, worked out from the Room's date; only what Members gave is stored, under the week it was in.
// Pure, and in the main bundle (the view model).
import { addDays, seasonOf, weekday, weekKey, type Season } from "./calendar";
import { festivals, snowParts, WISH_MAX, type Festival, type SnowPart } from "./content/festivals";

/** One Member's part in one weekend: `kind`, `size` and `item` (its Pantry id), or `wish`, or `part`. */
export interface Contribution {
  at: number;
  kind?: string;
  size?: number;
  item?: string;
  wish?: string;
  part?: string;
}
/** As stored: by week (its Monday), then by uid. */
export type Festivals = Record<string, Record<string, Contribution>>;
export interface FestivalView extends Festival {
  season: Season;
  /** The Monday of its week, which names it: the same festival four weeks on starts clean. */
  week: string;
  /** It is Sunday. */
  lastDay: boolean;
  /** Who has taken part, first first. A Member who has since left is still here. */
  entries: (Contribution & { uid: string })[];
  /** `?edit` holds the day or the festival. */
  held?: true;
}

/** How long a weekend's contributions are kept before the next Member to open the Room deletes them. The rules agree. */
export const FESTIVAL_KEEP = 14 * 24 * 60 * 60_000;

export const isFestivalDay = (day: string) => weekday(day) === "sat" || weekday(day) === "sun";
/** The first week from `day`'s on that has `season`'s festival. */
export function weekFor(day: string, season: Season): string {
  let week = weekKey(day);
  while (seasonOf(week) !== season) week = addDays(week, 7);
  return week;
}

/** The festival of the week starting `week`, with what has been given to it. */
export function festivalIn(week: string, stored: Festivals = {}, lastDay = false): FestivalView {
  const season = seasonOf(week), f = festivals[season];
  const entries = Object.entries(stored[week] ?? {})
    .map(([uid, x]) => ({ ...x, uid }))
    .filter((x) => (f.gift === "item" ? !!x.kind : f.gift === "wish" ? !!x.wish : !!x.part && Object.hasOwn(snowParts, x.part)))
    .sort((a, b) => a.at - b.at || (a.uid < b.uid ? -1 : 1));
  return { ...f, season, week, lastDay, entries };
}
/** The festival on `day`: Saturdays and Sundays only. */
export const festivalOn = (day: string, stored?: Festivals) => (isFestivalDay(day) ? festivalIn(weekKey(day), stored, weekday(day) === "sun") : undefined);

/** The snowman's parts, each once, in the table's order. */
export const partsOn = (f: FestivalView) => (Object.keys(snowParts) as SnowPart[]).filter((p) => f.entries.some((x) => x.part === p));

/** A wish as stored: one line, trimmed and capped; "" if there is nothing to say. */
export function cleanWish(raw: string): string {
  let s = raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, WISH_MAX);
  // Never half an emoji.
  if (/[\ud800-\udbff]$/.test(s)) s = s.slice(0, -1);
  return s.trim();
}
