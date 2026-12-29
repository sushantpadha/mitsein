// Modal sheet holding personal settings and shared Room settings.
import { icons } from "./assets";
import { closeTop, onBack, OVER } from "./back";
import { h, svg } from "./dom";

export interface SettingsSheetOpts {
  myEl: HTMLElement;
  roomEl: HTMLElement;
  fallbackFocus: () => HTMLElement;
  onOpen: () => void;
}

export function createSettingsSheet({ myEl, roomEl, fallbackFocus, onOpen }: SettingsSheetOpts) {
  const sheetTitle = h("h2", {}, "Settings");
  // Both stay attached, so each keeps listening (the sound bars follow the Room's buttons) while the other shows.
  const myPage = h("div", {}, myEl);
  const roomPage = h("div", { hidden: true }, roomEl);
  const sheetBody = h("div", { class: "sheet-body" }, myPage, roomPage);
  // Escape closes the Wardrobe before the sheet under it, wherever the focus is.
  const el = h(
    "div",
    { class: "sheet", role: "dialog", "aria-modal": "true", "aria-label": "Settings", hidden: true, onkeydown: (e: KeyboardEvent) => e.key === "Escape" && (e.preventDefault(), closeTop() || close()) },
    h("div", { class: "sheet-backdrop", onclick: () => close() }),
    h(
      "div",
      { class: "sheet-card frame" },
      h("div", { class: "sheet-head" }, sheetTitle, h("button", { class: "btn small icon-only", "aria-label": "Close settings", onclick: () => close() }, svg(icons.close))),
      sheetBody,
    ),
  );
  let offSheet = () => {};
  let sheetReturn: HTMLElement | null = null;
  function open(which: "me" | "room" = "me") {
    onOpen();
    sheetReturn = el.ownerDocument.activeElement as HTMLElement | null;
    sheetTitle.textContent = which === "room" ? "Room settings" : "Your settings";
    el.setAttribute("aria-label", sheetTitle.textContent);
    myPage.hidden = which === "room";
    roomPage.hidden = which !== "room";
    if (el.hidden) offSheet = onBack(close, OVER.sheet);
    el.hidden = false;
    (el.querySelector(".sheet-head button") as HTMLElement).focus();
  }
  function close() {
    if (el.hidden) return;
    offSheet();
    el.hidden = true;
    (sheetReturn?.isConnected ? sheetReturn : fallbackFocus()).focus();
  }
  return {
    el,
    open,
    close,
    isOpen: () => !el.hidden,
    dispose: () => offSheet(),
  };
}
