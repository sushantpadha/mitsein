// The Room's date, season and weather, worked out from `now` and its time zone; nothing is stored. Pure.
// A day is "YYYY-MM-DD" in the Room's zone.
import { seasons, weatherWeights, type Season, type Weather } from "./content/weather";

export type { Season, Weather };
export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

const DAY_MS = 24 * 60 * 60_000;
/** The Monday the first spring week starts on. Moving it changes every Room's season. */
export const SEASON_EPOCH = "2024-01-01";
/** More rainy days than this are never counted, so a forged date can't hang a view. */
const MAX_DAYS = 1000;

const formatters = new Map<string, Intl.DateTimeFormat | null>();
/** A cached formatter for `tz`, or null if this device doesn't know the zone. */
function formatter(tz: string) {
  let f = formatters.get(tz);
  if (f === undefined) {
    try {
      f = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
    } catch {
      f = null;
    }
    formatters.set(tz, f);
  }
  return f;
}

/** The shape the rules accept for `meta/tz`. */
const ZONE = /^(?=.{1,64}$)[A-Za-z0-9_+-]+(\/[A-Za-z0-9_+-]+)*$/;
export const isZone = (tz: unknown): tz is string => typeof tz === "string" && ZONE.test(tz) && !!formatter(tz);
/** `tz`, or UTC if it is missing or unknown here. */
export const zoneOr = (tz: unknown) => (isZone(tz) ? tz : "UTC");
/** This device's own zone, if it says one that works. */
export function deviceZone(): string | undefined {
  const tz = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  return isZone(tz) ? tz : undefined;
}

function parts(now: number, tz: string) {
  const p: Record<string, string> = {};
  for (const { type, value } of formatter(zoneOr(tz))!.formatToParts(now)) p[type] = value;
  return p;
}
export const dayOf = (now: number, tz: string) => {
  const p = parts(now, tz);
  return `${p.year}-${p.month}-${p.day}`;
};
/** The local hour there, 0..23. */
export const hourOf = (now: number, tz: string) => Number(parts(now, tz).hour);

/** Days since 1970 of a day string; NaN if it isn't one. */
const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / DAY_MS;
const dayString = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => dayString(dayNumber(day) + n);
/** How many days `to` is after `from`. */
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);

const WEEK: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
/** Days since the Monday of `day`'s week. */
const intoWeek = (day: string) => (((daysBetween(SEASON_EPOCH, day) % 7) + 7) % 7);
export const weekday = (day: string) => WEEK[intoWeek(day)];
/** The Monday of `day`'s week, which names the week. */
export const weekKey = (day: string) => addDays(day, -intoWeek(day));
export function seasonOf(day: string): Season {
  const week = Math.floor(daysBetween(SEASON_EPOCH, day) / 7);
  return seasons[((week % 4) + 4) % 4];
}

/** FNV-1a with an extra mix, as a number in [0, 1). */
export function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

/** The Room's weather on `day`. `season` is only passed to force one (`?edit`). */
export function weatherOn(roomId: string, day: string, season = seasonOf(day)): Weather {
  const weights = Object.entries(weatherWeights[season]) as [Weather, number][];
  let at = hash(`${roomId}:${day}`) * weights.reduce((sum, [, w]) => sum + w, 0);
  return weights.find(([, w]) => (at -= w) < 0)?.[0] ?? "clear";
}

/** Days of rain (not snow) strictly after `after`, up to and counting `today`. */
export function rainyDays(roomId: string, after: string, today: string): number {
  const n = Math.min(daysBetween(after, today), MAX_DAYS);
  let rainy = 0;
  for (let i = 0; i < n; i++) if (weatherOn(roomId, addDays(today, -i)) === "rain") rainy++;
  return rainy;
}

/** When the Room's day, and with it the weather, next changes: the first moment of its next day. */
export function nextChange(now: number, tz: string): number {
  const today = dayOf(now, tz);
  // A day is at most 25 hours, or two of them when a zone skips one.
  let same = now, later = now + 3 * DAY_MS;
  while (later - same > 1) {
    const mid = Math.floor((same + later) / 2);
    if (dayOf(mid, tz) === today) same = mid;
    else later = mid;
  }
  return later;
}
