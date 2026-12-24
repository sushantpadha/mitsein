// The music's button, a pair of beamed notes: always in the corner of the Room, and in the radio's bubble. This device only.
import { icons } from "./assets";
import { h, svg } from "./dom";
import { trackLabel } from "./radio";
import type { MusicState } from "./sound-policy";
import { sounds } from "./sounds";

/** The button's name, the wide one's words, and the mark drawn with the notes. */
const looks: Record<MusicState, { label: string; words: string; mark?: string }> = {
  off: { label: "Play music", words: "Play", mark: icons.notesStrike },
  loading: { label: "Loading music…", words: "Loading music…", mark: icons.notesDots },
  playing: { label: "Pause music", words: "Pause" },
  failed: { label: "Music didn't load. Try again", words: "Didn't load. Try again", mark: icons.notesFail },
};

export function playButton(wide = false) {
  const press = () => (["playing", "loading"].includes(sounds.state()) ? sounds.pause() : sounds.play());
  const el = h("button", { type: "button", class: `btn small play-music${wide ? " wide" : ""}`, onclick: press });
  function sync() {
    const state = sounds.state(), { label, words, mark } = looks[state];
    const key = `${state} ${sounds.track()}`;
    if (key === el.dataset.key) return;
    el.dataset.key = key;
    const icon = h("i", { class: "notes", "aria-hidden": "true" }, svg(icons.notes), ...(mark ? [svg(mark)] : []));
    el.replaceChildren(icon, ...(wide ? [words] : []));
    for (const s of Object.keys(looks)) el.classList.toggle(s, s === state);
    el.classList.toggle("on", state === "playing" || state === "loading");
    el.setAttribute("aria-label", label);
    el.title = `${label}: ${trackLabel(sounds.track())}`;
  }
  sync();
  const dispose = sounds.onChange(sync);
  return Object.assign(el, { sync, dispose });
}

/** The sound button: ambience, and effects outside a Focus. This device only. */
export function soundButton() {
  const el = h("button", { type: "button", class: "btn small play-sound", onclick: () => sounds.toggleSound() });
  function sync() {
    const on = sounds.soundOn();
    if (String(on) === el.dataset.key) return;
    el.dataset.key = String(on);
    el.replaceChildren(h("i", { class: "notes", "aria-hidden": "true" }, svg(icons.speaker), ...(on ? [] : [svg(icons.notesStrike)])));
    el.classList.toggle("on", on);
    el.classList.toggle("off", !on);
    el.title = on ? "Mute sounds" : "Turn sounds on";
    el.setAttribute("aria-label", el.title);
  }
  sync();
  const dispose = sounds.onChange(sync);
  return Object.assign(el, { sync, dispose });
}
