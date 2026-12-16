// Together time: how long I focused while others did too. Worked out on the client
// from the Focus log plus the running timers. Pure.
import type { RawTimer } from "./timers";

export interface Span {
  s: number;
  e: number;
}
/** A Member's logged Focuses, keyed `f<startedAt>`. */
export type FocusLog = Record<string, Span>;
/** Log entries older than this are deleted by their owner. */
export const LOG_KEEP = 8 * 24 * 3_600_000;

/** The Focus a timer write would end now, if any: from its start to its end or `now`, whichever is first. */
export function endingFocus(raw: RawTimer | null | undefined, now: number): Span | null {
  if (raw?.phase !== "focus" || raw.startedAt === undefined || raw.endsAt === undefined) return null;
  const e = Math.min(raw.endsAt, now);
  return e > raw.startedAt ? { s: raw.startedAt, e } : null;
}

/** A Member's Focus spans: their log plus the Focus on their timer (running, or ended but not yet logged). */
export function focusSpans(log: FocusLog | undefined, raw: RawTimer | undefined, now: number): Span[] {
  const spans = Object.values(log ?? {});
  const current = endingFocus(raw, now);
  if (current && !spans.some((x) => x.s === current.s)) spans.push(current);
  return spans;
}

/** Monday 00:00 local time of the week holding `now`. */
export function weekStart(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** Sorted, non-overlapping spans clipped to [from, to). */
function merge(spans: Span[], from: number, to: number): Span[] {
  const out: Span[] = [];
  for (const x of spans.map((x) => ({ s: Math.max(x.s, from), e: Math.min(x.e, to) })).filter((x) => x.e > x.s).sort((a, b) => a.s - b.s)) {
    const last = out[out.length - 1];
    if (last && x.s <= last.e) last.e = Math.max(last.e, x.e);
    else out.push({ ...x });
  }
  return out;
}

function overlap(a: Span[], b: Span[]): number {
  let ms = 0;
  for (const x of a) for (const y of b) ms += Math.max(0, Math.min(x.e, y.e) - Math.max(x.s, y.s));
  return ms;
}

/** My together time in [from, to): with each other Member, and in total (each moment counted once). */
export function togetherTime(mine: Span[], others: Record<string, Span[]>, from: number, to: number) {
  const me = merge(mine, from, to);
  const withEach: Record<string, number> = {};
  for (const [uid, spans] of Object.entries(others)) withEach[uid] = overlap(me, merge(spans, from, to));
  const total = overlap(me, merge(Object.values(others).flat(), from, to));
  return { total, withEach };
}

/** "2h 05m", or "25m" under an hour. */
export function hoursText(ms: number): string {
  const min = Math.floor(ms / 60_000);
  return min < 60 ? `${min}m` : `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m`;
}
