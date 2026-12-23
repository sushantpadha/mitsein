// Which first finds are news to me, and whether each is celebrated now or waits in the "while you were away" card. Pure.
import type { Found } from "./garden/fishing-client";

/** A first find this new is celebrated for whoever is there to see it. */
export const CELEBRATE_FOR = 30_000;

export interface NewFind {
  kind: string;
  by: string;
  at: number;
}

/** First finds since I joined that I haven't been shown, oldest first. Ones counted from the Pantry after the fact are no news. */
export function newFinds(found: Record<string, Found> | undefined, me: { joinedAt: number; foundSeen?: Record<string, true> } | undefined): NewFind[] {
  if (!me) return [];
  return Object.entries(found ?? {})
    .filter(([kind, f]) => !f.old && f.at > me.joinedAt && !me.foundSeen?.[kind])
    .map(([kind, f]) => ({ kind, by: f.by, at: f.at }))
    .sort((a, b) => a.at - b.at || (a.kind < b.kind ? -1 : 1));
}

/**
 * `celebrate` happens before my eyes; `waiting` is for the card. `present` is whether I'm looking at the Room, and
 * `first` the first look since it opened, when nothing already there is celebrated again. A fresh one I'm not looking at
 * is in neither yet: it is celebrated if I look in time, and waits after that.
 */
export function sortFinds(finds: NewFind[], o: { now: number; present: boolean; first: boolean }) {
  const fresh = (f: NewFind) => !o.first && o.now - f.at < CELEBRATE_FOR;
  return { celebrate: finds.filter((f) => o.present && fresh(f)), waiting: finds.filter((f) => !fresh(f)) };
}
