// The only module that talks to Firebase about Rooms.
import type { Auth } from "firebase/auth";
import {
  get,
  set,
  onValue,
  push,
  ref,
  serverTimestamp,
  update,
  type Database,
} from "firebase/database";

export type Base = "cat" | "dog" | "octopus";
export interface Character {
  base: Base;
  tint: string;
  head: string;
  face: string;
  neck: string;
}
export interface Profile {
  name: string;
  character: Character;
  rooms?: Record<string, true>;
}
export interface RawMember {
  desk: string;
  joinedAt: number;
}
export interface RawRoom {
  meta: { name: string; createdAt: number; joinKey: string };
  desks: Record<string, string> | string[];
  members: Record<string, RawMember>;
}
/** Everything a Member's client streams about one Room. */
export interface RoomState {
  room: RawRoom | null;
  profiles: Record<string, Profile>;
}

export const defaultCharacter: Character = { base: "cat", tint: "#f2c48d", head: "", face: "", neck: "" };

/** Per-Member branches of a Room, cleared when a Member leaves. */
const memberParts = ["members"];

export type RoomErrorCode = "full" | "invalid-link" | "already-member";
export class RoomError extends Error {
  constructor(
    readonly code: RoomErrorCode,
    readonly roomId?: string,
  ) {
    super(code);
  }
}

function newJoinKey() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => abc[b % abc.length]).join("");
}

export type RoomClient = ReturnType<typeof roomClient>;

export function roomClient(auth: Auth, db: Database) {
  const uid = () => {
    const u = auth.currentUser;
    if (!u) throw new Error("not signed in");
    return u.uid;
  };
  const r = (path: string) => (path ? ref(db, path) : ref(db));

  return {
    /** Creates the profile on first sign-in. */
    async ensureProfile() {
      const me = uid();
      const snap = await get(r(`profiles/${me}/name`));
      if (snap.exists()) return;
      const u = auth.currentUser!;
      const name = (u.displayName || u.email?.split("@")[0] || "Someone").slice(0, 60);
      await update(r(`profiles/${me}`), { name, character: defaultCharacter });
    },

    async createRoom(name: string) {
      const me = uid();
      const roomId = push(r("rooms")).key!;
      const joinKey = newJoinKey();
      await update(r(""), {
        [`rooms/${roomId}`]: {
          meta: { name, createdAt: serverTimestamp(), joinKey },
          desks: { 0: me },
          members: { [me]: { desk: "0", joinedAt: serverTimestamp(), joinKey } },
        },
        [`joinKeys/${joinKey}`]: roomId,
        [`profiles/${me}/rooms/${roomId}`]: true,
      });
      return { roomId, joinKey };
    },

    /** Resolves to the roomId, or rejects with a RoomError. */
    async joinRoom(joinKey: string): Promise<string> {
      const me = uid();
      const roomId: string | null = (await get(r(`joinKeys/${joinKey}`))).val();
      if (!roomId) throw new RoomError("invalid-link");
      if ((await get(r(`rooms/${roomId}/members/${me}`))).exists()) throw new RoomError("already-member", roomId);
      // Non-Members can't see which Desks are free, so try each; the rules
      // only let a Desk be claimed while it is empty.
      for (let desk = 0; desk < 4; desk++) {
        try {
          await update(r(""), {
            [`rooms/${roomId}/desks/${desk}`]: me,
            [`rooms/${roomId}/members/${me}`]: { desk: String(desk), joinedAt: serverTimestamp(), joinKey },
            [`profiles/${me}/rooms/${roomId}`]: true,
          });
          return roomId;
        } catch (e) {
          if (!/permission/i.test(String(e))) throw e;
        }
      }
      throw new RoomError("full", roomId);
    },

    async listMyRooms() {
      const ids = Object.keys((await get(r(`profiles/${uid()}/rooms`))).val() ?? {});
      const rooms = await Promise.all(
        ids.map(async (roomId) => {
          try {
            const name: string | null = (await get(r(`rooms/${roomId}/meta/name`))).val();
            return name === null ? null : { roomId, name };
          } catch {
            return null;
          }
        }),
      );
      return rooms.filter((x) => x !== null);
    },

    async setCharacter(character: Character) {
      await set(r(`profiles/${uid()}/character`), character);
    },

    async renameRoom(roomId: string, name: string) {
      await set(r(`rooms/${roomId}/meta/name`), name);
    },

    /** Replaces the share link; the old one stops working. Returns the new joinKey. */
    async resetLink(roomId: string) {
      const old: string = (await get(r(`rooms/${roomId}/meta/joinKey`))).val();
      const joinKey = newJoinKey();
      await update(r(""), {
        [`rooms/${roomId}/meta/joinKey`]: joinKey,
        [`joinKeys/${joinKey}`]: roomId,
        [`joinKeys/${old}`]: null,
      });
      return joinKey;
    },

    /** Leaves the Room, freeing my Desk. The last Member out deletes the Room. */
    async leaveRoom(roomId: string) {
      const me = uid();
      const room: RawRoom | null = (await get(r(`rooms/${roomId}`))).val();
      const changes: Record<string, null> = { [`profiles/${me}/rooms/${roomId}`]: null };
      const mine = room?.members?.[me];
      if (room && mine) {
        // ponytail: two last Members leaving at the same instant can strand an empty Room; fine at this scale.
        if (Object.keys(room.members).length === 1) {
          changes[`rooms/${roomId}`] = null;
          changes[`joinKeys/${room.meta.joinKey}`] = null;
        } else {
          for (const part of memberParts) changes[`rooms/${roomId}/${part}/${me}`] = null;
          changes[`rooms/${roomId}/desks/${mine.desk}`] = null;
        }
      }
      await update(r(""), changes);
    },

    /** Streams the raw Room state plus every Member's profile. Returns unsubscribe. */
    subscribe(roomId: string, onState: (s: RoomState) => void, onError: (e: Error) => void = () => {}) {
      const state: RoomState = { room: null, profiles: {} };
      const profileSubs = new Map<string, () => void>();
      let loaded = false;
      const emit = () => {
        const uids = Object.keys(state.room?.members ?? {});
        if (loaded && uids.every((u) => u in state.profiles)) onState({ ...state });
      };
      const stopRoom = onValue(
        r(`rooms/${roomId}`),
        (snap) => {
          loaded = true;
          state.room = snap.val();
          const uids = Object.keys(state.room?.members ?? {});
          for (const u of uids) {
            if (profileSubs.has(u)) continue;
            profileSubs.set(
              u,
              onValue(r(`profiles/${u}`), (p) => {
                state.profiles = { ...state.profiles, [u]: p.val() ?? { name: "?", character: defaultCharacter } };
                emit();
              }),
            );
          }
          emit();
        },
        onError,
      );
      return () => {
        stopRoom();
        for (const stop of profileSubs.values()) stop();
      };
    },
  };
}
