// Pure functions: raw Room state + who I am + `now` -> what the UI shows.
import type { Character, RoomState } from "./room-client";

export interface MemberView {
  uid: string;
  name: string;
  character: Character;
  isMe: boolean;
  desk: number;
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
  return { name: room.meta.name, joinKey: room.meta.joinKey, members };
}
