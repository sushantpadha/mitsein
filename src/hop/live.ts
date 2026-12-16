// Which Desk Hop run, if any, is on right now. Pure.
import type { HopRun, RawHop } from "../room-client";

/** A run counts as live while someone in it wrote within this long. */
export const LIVE_MS = 20_000;
/** A run just made, with nobody written yet, is live for this long after it starts. */
const FRESH_MS = 1500;

/** Who is in a live run, from the Room's `hop` data. Pure, so it can be tested. */
export function liveRun(hop: RawHop, now: number): { run: HopRun; by: string } | null {
  const run = hop.run;
  if (!run) return null;
  const players = Object.entries(hop.players ?? {}).filter(([, p]) => p.seed === run.seed && p.state !== "out" && now - p.at <= LIVE_MS);
  if (!players.length && now >= run.startsAt + FRESH_MS) return null;
  return { run, by: players.find(([uid]) => uid === run.by)?.[0] ?? players[0]?.[0] ?? run.by };
}
