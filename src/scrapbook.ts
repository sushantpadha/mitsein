// The scrapbook's moments (#135), worked out from what the Room already keeps. One with nothing stored behind it is
// left out. Pure.
import { dayOf, daysBetween } from "./calendar";
import { collectionGroups, findName } from "./content/collection";
import { countsAsFish } from "./content/fish";
import type { Found } from "./garden/fishing-client";
import { DAY, grownDays, minutesText, type Span, type Together } from "./together";

export interface PairDays {
  a: string;
  b: string;
  /** Minutes by UTC day number. */
  days: Map<number, number>;
}

/** Every pair's days: what is kept, with what the Focus logs hold beyond it. A pair outlives a leaver. */
export function pairDays(kept: Together, spans: Record<string, Span[]>, now: number): PairDays[] {
  const pairs = new Map<string, PairDays>();
  const put = (a: string, b: string, d: number, m: number) => {
    let p = pairs.get(`${a}/${b}`);
    if (!p) pairs.set(`${a}/${b}`, (p = { a, b, days: new Map() }));
    p.days.set(d, Math.max(p.days.get(d) ?? 0, m));
  };
  for (const [a, byB] of Object.entries(kept))
    for (const [b, days] of Object.entries(byB)) if (a < b) for (const x of Object.values(days)) put(a, b, x.d, x.m);
  const here = Object.keys(spans).sort();
  here.forEach((me, i) => {
    for (const other of here.slice(i + 1)) for (const x of grownDays(undefined, { [me]: spans[me], [other]: spans[other] }, me, now)) put(x.a, x.b, x.d, x.m);
  });
  return [...pairs.values()];
}

/** Each day's minutes for the Room: its longest pair's, so an hour three shared counts once. */
export function roomDays(pairs: PairDays[]): Map<number, number> {
  const out = new Map<number, number>();
  for (const p of pairs) for (const [d, m] of p.days) out.set(d, Math.max(out.get(d) ?? 0, m));
  return out;
}

/** "3 Mar 2026". */
export const dateText = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** How long ago `day` was on `today`, and whether this is its anniversary. */
export function since(day: string, today: string): string {
  const ago = daysBetween(day, today);
  if (ago <= 0) return "today";
  const [y, m, d] = day.split("-").map(Number), [ty, tm, td] = today.split("-").map(Number);
  if (ty > y && m === tm && d === td) return `${plural(ty - y, "year")} ago today`;
  const months = (ty - y) * 12 + tm - m - (td < d ? 1 : 0);
  if (months >= 12) return `over ${plural(Math.floor(months / 12), "year")} ago`;
  return months ? `${plural(months, "month")} ago` : `${plural(ago, "day")} ago`;
}

/** What a moment is drawn with: one of the scrapbook's own marks, or a find's sprite. */
export type Icon = "hours" | "longest" | "home" | "joined" | { kind: string; sized?: true };
export interface Moment {
  id: string;
  icon: Icon;
  title: string;
  lines: string[];
}

export interface Kept {
  together: Together;
  focusSpans: Record<string, Span[]>;
  found: Record<string, Found>;
  createdAt?: number;
  members: { uid: string; name: string; joinedAt: number }[];
  /** The Room's time zone and today in it. */
  tz: string;
  day: string;
}

/** The find kinds of a group with the earliest one first. */
const earliest = (found: Record<string, Found>, kinds: string[]) => kinds.filter((k) => Object.hasOwn(found, k)).sort((a, b) => found[a].at - found[b].at)[0];

export function moments(room: Kept, name: (uid: string) => string, now: number): Moment[] {
  const out: Moment[] = [];
  // A time no calendar holds would throw when formatted, and a Member or find can be written with one.
  const dated = (at: number) => Math.abs(at) <= 8.64e15;
  const on = (at: number) => (dated(at) ? dateText(dayOf(at, room.tz)) : "");
  const pairs = pairDays(room.together, room.focusSpans, now)
    .map((p) => ({ ...p, total: [...p.days.values()].reduce((sum, m) => sum + m, 0), who: `${name(p.a)} and ${name(p.b)}`.replace(/^./, (c) => c.toUpperCase()) }))
    .sort((a, b) => b.total - a.total);
  for (const p of pairs) out.push({ id: `hours ${p.a} ${p.b}`, icon: "hours", title: p.who, lines: [`${minutesText(p.total)} of Focus together`, `on ${plural(p.days.size, "day")}`] });
  const longest = pairs.flatMap((p) => [...p.days].map(([d, m]) => ({ d, m, who: p.who }))).sort((a, b) => b.m - a.m || a.d - b.d)[0];
  if (longest)
    out.push({ id: "longest", icon: "longest", title: "Your longest day", lines: [`${minutesText(longest.m)} together`, dateText(new Date(longest.d * DAY).toISOString().slice(0, 10)) + (pairs.length > 1 ? `, ${longest.who}` : "")] });

  if (room.createdAt !== undefined && dated(room.createdAt)) {
    const day = dayOf(room.createdAt, room.tz);
    out.push({ id: "opened", icon: "home", title: "The Room opened", lines: [dateText(day), since(day, room.day)] });
  }
  for (const m of room.members.filter((m) => dated(m.joinedAt)).sort((a, b) => a.joinedAt - b.joinedAt)) {
    // Whoever opened the Room joined as it opened.
    if (room.createdAt !== undefined && Math.abs(m.joinedAt - room.createdAt) < 60_000) continue;
    const day = dayOf(m.joinedAt, room.tz);
    out.push({ id: `joined ${m.uid}`, icon: "joined", title: `${m.name} joined`, lines: [dateText(day), since(day, room.day)] });
  }

  const groups = collectionGroups();
  const kindsOf = (title: string) => groups.find((g) => g.title === title)!.entries.map((e) => e.kind);
  const fishes = kindsOf("Fish").filter(countsAsFish);
  const fish = earliest(room.found, fishes);
  if (fish) out.push({ id: "first fish", icon: { kind: fish, sized: true }, title: "First fish", lines: [`${findName(fish)}, caught by ${name(room.found[fish].by)}`, on(room.found[fish].at)] });
  const big = fishes.filter((k) => room.found[k]?.size).sort((a, b) => room.found[b].size! - room.found[a].size!)[0];
  // The day of the biggest catch isn't kept, so none is given.
  if (big) out.push({ id: "biggest fish", icon: { kind: big, sized: true }, title: "Biggest fish", lines: [`${findName(big)}, ${room.found[big].size} cm`, `caught by ${name(room.found[big].sizeBy ?? room.found[big].by)}`] });
  for (const [group, title, verb] of [["Crops", "First harvest", "grown"], ["Dishes", "First Dish", "cooked"], ["Farm", "First from the Farm", "collected"]]) {
    const kind = earliest(room.found, kindsOf(group));
    if (kind) out.push({ id: title, icon: { kind }, title, lines: [`${findName(kind)}, ${verb} by ${name(room.found[kind].by)}`, on(room.found[kind].at)] });
  }
  return out;
}
