// How a crop grows, worked out from the Room's Focus total, its waterings and the rain; nothing grows on a schedule.
// Pure. A day is a day string in the Room's time zone.
import { dayOf, rainyDays, weatherOn } from "../calendar";
import { cropOf } from "../content/crops";
import { register } from "../layout-registry";

export const PLOT_COUNT = 6;
/** A full Pantry stops harvests. Only the client holds to it: the rules can't count. */
export const PANTRY_CAP = 60;

/** Stored at `rooms/$room/plots/$i`. `id` is what a harvest names the Pantry item. */
export interface RawCrop {
  id: string;
  kind: string;
  /** Who planted it. */
  by: string;
  at: number;
  /** The Room's Focus total at planting. */
  focus: number;
  /** Minutes added by watering. */
  boost?: number;
  /** The last day it was watered. */
  wateredOn?: string;
}
/** Stored at `rooms/$room/pantry/$id`: `by` grew or caught it, `at` is when it was put in. */
export interface PantryItem {
  id: string;
  kind: string;
  by: string;
  at: number;
  /** The animal that gave it. Only an egg, milk or wool has one. */
  from?: string;
  /** In cm. Only a fish has one. */
  size?: number;
  /** From the welcome basket: nobody grew it, though `by` names the Room's creator. */
  gift?: true;
}

/** Minutes of growth added by a watering (own crop, someone else's) and by a day of rain. The rules hold waterings to 20 and 30. */
export const boosts = { own: 20, other: 30, rain: 20 };
if (import.meta.env.DEV)
  // The waterings can't be tuned past what database.rules.json accepts, nor to nothing.
  for (const [key, name, min, max] of [["own", "water my own", 5, 20], ["other", "water another's", 5, 30], ["rain", "rain boost", 0, 120]] as const)
    register<number>({
      type: "number", name, section: "Growing", scene: "garden", file: "src/garden/growth.ts", min, max, step: 5,
      get: () => boosts[key],
      set: (v) => void (boosts[key] = v),
      code: (v) => `  ${key}: ${v},`,
    });

export const STAGES = ["seed", "sprout", "growing", "ripe"] as const;
export type Stage = (typeof STAGES)[number];

export interface PlotView extends RawCrop {
  stage: Stage;
  /** Minutes of the Room's Focus to go; 0 once ripe, Infinity for a kind this build doesn't know. */
  left: number;
  /** Today's watering is done: by the rain, or by someone. */
  watered?: "rain" | "water";
}

export interface Sky {
  roomId: string;
  tz: string;
  /** Today in that zone. */
  day: string;
  focusTotal: number;
}

export function growCrop(crop: RawCrop, { roomId, tz, day, focusTotal }: Sky): PlotView {
  const planted = dayOf(crop.at, tz);
  // A crop from a newer client never ripens here: this build can't tell how long it takes.
  const minutes = cropOf(crop.kind)?.minutes ?? Infinity;
  const grown = Math.max(0, focusTotal - crop.focus) + (crop.boost ?? 0) + boosts.rain * rainyDays(roomId, planted, day);
  const left = Math.max(0, minutes - grown);
  // Three equal steps on the way to ripe.
  const stage = !left ? "ripe" : minutes === Infinity ? "growing" : STAGES[Math.floor((3 * grown) / minutes)];
  // Rain on the planting day adds nothing, so it doesn't stand in for a watering either.
  const rained = day > planted && weatherOn(roomId, day) === "rain";
  // The rules take only a later day than the last, so one dated ahead of today counts as done.
  return { ...crop, stage, left, watered: rained ? "rain" : crop.wateredOn !== undefined && crop.wateredOn >= day ? "water" : undefined };
}

/** "Plot 2, tomato, growing", as its button and its "Go to" row are named. */
export const plotName = (i: number, plot?: PlotView) =>
  `Plot ${i + 1}, ${plot ? `${(cropOf(plot.kind)?.name ?? plot.kind).toLowerCase()}, ${plot.stage}` : "empty"}`;
