// The music's play/pause button: always in the corner of the Room, and in the radio's bubble. This device only.
import { h } from "./dom";
import { trackLabel } from "./radio";
import { sounds } from "./sounds";

export function playButton(wide = false) {
  const el = h("button", { type: "button", class: `btn small play-music${wide ? " wide" : ""}`, onclick: () => (sounds.playing() ? sounds.pause() : sounds.play()) });
  function sync() {
    const on = sounds.playing(), does = on ? "Pause music" : "Play music";
    const key = `${on} ${sounds.track()}`;
    if (key === el.dataset.key) return;
    el.dataset.key = key;
    const icon = h("i", { class: on ? "icon-pause" : "icon-play", "aria-hidden": "true" });
    el.replaceChildren(icon, ...(wide ? [on ? "Pause" : "Play"] : []));
    el.classList.toggle("on", on);
    el.setAttribute("aria-label", does);
    el.title = `${does}: ${trackLabel(sounds.track())}`;
  }
  sync();
  const dispose = sounds.onChange(sync);
  return Object.assign(el, { sync, dispose });
}
