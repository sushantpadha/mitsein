// Pure functions: raw Room state + who I am + `now` -> what the UI shows.
import { deskLayout, type DeskSpot } from "./desk-layout";
import { deriveTimer, type BreakActivity, type Timer } from "./timers";
import { EVENT_TTL, reactionKey, type ActionKind, type Character, type Device, type RawEvent, type RawRoom, type RoomState } from "./room-client";

export const AWAY_AFTER = 5 * 60_000;
export const MUG_DRAIN = 60 * 60_000;
/** The Water Bottle drains faster than the Mug. Tunable. */
export const BOTTLE_DRAIN = 30 * 60_000;
/** Where the Football rests before anyone has kicked it (Room px, its feet): right of the Couch and its Stand spot. */
export const FOOTBALL_HOME = { x: 148, y: 118 };
export const INBOX_CAP = 20;

export type Presence = "online" | "away" | "offline";

export interface MemberView {
  uid: string;
  name: string;
  character: Character;
  isMe: boolean;
  desk: number;
  /** Where this Member's Desk and Character sit for the current Member count. */
  spot: DeskSpot;
  presence: Presence;
  manualAway: boolean;
  /** When they were last here, if Offline and known. */
  lastSeen?: number;
  /** The device of their most recently active connection. */
  device?: Device;
  mug: { level: number; cold: boolean; refilledAt?: number; marshmallow: boolean };
  bottle: { level: number; refilledAt?: number };
  /** What they do on a Break; "couch" when not on one. */
  activity: BreakActivity;
  timer: Timer;
  /** Unreacted Actions waiting over this Member, stacked by kind. */
  pending: { kind: ActionKind; count: number; ids: string[] }[];
}

export type EventView = RawEvent & { id: string };

/** Unreacted Actions to me, grouped by sender and kind. */
export interface InboxGroup {
  from: string;
  fromName: string;
  kind: ActionKind;
  count: number;
  ids: string[];
  latestAt: number;
}

export interface RoomView {
  name: string;
  joinKey: string;
  members: MemberView[];
  /** Every event in the Room, oldest first. */
  events: EventView[];
  inbox: InboxGroup[];
  /** Breaks other Members started themselves that I could join. */
  invitations: { host: string; hostName: string; endsAt: number }[];
  football: { x: number; y: number; by?: string; at?: number; via?: { x: number; y: number }[] };
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function presenceOf(room: RawRoom, uid: string, now: number) {
  const conns = Object.values(room.connections?.[uid] ?? {});
  const latest = conns.reduce<(typeof conns)[number] | undefined>((a, c) => (!a || c.lastActive > a.lastActive ? c : a), undefined);
  const member = room.members[uid];
  const presence: Presence = !latest
    ? "offline"
    : member.manualAway || now - latest.lastActive > AWAY_AFTER
      ? "away"
      : "online";
  return { presence, device: latest?.device, lastSeen: presence === "offline" ? member.lastSeen : undefined };
}

export function roomView(state: RoomState, me: string, now: number): RoomView {
  const room = state.room;
  if (!room) return { name: "", joinKey: "", members: [], events: [], inbox: [], invitations: [], football: FOOTBALL_HOME };
  const events: EventView[] = Object.entries(room.events ?? {})
    .map(([id, e]) => ({ ...e, id }))
    .sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const actions = events.filter((e) => e.type === "action");
  /** The Inbox of `uid`: Actions to them, newest first, capped. */
  const waiting = (uid: string) => {
    const clearedAt = room.members[uid]?.inboxClearedAt ?? 0;
    return actions
      // Actions from someone who has left can't be reacted to, so they drop out.
      .filter((a) => a.to === uid && a.at > clearedAt && now - a.at < EVENT_TTL && !room.events?.[reactionKey(a.id)] && room.members[a.from])
      .reverse()
      .slice(0, INBOX_CAP);
  };
  const members: MemberView[] = Object.entries(room.members ?? {})
    .map(([uid, m]) => {
      const profile = state.profiles[uid];
      const p = presenceOf(room, uid, now);
      const refilledAt = room.mugs?.[uid]?.refilledAt;
      const bottleAt = room.bottles?.[uid]?.refilledAt;
      const timer = deriveTimer(room.timers?.[uid], now);
      return {
        uid,
        name: profile?.name ?? "?",
        character: profile?.character,
        isMe: uid === me,
        desk: Number(m.desk),
        spot: undefined as unknown as DeskSpot,
        ...p,
        manualAway: !!m.manualAway,
        mug: {
          level: refilledAt === undefined ? 0 : clamp01(1 - (now - refilledAt) / MUG_DRAIN),
          cold: p.presence === "offline",
          refilledAt,
          marshmallow: actions.some((a) => a.to === uid && a.kind === "marshmallow" && a.at > (refilledAt ?? 0)),
        },
        bottle: { level: bottleAt === undefined ? 0 : clamp01(1 - (now - bottleAt) / BOTTLE_DRAIN), refilledAt: bottleAt },
        timer,
        activity: timer.phase === "break" ? (room.timers?.[uid]?.activity ?? "couch") : "couch",
        pending: group(waiting(uid), (a) => a.kind).map((g) => ({ kind: g[0].kind, count: g.length, ids: g.map((a) => a.id) })),
      };
    })
    .sort((a, b) => a.desk - b.desk);
  const spots = deskLayout(members.length);
  members.forEach((m, i) => (m.spot = spots[i]));
  const inbox = group(waiting(me), (a) => `${a.from} ${a.kind}`).map((g) => ({
    from: g[0].from,
    fromName: state.profiles[g[0].from]?.name ?? "Someone",
    kind: g[0].kind,
    count: g.length,
    ids: g.map((a) => a.id),
    latestAt: g[0].at,
  }));
  const myTimer = members.find((m) => m.isMe)?.timer;
  // A Break joined from someone else's can't be joined in turn, even after its host has gone.
  const invitations = members
    .filter((m) => !m.isMe && m.timer.phase === "break" && !room.timers?.[m.uid]?.joinedBreakOf && myTimer?.joinedBreakOf !== m.uid)
    .map((m) => ({ host: m.uid, hostName: m.name, endsAt: m.timer.endsAt! }));
  // A joined Break is "with" its host only while the host is still on that same Break.
  for (const m of members) {
    const host = members.find((o) => o.uid === m.timer.joinedBreakOf);
    if (m.timer.joinedBreakOf && (host?.timer.phase !== "break" || host.timer.endsAt !== m.timer.endsAt)) delete m.timer.joinedBreakOf;
  }
  return { name: room.meta.name, joinKey: room.meta.joinKey, members, events, inbox, invitations, football: room.football ?? FOOTBALL_HOME };
}

/** Groups items by key, keeping first-seen order of groups and items. */
function group<T>(items: T[], key: (t: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const t of items) {
    const k = key(t);
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  return [...groups.values()];
}
