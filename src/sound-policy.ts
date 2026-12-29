// Pure: which sound plays, how loud and where, from the event and my settings.
import type { Timer } from "./timers";

export const soundIds = ["sip", "eat", "pour", "fill", "actionSent", "actionReceived", "reaction", "kiss", "hug", "kissEnd", "hugEnd", "kick", "whistle", "goal", "cheer", "block", "crash", "focusStart", "focusEnd", "breakStart", "breakEnd", "chat", "join", "leave", "footsteps", "hop", "bonk", "pickup", "revive", "cast", "bite", "reel", "slip", "catch", "splash", "plant", "water", "harvest", "drop", "stir", "ready", "hen", "cow", "sheep", "ball", "henEat", "cowEat", "sheepEat", "egg", "milk", "wool", "farmCalls", "find", "cue", "click", "cushion", "pot", "pageTurn", "partyLofi", "partyOffice", "partyChristmas", "partyBeach", "partyRooftop"] as const;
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
  whistle: "Table Football: whistle",
  goal: "Table Football: goal",
  cheer: "Table Football: full time",
  cue: "Pool: cue strikes",
  click: "Pool and Table Football: ball hits ball",
  cushion: "Pool and Table Football: cushion",
  pot: "Pool: ball potted",
  pageTurn: "Book: page turn",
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
  partyLofi: "Secret: Lofi night",
  partyOffice: "Secret: Punder Meowfflin",
  partyChristmas: "Secret: Christmas",
  partyBeach: "Secret: Beach",
  partyRooftop: "Secret: Rooftop",
};
/** What the tome's secret sounds like in each theme. */
export const partySounds = { lofi: "partyLofi", office: "partyOffice", christmas: "partyChristmas", beach: "partyBeach", rooftop: "partyRooftop", eclipse: "partyLofi" } as const;

export const groups = ["effects", "music", "ambience"] as const;
export type SoundGroup = (typeof groups)[number];
/** Every sound effect is in the Effects group; Music is the audio files in `sounds.ts`. */
export const groupOf = (_: SoundId): SoundGroup => "effects";

export const DEFAULT_VOLUME = 0.3;

export interface SoundSettings {
  groups: Record<SoundGroup, boolean>;
  /** Per-channel volume, 0..1. */
  groupVolumes: Record<SoundGroup, number>;
  /** Effects switched off one by one. */
  off: SoundId[];
}
export const groupVolume = (s: SoundSettings, g: SoundGroup): number => Math.max(0, Math.min(1, s.groupVolumes[g] ?? DEFAULT_VOLUME));
export const defaultSettings = (): SoundSettings => ({
  groups: { effects: true, music: true, ambience: true },
  groupVolumes: { effects: DEFAULT_VOLUME, music: DEFAULT_VOLUME, ambience: DEFAULT_VOLUME },
  off: [],
});

/**
 * Whether the music plays on this device: its toggle is on, the volume is up, and it has a reason to. `wanted` is the
 * play/pause button's last press: play brings it on at any time, pause silences it. Until a press (null), it plays by
 * itself in my Focus or on my Radio Break. `sounds.focus` clears the press whenever my Focus starts or ends.
 */
export const musicPlays = (s: SoundSettings, myFocus: boolean, radio = false, wanted: boolean | null = null) =>
  (wanted ?? (myFocus || radio)) && s.groups.music && groupVolume(s, "music") > 0;

export type MusicState = "off" | "loading" | "playing" | "failed";
/**
 * What the music button shows. `on` is musicPlays, `sounding` that the track is heard now, `failed` that it
 * didn't load, and `blocked` that the browser wants a tap before it will play.
 */
export const musicState = (on: boolean, music: { sounding: boolean; failed: boolean; blocked: boolean }): MusicState =>
  !on ? "off" : music.failed ? "failed" : music.sounding ? "playing" : music.blocked ? "off" : "loading";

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

/** `quiet`: the sound button is off. It leaves my timer's chimes alone. */
export function soundPolicy(e: SoundEvent, s: SoundSettings, quiet = false): Playback {
  const mine = e.by === e.me;
  const g = groupOf(e.sound);
  const vol = groupVolume(s, g);
  if (!e.visible || !s.groups[g] || s.off.includes(e.sound) || vol <= 0) return SILENT;
  if (mine && e.viaMeTab) return SILENT;
  if (quiet && !timerSounds.includes(e.sound)) return SILENT;
  // In a Focus, only my own timer ringing gets through.
  if (e.myFocus && !(mine && timerSounds.includes(e.sound))) return SILENT;
  const pan = mine ? 0 : Math.max(-1, Math.min(1, (e.at ?? 0.5) * 2 - 1)) * MAX_PAN;
  return { play: true, volume: vol * (mine ? 1 : OTHERS_GAIN) * (e.soft ? SOFT_GAIN : 1), pan };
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
