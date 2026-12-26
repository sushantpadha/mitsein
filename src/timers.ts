// Timers store only start and end times; the phase right now is derived
// from `now`, so every client agrees and nothing writes on a schedule.
import type { FocusLog } from "./together";
export const DEFAULT_FOCUS_MIN = 25;
export const DEFAULT_BREAK_MIN = 5;
const MIN = 60_000;
/** The longest a Focus with no end runs: the longest the Focus log can hold. */
export const OPEN_MAX = 180 * MIN;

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
  /** A Focus with no end set: `endsAt` is only when it stops by itself, `OPEN_MAX` after it started, and no Break follows. */
  open?: true;
  /** A joined Focus's Break lasts as long as the starter's, in minutes. Absent, `breakMin` does. */
  roundBreak?: number;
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
  /** Only in a Focus with no end: how long it has run. */
  openMs?: number;
  /** In a Focus: the Break after it, where that isn't `breakMin`. */
  roundBreak?: number;
}

/**
 * `raw` as it stands, given the timer and Focus log of the host it was joined from: a Focus with no end stops when the
 * host's did. The host can't write my timer, so this is worked out from theirs.
 */
export function endedWithHost(raw: RawTimer, host: RawTimer | undefined, log: FocusLog | undefined): RawTimer {
  // A host who has left has no timer or log to tell by.
  if (raw.phase !== "focus" || !raw.open || !raw.joinedFocusOf || !host) return raw;
  // Theirs goes on: one Focus keeps its end time.
  if (host.phase === "focus" && host.endsAt === raw.endsAt) return raw;
  // Its log starts where they did, `OPEN_MAX` before its end. A host who had joined it themself started later.
  let run = log?.[`f${raw.endsAt! - OPEN_MAX}`] ?? Object.values(log ?? {}).filter((x) => x.e > raw.startedAt!).sort((a, b) => a.s - b.s)[0];
  // New Lengths start a new entry where the last one ended.
  while (run && log![`f${run.e}`]) run = log![`f${run.e}`]!;
  const end = run?.e ?? host.changedAt;
  return end === undefined || end >= raw.endsAt! ? raw : { ...raw, endsAt: end };
}

/** Every timer in a Room as it stands (`endedWithHost`). */
export const timersNow = (timers: Record<string, RawTimer> = {}, logs: Record<string, FocusLog> = {}): Record<string, RawTimer> =>
  Object.fromEntries(Object.entries(timers).map(([uid, t]) => [uid, endedWithHost(t, timers[t.joinedFocusOf ?? ""], logs[t.joinedFocusOf ?? ""])]));

/** The minutes of the Break after the Focus in `raw`. */
export const roundBreakOf = (raw: Pick<RawTimer, "breakMin" | "roundBreak">) => raw.roundBreak ?? raw.breakMin ?? DEFAULT_BREAK_MIN;

export function deriveTimer(raw: RawTimer | undefined, now: number): Timer {
  const focusMin = raw?.focusMin ?? DEFAULT_FOCUS_MIN;
  const breakMin = raw?.breakMin ?? DEFAULT_BREAK_MIN;
  const none: Timer = { phase: "none", leftMs: 0, focusMin, breakMin };
  if (!raw || raw.phase === "none" || raw.endsAt === undefined) return none;
  const running = (phase: "focus" | "break", endsAt: number, joined?: Partial<Timer>): Timer =>
    now < endsAt ? { phase, endsAt, leftMs: endsAt - now, focusMin, breakMin, ...joined } : none;
  if (raw.phase === "break") return running("break", raw.endsAt, raw.joinedBreakOf ? { joinedBreakOf: raw.joinedBreakOf } : {});
  // A Focus that has ended, joined or not, rolls into the owner's own Break.
  if (now < raw.endsAt) return running("focus", raw.endsAt, {
      ...(raw.joinedFocusOf ? { joinedFocusOf: raw.joinedFocusOf } : {}),
      ...(raw.open ? { openMs: Math.max(0, now - (raw.startedAt ?? now)) } : {}),
      ...(raw.roundBreak ? { roundBreak: raw.roundBreak } : {}),
    });
  return raw.open ? none : running("break", raw.endsAt + roundBreakOf(raw) * MIN);
}

/** When the Break in `raw` began, which says which Break it is: time added to it keeps this. */
export const breakStart = (raw: RawTimer | undefined) => (raw?.phase === "focus" ? (raw.open ? undefined : raw.endsAt) : raw?.phase === "break" ? raw.startedAt : undefined);

/**
 * The last time my timer changed, at or before `now`: a start, a stop, or a Focus or Break running out. A Place sent
 * before it no longer counts. 0 if it never did.
 */
export function timerChangedAt(raw: RawTimer | undefined, now: number): number {
  if (!raw) return 0;
  const changed = raw.changedAt ?? raw.startedAt ?? 0;
  if (raw.phase === "none" || raw.endsAt === undefined) return changed;
  const runOuts = raw.phase === "focus" ? [raw.endsAt, ...(raw.open ? [] : [raw.endsAt + roundBreakOf(raw) * MIN])] : [raw.endsAt];
  return Math.max(changed, ...runOuts.filter((t) => t <= now));
}
