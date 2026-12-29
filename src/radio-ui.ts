// Radio popups, Spotify Jams drawer, and the header Jam chip (#181).
import { icons } from "./assets";
import { client } from "./client";
import { h, svg } from "./dom";
import { jamUrl, MAX_JAMS, type JamEntry } from "./jam";
import type { Panel } from "./panels";
import { playButton } from "./play-button";
import type { Popup, Popups } from "./popup";
import { radioFor, trackLabel, tracks } from "./radio";
import { sounds } from "./sounds";
import type { Timer } from "./timers";
import type { RoomView } from "./view-model";

export interface RadioUIOpts {
  roomId: string;
  view: () => RoomView | null;
  target: () => HTMLElement;
  popups: Pick<Popups, "bubble">;
  onPopup: (popup: Popup, phase: Timer["phase"]) => void;
  radioEl: () => Element | null;
}

/** Expandable Spotify Jams drawer inside the radio popover (#181). Up to 4 Jams, Spotify origins only. */
export function createJamsPanel(roomId: string, startOpen = false, onChange?: () => void): Panel {
  let jams: JamEntry[] = [];
  let lastKey = "";
  const drawer = h("div", { class: "radio-jams", hidden: !startOpen });
  const msg = h("p", { class: "muted jam-msg", role: "status" });
  const say = (t: string) => {
    msg.textContent = t;
    setTimeout(() => msg.textContent === t && (msg.textContent = ""), 2500);
  };
  const labelText = () => `Spotify Jams (${jams.length}/${MAX_JAMS}) ${drawer.hidden ? "▸" : "▾"}`;
  const arrow = h(
    "button",
    {
      type: "button",
      class: "btn small jam-toggle",
      "aria-expanded": String(startOpen),
      onclick: () => {
        drawer.hidden = !drawer.hidden;
        arrow.setAttribute("aria-expanded", String(!drawer.hidden));
        arrow.textContent = labelText();
      },
    },
    labelText(),
  );
  const list = h("div", { class: "jam-list" });
  const labelIn = h("input", { class: "input", maxLength: 40, placeholder: "Name (optional)", "aria-label": "Jam name" });
  const urlIn = h("input", { class: "input", type: "url", maxLength: 500, placeholder: "https://open.spotify.com/...", "aria-label": "Spotify Jam link" });
  const addForm = h(
    "form",
    {
      class: "jam-form",
      onsubmit: async (e: Event) => {
        e.preventDefault();
        const url = urlIn.value.trim();
        if (!jamUrl(url)) return say("Use an https://open.spotify.com or spotify.link URL.");
        await client.addJam(roomId, { label: labelIn.value, url }).then(
          (slot) => {
            if (slot === null) return say("Max 4 Jams.");
            labelIn.value = "";
            urlIn.value = "";
            say("Jam added.");
          },
          () => say("Couldn't save Jam."),
        );
      },
    },
    labelIn,
    urlIn,
    h("button", { class: "btn small", type: "submit" }, "Add"),
  );
  const leaveAll = h(
    "button",
    {
      type: "button",
      class: "btn small",
      hidden: !sounds.activeJam(),
      onclick: () => {
        sounds.leaveJam();
        onChange?.();
        fill();
        say("Left Jam. Audio restored.");
      },
    },
    "Leave Jam & restore audio",
  );
  const fill = () => {
    const curActive = sounds.activeJam();
    arrow.textContent = labelText();
    const key = JSON.stringify([jams, curActive]);
    if (key === lastKey) return;
    lastKey = key;
    list.replaceChildren(
      ...jams.map((j) => {
        const isOn = curActive === j.url;
        return h(
          "div",
          { class: `jam-row${isOn ? " on" : ""}` },
          h("span", { class: "jam-name", title: j.url }, j.label),
          h(
            "button",
            {
              type: "button",
              class: `btn small${isOn ? "" : " primary"}`,
              onclick: () => {
                if (isOn) {
                  sounds.leaveJam();
                  say("Left Jam. Audio restored.");
                } else {
                  window.open(j.url, "_blank", "noopener,noreferrer");
                  sounds.enterJam(j.url);
                  say("In Jam. Game audio muted.");
                }
                onChange?.();
                fill();
              },
            },
            isOn ? "Leave" : curActive ? "Switch" : "Join",
          ),
          h(
            "button",
            {
              type: "button",
              class: "btn small icon-only",
              "aria-label": `Remove ${j.label}`,
              title: `Remove ${j.label}`,
              onclick: () => {
                if (sounds.activeJam() === j.url) sounds.leaveJam();
                void client.setJam(roomId, j.slot, null).then(() => (say("Removed."), onChange?.(), fill()), () => say("Couldn't remove."));
              },
            },
            svg(icons.close),
          ),
        );
      }),
    );
    addForm.hidden = jams.length >= MAX_JAMS;
    leaveAll.hidden = !curActive;
  };
  drawer.append(list, addForm, leaveAll, msg);
  fill();
  return {
    el: h("div", { class: "radio-jams-wrap" }, arrow, drawer, h("hr", { class: "set-sep" })),
    update(v: RoomView) {
      jams = v.jams;
      fill();
    },
  };
}

export function createRadioUI({ roomId, view, target, popups, onPopup, radioEl }: RadioUIOpts) {
  // Floating eighth-note chip shown while subscribed to a Spotify Jam (#181); clicking reopens Jams.
  const jamChip = h(
    "button",
    { type: "button", class: "btn small jam-chip", "aria-label": "Spotify Jam active — reopen Jams", title: "In Spotify Jam (click to switch or leave)", hidden: true, onclick: () => popRadio(true) },
    h("span", { class: "jam-note", "aria-hidden": "true" }, svg(icons.notes)),
  );
  const syncJamChip = () => {
    const on = !!sounds.activeJam();
    jamChip.hidden = !on;
    radioEl()?.classList.toggle("spotify-on", on);
  };
  let openJamsPanel: Panel | undefined;
  const makeJams = (startOpen: boolean) => {
    const p = createJamsPanel(roomId, startOpen, syncJamChip);
    const v = view();
    if (v) p.update(v);
    openJamsPanel = p;
    return p;
  };

  /**
   * Pops the music tracks beside the radio, with play/pause, next track and Spotify Jams (#181). On a Break it tunes me
   * in, and a pick plays for everyone listening; otherwise it is only for me, and with no timer it offers a Break together.
   */
  function popRadio(openJams = false) {
    const v = view();
    const mine = v?.members.find((m) => m.isMe);
    if (!mine) return;
    if (mine.timer.phase !== "break") return popMyMusic(mine.timer.phase, openJams);
    const hearing = radioFor(mine, v!.radio);
    if (!hearing) sounds.play();
    if (!hearing) client.setBreakActivity(roomId, "radio").catch((e) => console.warn("Radio:", e));
    const now = hearing?.track ?? 0;
    const control = playButton(true);
    const jams = makeJams(openJams);
    const nextBtn = h(
      "button",
      {
        type: "button",
        class: "btn small",
        onclick: () => {
          const next = (now + 1) % tracks.length;
          popup.close();
          sounds.play();
          (hearing ? Promise.resolve() : client.setBreakActivity(roomId, "radio")).then(() => client.setRadio(roomId, next)).catch((e) => console.warn("Radio:", e));
        },
      },
      "Next track",
    );
    const play = (t: number) => () => {
      popup.close();
      sounds.play();
      if (t === now) return;
      (hearing ? Promise.resolve() : client.setBreakActivity(roomId, "radio")).then(() => client.setRadio(roomId, t)).catch((e) => console.warn("Radio:", e));
    };
    const content = h(
      "div",
      { class: "popup-list" },
      jams.el,
      h("div", { class: "row radio-controls" }, control, nextBtn),
      ...tracks.map((_, t) => trackButton(t, t === now, play(t))),
    );
    const popup = popups.bubble({
      target: target(),
      label: "Choose a track",
      content,
      focus: content.querySelector<HTMLElement>(".now"),
      onclose: () => {
        control.dispose();
        if (openJamsPanel === jams) openJamsPanel = undefined;
      },
    });
    onPopup(popup, "break");
  }
  const trackButton = (t: number, now: boolean, onclick: () => void) =>
    h("button", { class: `btn small radio-track${now ? " now" : ""}`, "aria-pressed": String(now), onclick }, `${now ? "♪ " : ""}${trackLabel(t)}`);
  function popMyMusic(phase: Timer["phase"], openJams = false) {
    const now = sounds.track(), control = playButton(true);
    const jams = makeJams(openJams);
    const nextBtn = h("button", { type: "button", class: "btn small", onclick: () => (popup.close(), sounds.play((now + 1) % tracks.length), popMyMusic(phase)) }, "Next track");
    const content = h(
      "div",
      { class: "popup-list" },
      jams.el,
      h("div", { class: "row radio-controls" }, control, nextBtn),
      ...tracks.map((_, t) => trackButton(t, t === now, () => (popup.close(), sounds.play(t)))),
      phase === "none"
        ? h("button", { class: "btn small", onclick: () => (popup.close(), sounds.play(), client.startBreak(roomId, "radio").catch((e) => console.warn("Radio:", e))) }, "Listen together on a Break")
        : null,
    );
    const popup = popups.bubble({
      target: target(),
      label: "Music",
      content,
      onclose: () => {
        control.dispose();
        if (openJamsPanel === jams) openJamsPanel = undefined;
      },
    });
    onPopup(popup, phase);
  }

  return {
    jamChip,
    syncJamChip,
    popRadio,
    update(v: RoomView) {
      openJamsPanel?.update(v);
    },
  };
}
