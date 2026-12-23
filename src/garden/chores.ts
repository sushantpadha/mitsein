// What someone just did at a Plot, told from the change between two views, so no extra write is needed. Pure.
import type { RoomView } from "../view-model";
import { boosts, type PlotView } from "./growth";
import { plotSpot, PLOTS } from "./layout";

export interface Chore {
  kind: "plant" | "water" | "harvest";
  /** 0..5. */
  plot: number;
  /** Who is seen doing it, if anyone is standing there. */
  uid?: string;
  crop: string;
}

/** Two at one Plot stand side by side, within this of its spot. */
export const AT_PLOT = 40;

/** Of those standing by Plot `i` whom `who` allows: the nearest, then the latest to come. */
function by(view: RoomView, i: number, who: (uid: string) => boolean = () => true) {
  const spot = plotSpot(PLOTS[i]);
  return view.members
    .filter((m) => m.where.scene === "garden" && m.presence !== "offline" && who(m.uid))
    .map((m) => ({ m, far: Math.hypot(m.where.at.x - spot.x, m.where.at.y - spot.y) }))
    .filter(({ far }) => far <= AT_PLOT)
    .sort((a, b) => a.far - b.far || (b.m.place?.at ?? 0) - (a.m.place?.at ?? 0))[0]?.m.uid;
}

export function choresBetween(before: RoomView, after: RoomView): Chore[] {
  if (before.roomId !== after.roomId) return [];
  return after.plots.flatMap((now, i): Chore[] => {
    const was: PlotView | undefined = before.plots[i];
    const chore = (kind: Chore["kind"], crop: string, uid?: string): Chore => ({ kind, plot: i, crop, uid });
    const out: Chore[] = [];
    // A harvested crop is in the Pantry under its own id; a cleared one is nowhere.
    if (was && was.id !== now?.id && after.pantry.some((x) => x.id === was.id) && !before.pantry.some((x) => x.id === was.id)) out.push(chore("harvest", was.kind, by(after, i)));
    if (now && now.id !== was?.id) out.push(chore("plant", now.kind, by(after, i, (u) => u === now.by)));
    else if (now && now.wateredOn !== was!.wateredOn) {
      // The bigger step is someone else's watering.
      const own = (now.boost ?? 0) - (was!.boost ?? 0) <= boosts.own;
      out.push(chore("water", now.kind, by(after, i, (u) => (u === now.by) === own)));
    }
    return out;
  });
}
