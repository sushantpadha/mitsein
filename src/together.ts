// Together time: how long I focused while others did too. Worked out on the client
// from the Focus log plus the running timers. The hours each pair focused together are also kept for good,
// a figure per day. Pure.
import type { RawTimer } from "./timers";

export interface Span {
  s: number;
  e: number;
}
/** The minutes a logged Focus adds to the Room's total: at most the three hours the rules take at once. */
export const focusMinutes = (x: Span) => Math.min(180, Math.round((x.e - x.s) / 60_000));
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

/** Two Focus log entries this close are one Focus: saving new Lengths starts a new entry. */
const SAME_GAP = 2000;

/** When the Focus whose last entry starts at `since` began: entries that run into one another are one. */
export function runFrom(spans: Span[], since: number) {
  let from = since;
  for (;;) {
    const before = spans.find((x) => x.s < from && Math.abs(x.e - from) <= SAME_GAP);
    if (!before) return from;
    from = before.s;
  }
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

export const DAY = 24 * 3_600_000;
/** The minutes a pair focused together on UTC day number `d`. UTC, as the Room's time zone can change. */
export interface DayFigure {
  d: number;
  m: number;
}
/** Kept at `rooms/$room/together/<a>/<b>/d<day>`, with the two uids in order. A figure only ever grows. */
export type Together = Record<string, Record<string, Record<string, DayFigure>>>;

/** The minutes both covered up to `now`, by day number. */
export function dayMinutes(a: Span[], b: Span[], now: number): Map<number, number> {
  const ms = new Map<number, number>();
  const theirs = merge(b, 0, now);
  for (const x of merge(a, 0, now))
    for (const y of theirs) {
      const end = Math.min(x.e, y.e);
      for (let s = Math.max(x.s, y.s); s < end; ) {
        const d = Math.floor(s / DAY), e = Math.min(end, (d + 1) * DAY);
        ms.set(d, (ms.get(d) ?? 0) + e - s);
        s = e;
      }
    }
  return new Map([...ms].map(([d, x]) => [d, Math.round(x / 60_000)] as const).filter(([, m]) => m > 0));
}

/** The day figures of my pairs that the Focus spans put above what is kept (`was`). */
export function grownDays(kept: Together | undefined, spans: Record<string, Span[]>, me: string, now: number) {
  const grown: { a: string; b: string; d: number; m: number; was: number }[] = [];
  for (const [other, theirs] of Object.entries(spans)) {
    if (other === me) continue;
    const [a, b] = [me, other].sort();
    for (const [d, m] of dayMinutes(spans[me] ?? [], theirs, now)) {
      const was = kept?.[a]?.[b]?.[`d${d}`]?.m ?? 0;
      if (m > was) grown.push({ a, b, d, m, was });
    }
  }
  return grown;
}

/** My minutes with each person, ever: our days added up, what is kept plus what the logs hold beyond it. */
export function inAllWith(kept: Together | undefined, spans: Record<string, Span[]>, me: string, now: number): Record<string, number> {
  const each: Record<string, number> = {};
  const add = (a: string, b: string, m: number) => {
    const other = a === me ? b : a;
    each[other] = (each[other] ?? 0) + m;
  };
  for (const [a, byB] of Object.entries(kept ?? {}))
    for (const [b, days] of Object.entries(byB))
      // A pair stored the wrong way round would count twice.
      if (a < b && (a === me || b === me)) for (const x of Object.values(days)) add(a, b, x.m);
  for (const x of grownDays(kept, spans, me, now)) add(x.a, x.b, x.m - x.was);
  return each;
}

/** "12 h 30 min", or "25 min" under an hour. */
export const minutesText = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`);

/**
 * What the Timer tab says of `inAllWith`: one figure with one other person. With more, a line for each and no
 * sum, which would count an hour with two others twice. Those in `order` come first.
 */
export function inAllLines(each: Record<string, number>, order: string[], name: (uid: string) => string): { one: string; each: string[] } {
  const rank = (u: string) => (order.includes(u) ? order.indexOf(u) : order.length);
  const who = Object.keys(each).sort((a, b) => rank(a) - rank(b));
  if (who.length < 2) return { one: who.length ? `In all: ${minutesText(each[who[0]])}` : "", each: [] };
  return { one: "", each: who.map((u) => `In all with ${name(u)}: ${minutesText(each[u])}`) };
}
