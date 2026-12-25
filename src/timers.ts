// Timers store only start and end times; the phase right now is derived
// from `now`, so every client agrees and nothing writes on a schedule.
export const DEFAULT_FOCUS_MIN = 25;
export const DEFAULT_BREAK_MIN = 5;
const MIN = 60_000;

export interface RawTimer {
  phase: "none" | "focus" | "break";
  startedAt?: number;
  endsAt?: number;
  focusMin: number;
  breakMin: number;
  /** The host's uid, if this Break was joined. */
  joinedBreakOf?: string;
  /** The host's uid, if this Focus was joined. */
  joinedFocusOf?: string;
  /** What the Character does during this Break. Absent means "couch". Cleared by every new timer write. */
  activity?: BreakActivity;
  /** When I last started or stopped a timer (server time). Absent on a timer written before Places: then `startedAt`. */
  changedAt?: number;
}

export type BreakActivity = "couch" | "football" | "stand" | "arcade" | "tower" | "hop" | "pool" | "flick" | "radio" | "desk" | "fish" | "cook";
/** At the Arcade: picking a minigame ("arcade") or playing one. */
export const atArcade = (a: BreakActivity | undefined) => a === "arcade" || a === "tower" || a === "hop" || a === "pool" || a === "flick";

export interface Timer {
  phase: "none" | "focus" | "break";
  endsAt?: number;
  leftMs: number;
  focusMin: number;
  breakMin: number;
  joinedBreakOf?: string;
  joinedFocusOf?: string;
}

export function deriveTimer(raw: RawTimer | undefined, now: number): Timer {
  const focusMin = raw?.focusMin ?? DEFAULT_FOCUS_MIN;
  const breakMin = raw?.breakMin ?? DEFAULT_BREAK_MIN;
  const none: Timer = { phase: "none", leftMs: 0, focusMin, breakMin };
  if (!raw || raw.phase === "none" || raw.endsAt === undefined) return none;
  const running = (phase: "focus" | "break", endsAt: number, joined?: Partial<Timer>): Timer =>
    now < endsAt ? { phase, endsAt, leftMs: endsAt - now, focusMin, breakMin, ...joined } : none;
  if (raw.phase === "break") return running("break", raw.endsAt, raw.joinedBreakOf ? { joinedBreakOf: raw.joinedBreakOf } : {});
  // A Focus that has ended, joined or not, rolls into the owner's own Break.
  if (now < raw.endsAt) return running("focus", raw.endsAt, raw.joinedFocusOf ? { joinedFocusOf: raw.joinedFocusOf } : {});
  return running("break", raw.endsAt + breakMin * MIN);
}

/** When the Break in `raw` began, which says which Break it is: time added to it keeps this. */
export const breakStart = (raw: RawTimer | undefined) => (raw?.phase === "focus" ? raw.endsAt : raw?.phase === "break" ? raw.startedAt : undefined);

/**
 * The last time my timer changed, at or before `now`: a start, a stop, or a Focus or Break running out. A Place sent
 * before it no longer counts. 0 if it never did.
 */
export function timerChangedAt(raw: RawTimer | undefined, now: number): number {
  if (!raw) return 0;
  const changed = raw.changedAt ?? raw.startedAt ?? 0;
  if (raw.phase === "none" || raw.endsAt === undefined) return changed;
  const runOuts = raw.phase === "focus" ? [raw.endsAt, raw.endsAt + raw.breakMin * MIN] : [raw.endsAt];
  return Math.max(changed, ...runOuts.filter((t) => t <= now));
}
