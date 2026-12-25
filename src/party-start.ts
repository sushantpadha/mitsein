// When the tome's secret starts a show, from what each Member's triple tap stored. Pure: every screen works out the
// same answer from the same taps, and the rules (`database.rules.json`, "party") keep the wait between shows.
import type { RoomTheme } from "./room-client";

/** What a theme's show asks for: this many different Members each triple-tap, all within `window` ms of the last. */
export interface PartyAsk {
  need: number;
  window: number;
}
/** The themes with a show in party.ts. Doom Castle has its own secret (incursion.ts), since it leaves the Room changed. */
export type PartyTheme = Exclude<RoomTheme, "court">;
/** One row per theme. A theme that needs two or more Members also needs its own clause in the rules (they can't count). */
export const partyAsk: Record<PartyTheme, PartyAsk> = {
  lofi: { need: 1, window: 10_000 },
  office: { need: 1, window: 10_000 },
  christmas: { need: 1, window: 10_000 },
  beach: { need: 1, window: 10_000 },
  rooftop: { need: 1, window: 10_000 },
  eclipse: { need: 1, window: 10_000 },
};
/** The wait between two shows. The rules have the same 30000. */
export const PARTY_WAIT = 30_000;
/** A screen that sees a show start later than this doesn't play it. */
export const PARTY_LATE = 3000;

/** `rooms/$id/party`: each Member's latest triple tap (server time), and the last show's marker for the rules' wait. */
export interface RawParty {
  taps?: Record<string, number>;
  by?: string;
  at?: number;
}

/** The latest moment `need` different Members had each tapped within `window` of it (the tap that finished the group), and who. */
export function partyStart(ask: PartyAsk, taps: Record<string, number> | undefined): { at: number; by: string } | null {
  const all = Object.entries(taps ?? {}).sort((a, b) => b[1] - a[1]);
  for (const [by, at] of all) if (all.filter(([, t]) => t <= at && at - t <= ask.window).length >= ask.need) return { at, by };
  return null;
}

/** Whether my triple tap at `now` finishes the group, so it should also set the rules' marker. */
export const partyFinishes = (ask: PartyAsk, taps: Record<string, number> | undefined, me: string, now: number) => partyStart(ask, { ...taps, [me]: now })?.by === me;

/** Whether a tap now would be refused by the rules, for the wait after a show. */
export const partyWaiting = (party: RawParty | null | undefined, now: number) => party?.at != null && now - party.at < PARTY_WAIT;

/** Whether the tome should glow for me: others have tapped within the window, there aren't enough yet, and I haven't. */
export function partyCalls(ask: PartyAsk, taps: Record<string, number> | undefined, me: string, now: number) {
  const fresh = Object.entries(taps ?? {}).filter(([, t]) => now - t < ask.window && t <= now + 1000);
  return fresh.length > 0 && fresh.length < ask.need && !fresh.some(([uid]) => uid === me);
}
