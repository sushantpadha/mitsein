// Pure functions: raw Room state + who I am + `now` -> what the UI shows.
import { deskLayout, type DeskSpot } from "./desk-layout";
import type { Character, RoomState } from "./room-client";

export interface MemberView {
  uid: string;
  name: string;
  character: Character;
  isMe: boolean;
  desk: number;
  /** Where this Member's Desk and Character sit for the current Member count. */
  spot: DeskSpot;
}

export interface RoomView {
  name: string;
  joinKey: string;
  members: MemberView[];
}

export function roomView(state: RoomState, me: string, _now: number): RoomView {
  const room = state.room;
  if (!room) return { name: "", joinKey: "", members: [] };
  const members = Object.entries(room.members ?? {})
    .map(([uid, m]) => {
      const profile = state.profiles[uid];
      return { uid, name: profile?.name ?? "?", character: profile?.character, isMe: uid === me, desk: Number(m.desk) };
    })
    .sort((a, b) => a.desk - b.desk) as MemberView[];
  const spots = deskLayout(members.length);
  members.forEach((m, i) => (m.spot = spots[i]));
  return { name: room.meta.name, joinKey: room.meta.joinKey, members };
}
