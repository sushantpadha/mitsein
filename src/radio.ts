// The Radio Break Activity: everyone on one Break who listens hears the same Lofi track. Pure.
import type { Timer, BreakActivity } from "./timers";

/** The Lofi tracks in public/audio, in play order. */
export const tracks = ["lofi-1-late-tea", "lofi-2-window-seat", "lofi-3-slow-lamp", "lofi-4-paper-planes", "lofi-5-last-train"] as const;
export const RADIO_TRACKS = tracks.length;
/** "Late tea", from "lofi-1-late-tea". */
export const trackLabel = (track: number) => {
  const words = tracks[track].split("-").slice(2).join(" ");
  return words[0].toUpperCase() + words.slice(1);
};

/** The Room's radio: the last pick, for the Break ending at `endsAt`. */
export interface RawRadio {
  track: number;
  by: string;
  at: number;
  endsAt: number;
}

/** What I hear: null when I'm not on a Radio Break; the Room's pick if it is for my Break; else the first track. */
export function radioFor(me: { timer: Timer; activity: BreakActivity }, radio: RawRadio | undefined): { track: number; at?: number } | null {
  if (me.timer.phase !== "break" || me.activity !== "radio") return null;
  return radio && radio.endsAt === me.timer.endsAt ? { track: radio.track, at: radio.at } : { track: 0 };
}

export const nextRadioTrack = (track: number) => (track + 1) % RADIO_TRACKS;
