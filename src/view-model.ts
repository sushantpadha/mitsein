// Pure functions: raw Room state + who I am + `now` -> what the UI shows.
import { deskLayout, type DeskSpot } from "./desk-layout";
import type { Character, Device, RawRoom, RoomState } from "./room-client";

export const AWAY_AFTER = 5 * 60_000;
export const MUG_DRAIN = 60 * 60_000;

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
  mug: { level: number; cold: boolean; refilledAt?: number };
}

export interface RoomView {
  name: string;
  joinKey: string;
  members: MemberView[];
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
  if (!room) return { name: "", joinKey: "", members: [] };
  const members: MemberView[] = Object.entries(room.members ?? {})
    .map(([uid, m]) => {
      const profile = state.profiles[uid];
      const p = presenceOf(room, uid, now);
      const refilledAt = room.mugs?.[uid]?.refilledAt;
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
        },
      };
    })
    .sort((a, b) => a.desk - b.desk);
  const spots = deskLayout(members.length);
  members.forEach((m, i) => (m.spot = spots[i]));
  return { name: room.meta.name, joinKey: room.meta.joinKey, members };
}
