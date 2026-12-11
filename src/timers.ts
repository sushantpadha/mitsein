// Timers store only start and end times; the phase right now is derived
// from `now`, so every client agrees and nothing writes on a schedule.
export const DEFAULT_FOCUS_MIN = 25;
export const DEFAULT_BREAK_MIN = 5;
const MIN = 60_000;

export interface RawTimer {
  phase: "idle" | "focus" | "break";
  startedAt?: number;
  endsAt?: number;
  focusMin: number;
  breakMin: number;
  /** The host's uid, if this Break was joined. */
  joinedBreakOf?: string;
  /** What the Character does during this Break. Absent means "couch". Cleared by every new timer write. */
  activity?: BreakActivity;
}

export type BreakActivity = "couch" | "football" | "stand";

export interface Timer {
  phase: "idle" | "focus" | "break";
  endsAt?: number;
  leftMs: number;
  focusMin: number;
  breakMin: number;
  joinedBreakOf?: string;
}

export function deriveTimer(raw: RawTimer | undefined, now: number): Timer {
  const focusMin = raw?.focusMin ?? DEFAULT_FOCUS_MIN;
  const breakMin = raw?.breakMin ?? DEFAULT_BREAK_MIN;
  const idle: Timer = { phase: "idle", leftMs: 0, focusMin, breakMin };
  if (!raw || raw.phase === "idle" || raw.endsAt === undefined) return idle;
  const running = (phase: "focus" | "break", endsAt: number, joinedBreakOf?: string): Timer =>
    now < endsAt ? { phase, endsAt, leftMs: endsAt - now, focusMin, breakMin, ...(joinedBreakOf ? { joinedBreakOf } : {}) } : idle;
  if (raw.phase === "break") return running("break", raw.endsAt, raw.joinedBreakOf);
  // A Focus that has ended rolls into the owner's own Break.
  if (now < raw.endsAt) return running("focus", raw.endsAt);
  return running("break", raw.endsAt + breakMin * MIN);
}
