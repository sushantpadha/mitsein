// Season goals (#136): a few things for the Room to do together in the week its Season lasts. Cooking, fishing and
// growing are counted from the Pantry items that reached it that week, noted at `rooms/$room/goals/$week/$itemId` as
// their kind, as the Pantry forgets what is used up. Focus comes from the together figures. Pure.
import { addDays, dayOf, seasonOf, weekKey, type Season } from "./calendar";
import { crops, cropOf } from "./content/crops";
import { countsAsFish } from "./content/fish";
import { dishes, dishOf } from "./content/recipes";
import type { PantryItem } from "./garden/growth";
import { DAY } from "./together";

export type GoalId = "grow" | "cook" | "fish" | "focus";
/** What each takes; `focus` is in minutes. */
export const TARGETS: Record<GoalId, number> = { grow: 3, cook: 2, fish: 3, focus: 300 };

/** As stored: by week (its Monday), then by the Pantry item's id, its kind. */
export type GoalLog = Record<string, Record<string, string>>;

/** The crops only `season` can plant. */
export const cropsOf = (season: Season) => Object.keys(crops).filter((k) => cropOf(k)!.seasons?.includes(season));
/** The Dishes made with one of them. */
export const dishesOf = (season: Season) => Object.keys(dishes).filter((k) => dishOf(k)!.of?.some((i) => cropsOf(season).includes(i)));

/** The goal a Pantry item of `kind` counts for in `season`. A fish is what has a size. */
export function goalOf(season: Season, kind: string, sized = countsAsFish(kind)): GoalId | undefined {
  if (sized) return countsAsFish(kind) ? "fish" : undefined;
  if (cropsOf(season).includes(kind)) return "grow";
  return dishesOf(season).includes(kind) ? "cook" : undefined;
}

/** Pantry items of this week still to be noted: the earliest that count, and no more than their goal takes. */
export function toCount(pantry: PantryItem[], log: GoalLog, tz: string, now: number) {
  const week = weekKey(dayOf(now, tz)), season = seasonOf(week), noted = log[week] ?? {};
  const have: Partial<Record<GoalId, number>> = {};
  for (const kind of Object.values(noted)) {
    const goal = goalOf(season, kind);
    if (goal) have[goal] = (have[goal] ?? 0) + 1;
  }
  const out: { week: string; id: string; kind: string }[] = [];
  for (const x of [...pantry].sort((a, b) => a.at - b.at)) {
    if (x.gift || Object.hasOwn(noted, x.id) || weekKey(dayOf(x.at, tz)) !== week) continue;
    const goal = goalOf(season, x.kind, x.size !== undefined);
    if (!goal || (have[goal] ?? 0) >= TARGETS[goal]) continue;
    have[goal] = (have[goal] ?? 0) + 1;
    out.push({ week, id: x.id, kind: x.kind });
  }
  return out;
}

export interface Goal {
  id: GoalId;
  /** Up to the target; minutes for `focus`. */
  done: number;
  target: number;
}

/**
 * The goals of the week starting `week`. `together` is each UTC day's minutes; a UTC day stands for the Room's day of
 * the same date, so a week's edges can be some hours out.
 */
export function goalsIn(week: string, log: GoalLog, together: Map<number, number>): Goal[] {
  const season = seasonOf(week), end = addDays(week, 7);
  const count: Record<GoalId, number> = { grow: 0, cook: 0, fish: 0, focus: 0 };
  for (const kind of Object.values(log[week] ?? {})) {
    const goal = goalOf(season, kind);
    if (goal) count[goal]++;
  }
  for (const [d, m] of together) {
    const day = new Date(d * DAY).toISOString().slice(0, 10);
    if (day >= week && day < end) count.focus += m;
  }
  return (Object.keys(TARGETS) as GoalId[]).map((id) => ({ id, done: Math.min(count[id], TARGETS[id]), target: TARGETS[id] }));
}

/** Every week with a goal reached, newest first, and which: each one is a mark in the scrapbook. */
export function marks(log: GoalLog, together: Map<number, number>) {
  const weeks = new Set(Object.keys(log));
  for (const d of together.keys()) weeks.add(weekKey(new Date(d * DAY).toISOString().slice(0, 10)));
  return [...weeks]
    .sort()
    .reverse()
    .flatMap((week) => {
      const got = goalsIn(week, log, together).filter((g) => g.done >= g.target).map((g) => g.id);
      return got.length ? [{ week, season: seasonOf(week), got }] : [];
    });
}
