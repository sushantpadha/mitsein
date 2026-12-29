// Media keys (keyboard, headset, lock screen) for Mitsein's own music. In a Spotify Jam we claim nothing, so the keys
// go to Spotify.

export interface MediaActions {
  play(): void;
  pause(): void;
  /** The next track, or the one before. */
  step(by: 1 | -1): void;
}

/** What Mitsein's music is doing; null when it mustn't hold the keys (a Jam, or the Room has closed). */
export type MediaNow = { title: string; playing: boolean } | null;

export function mediaKeys(actions: MediaActions, session: MediaSession | undefined = globalThis.navigator?.mediaSession) {
  let shown = "";
  /** Music has played, so there is something for the play key to resume. */
  let started = false;
  const handle = (on: boolean) => {
    const handlers = { play: actions.play, pause: actions.pause, nexttrack: () => actions.step(1), previoustrack: () => actions.step(-1) };
    for (const [name, run] of Object.entries(handlers))
      try {
        session!.setActionHandler(name as MediaSessionAction, on ? run : null);
      } catch {} // a browser without this action
  };
  return (now: MediaNow) => {
    if (!session) return;
    if (now?.playing) started = true;
    if (!now) started = false;
    const next = now && started ? JSON.stringify(now) : "";
    if (next === shown) return;
    shown = next;
    handle(!!next);
    session.playbackState = !next ? "none" : now!.playing ? "playing" : "paused";
    session.metadata = next && typeof MediaMetadata !== "undefined" ? new MediaMetadata({ title: now!.title, artist: "Mitsein" }) : null;
  };
}
