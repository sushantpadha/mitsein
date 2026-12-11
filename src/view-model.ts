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
/** The most Actions in one Bundle; the next one of that sender and kind starts a new Bundle. */
export const BUNDLE_SIZE = 25;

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
  /** Unreacted Actions waiting over this Member, as Bundles. */
  pending: Bundle[];
}

export type EventView = RawEvent & { id: string };

/** Up to BUNDLE_SIZE unreacted Actions of one kind from one sender. A Reaction covers one Bundle. */
export interface Bundle {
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
  /** My Bundles, newest first. */
  inbox: Bundle[];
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
  /** The Inbox of `uid`: unreacted Actions to them in Bundles, newest first. Only the 7-day expiry limits it. */
  const waiting = (uid: string): Bundle[] => {
    const clearedAt = room.members[uid]?.inboxClearedAt ?? 0;
    const open = new Map<string, EventView[]>();
    const bundles: EventView[][] = [];
    for (const a of actions) {
      // Actions from someone who has left can't be reacted to, so they drop out.
      if (a.to !== uid || a.at <= clearedAt || now - a.at >= EVENT_TTL || room.events?.[reactionKey(a.id)] || !room.members[a.from]) continue;
      const key = `${a.from} ${a.kind}`;
      let b = open.get(key);
      if (!b || b.length === BUNDLE_SIZE) {
        open.set(key, (b = []));
        bundles.push(b);
      }
      b.push(a);
    }
    // Reversed first so that, on equal times, the newer Bundle still comes first.
    return bundles
      .reverse()
      .map((b) => ({ from: b[0].from, fromName: state.profiles[b[0].from]?.name ?? "Someone", kind: b[0].kind as ActionKind, count: b.length, ids: b.map((a) => a.id), latestAt: b[b.length - 1].at }))
      .sort((x, y) => y.latestAt - x.latestAt);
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
        pending: waiting(uid),
      };
    })
    .sort((a, b) => a.desk - b.desk);
  const spots = deskLayout(members.length);
  members.forEach((m, i) => (m.spot = spots[i]));
  const inbox = waiting(me);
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

