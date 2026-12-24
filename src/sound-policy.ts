// Pure: which sound plays, how loud and where, from the event and my settings.
import type { Weather } from "./content/weather";
import type { Timer } from "./timers";

export const soundIds = ["sip", "eat", "pour", "fill", "actionSent", "actionReceived", "reaction", "kiss", "hug", "kissEnd", "hugEnd", "kick", "whistle", "goal", "save", "miss", "cheer", "block", "crash", "focusStart", "focusEnd", "breakStart", "breakEnd", "chat", "join", "leave", "footsteps", "hop", "bonk", "pickup", "revive", "cast", "bite", "reel", "slip", "catch", "splash", "plant", "water", "harvest", "drop", "stir", "ready", "hen", "cow", "sheep", "ball", "henEat", "cowEat", "sheepEat", "egg", "milk", "wool", "farmCalls", "find", "weather"] as const;
export type SoundId = (typeof soundIds)[number];
export const soundLabels: Record<SoundId, string> = {
  sip: "Sip",
  eat: "Bite of a Dish",
  pour: "Pour",
  fill: "Bottle fill",
  actionSent: "Action sent",
  actionReceived: "Action received",
  reaction: "Reaction",
  kiss: "Kiss",
  hug: "Hug",
  kissEnd: "Kiss: end",
  hugEnd: "Hug: end",
  kick: "Football kick",
  whistle: "Shootout: whistle",
  goal: "Shootout: goal",
  save: "Shootout: save",
  miss: "Shootout: over the bar",
  cheer: "Shootout: full time",
  block: "Tower block pulled",
  crash: "Tower falls",
  focusStart: "Focus start",
  focusEnd: "Focus end",
  breakStart: "Break start",
  breakEnd: "Break end",
  chat: "New message",
  join: "Member joins",
  leave: "Member leaves",
  footsteps: "Footsteps",
  hop: "Desk Hop: hop",
  bonk: "Desk Hop: knocked",
  pickup: "Desk Hop: pickup",
  revive: "Desk Hop: revive",
  cast: "Fishing: cast",
  bite: "Fishing: a bite",
  reel: "Fishing: a good pull",
  slip: "Fishing: a missed pull",
  catch: "Fishing: catch",
  splash: "Fishing: splash",
  plant: "Garden: plant",
  water: "Garden: water",
  harvest: "Garden: harvest",
  drop: "Cooking: into the pot",
  stir: "Cooking: stir",
  ready: "Cooking: Dish ready",
  hen: "Farm: hen",
  cow: "Farm: cow",
  sheep: "Farm: sheep",
  ball: "Farm: ball",
  henEat: "Farm: hen eating",
  cowEat: "Farm: cow eating",
  sheepEat: "Farm: sheep eating",
  egg: "Farm: egg",
  milk: "Farm: milk",
  wool: "Farm: wool",
  farmCalls: "Farm: now and then a call",
  find: "New in the Collection",
  weather: "Rain and wind outside",
};

export const groups = ["effects", "music", "ambient"] as const;
export type SoundGroup = (typeof groups)[number];
/** Every sound effect is in the Effects group; Music and Ambient are the audio files in `sounds.ts`. */
export const groupOf = (_: SoundId): SoundGroup => "effects";

export interface SoundSettings {
  /** Master volume, 0..1. */
  volume: number;
  groups: Record<SoundGroup, boolean>;
  /** Effects switched off one by one. */
  off: SoundId[];
}
export const defaultSettings = (): SoundSettings => ({ volume: 0.3, groups: { effects: true, music: true, ambient: true }, off: [] });

/**
 * Whether a bed plays on this device: its toggle is on, the volume is up, and it has a reason to. `wanted` is the play/pause
 * button's last press: play brings the music on at any time, pause silences both beds. Until a press (null), music plays by
 * itself in my Focus or on my Radio Break. The ambient loop only ever plays in my Focus.
 */
export const bedPlays = (group: "music" | "ambient", s: SoundSettings, myFocus: boolean, radio = false, wanted: boolean | null = null) =>
  (group === "music" ? (wanted ?? (myFocus || radio)) : myFocus && wanted !== false) && s.groups[group] && s.volume > 0;

export type MusicState = "off" | "loading" | "playing" | "failed";
/**
 * What the music button shows. `on` is bedPlays for music, `sounding` that the track is heard now, `failed` that it
 * didn't load, and `blocked` that the browser wants a tap before it will play.
 */
export const musicState = (on: boolean, music: { sounding: boolean; failed: boolean; blocked: boolean }): MusicState =>
  !on ? "off" : music.failed ? "failed" : music.sounding ? "playing" : music.blocked ? "off" : "loading";

/** The weather you can hear, by its loop in public/audio; snow and the rest are silent. */
const weatherLoops: Partial<Record<Weather, "rain" | "wind">> = { rain: "rain", wind: "wind" };
/** How loud the weather is under the master volume. */
export const WEATHER_GAIN = 0.35;

/** The loop for the weather outside, if it may be heard now: an effect, silent in my Focus and while hidden. */
export function weatherSound(weather: Weather | null, s: SoundSettings, myFocus: boolean, visible: boolean) {
  const loop = weather && weatherLoops[weather];
  if (!loop || myFocus || !visible || !s.groups.effects || s.off.includes("weather") || s.volume <= 0) return null;
  return { loop, volume: Math.min(1, s.volume) * WEATHER_GAIN };
}

/** How much quieter other Members are. */
export const OTHERS_GAIN = 0.5;
/** How far a sound pans at the Room's edge. */
export const MAX_PAN = 0.8;
/** How much quieter a `soft` sound is: footsteps on the grass. */
export const SOFT_GAIN = 0.5;

export interface SoundEvent {
  sound: SoundId;
  /** Who caused it. */
  by: string;
  me: string;
  /** Where it happened across the Room, 0 (left) to 1 (right). */
  at?: number;
  /** I caused it from the Me tab's own drink buttons. */
  viaMeTab?: boolean;
  /** My own Focus is running. */
  myFocus: boolean;
  /** The tab (or Pop out window) is showing. */
  visible: boolean;
  /** Muffled: see SOFT_GAIN. */
  soft?: boolean;
  /** A frequency multiplier: young animals call higher. */
  pitch?: number;
  /** The recipe to play, while `sound` decides the switch. */
  as?: SoundId;
}

export interface Playback {
  play: boolean;
  volume: number;
  pan: number;
}
const SILENT: Playback = { play: false, volume: 0, pan: 0 };
const timerSounds: SoundId[] = ["focusStart", "focusEnd", "breakStart", "breakEnd"];

export function soundPolicy(e: SoundEvent, s: SoundSettings): Playback {
  const mine = e.by === e.me;
  if (!e.visible || !s.groups[groupOf(e.sound)] || s.off.includes(e.sound) || s.volume <= 0) return SILENT;
  if (mine && e.viaMeTab) return SILENT;
  // In a Focus, only my own timer ringing gets through.
  if (e.myFocus && !(mine && timerSounds.includes(e.sound))) return SILENT;
  const pan = mine ? 0 : Math.max(-1, Math.min(1, (e.at ?? 0.5) * 2 - 1)) * MAX_PAN;
  return { play: true, volume: Math.min(1, s.volume) * (mine ? 1 : OTHERS_GAIN) * (e.soft ? SOFT_GAIN : 1), pan };
}

/** The sound for a Member's timer going from `prev` to `next` at `now`, if any. */
export function timerSound(prev: Timer, next: Timer, now: number): SoundId | null {
  if (prev.phase === next.phase) {
    // Same phase with a later end: restarted.
    const restarted = next.phase !== "none" && prev.endsAt !== undefined && next.endsAt !== undefined && next.endsAt > prev.endsAt;
    return restarted ? (next.phase === "focus" ? "focusStart" : "breakStart") : null;
  }
  if (next.phase === "focus") return "focusStart";
  if (next.phase === "break") return prev.phase === "focus" && prev.endsAt !== undefined && now >= prev.endsAt ? "focusEnd" : "breakStart";
  return prev.phase === "focus" ? "focusEnd" : "breakEnd";
}
