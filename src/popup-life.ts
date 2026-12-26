// The life of a popup whose chunk is fetched when first needed: fetch it, walk there, open, follow the Room, close.
// The screen holds one `Lazy` per chunk; a chunk walks with the `Errand` it is built with and keeps its popup in a slot.
import type { SceneId } from "./layout-registry";
import type { Popup } from "./popup";
import type { MemberView, RoomView } from "./view-model";
import { untilThere } from "./walk-end";

/** A walk that is no good after this long (ms). */
const GIVE_UP = 20_000;

export interface Trip {
  /** Where I walk to first; left out when something else has sent me. Appearing Away, I can't walk, so it opens where I am. */
  walk?: { scene: SceneId; x: number; y: number };
  /** Whether I am at it. */
  there(me: MemberView): boolean;
  /** What else it takes, once there. */
  also?(): boolean;
  /** When the tap was. */
  since?: number;
  /** Not before this long after it (ms). */
  wait?: number;
}
export interface Errand {
  /** Calls `arrive` once I am there, unless called off: by another `go`, `cancel`, a Focus or time. */
  go(trip: Trip, arrive: () => void): void;
  cancel(): void;
}
export interface Lazy<T> {
  /** What the chunk built, once it has been used. */
  readonly ui: T | undefined;
  /** Calls `f` once the chunk is in, unless there is a later `use` or a `cancel` meanwhile. */
  use(f: (ui: T) => void): void;
  /** Calls `f` once the chunk is in, come what may; at once if it is. */
  with(f: (ui: T) => void): void;
  /** Calls off the `use` and the walk under way. */
  cancel(): void;
}
export interface ErrandsOptions {
  view(): RoomView | null;
  /** Whether a Member's Character is on its way somewhere. */
  walking(uid: string): boolean;
  walkTo(spot: NonNullable<Trip["walk"]>): Promise<unknown>;
}

/** The lazy popups of one screen. `dispose` when it goes: nothing opens after. */
export function createErrands(o: ErrandsOptions) {
  let closed = false;
  const lanes: { cancel(): void; dispose(): void }[] = [];

  function errand(): Errand {
    let stop: (() => void) | undefined;
    const cancel = () => (stop?.(), (stop = undefined));
    const me = () => o.view()?.members.find((m) => m.isMe);
    return {
      cancel,
      go(t, arrive) {
        cancel();
        const start = me();
        if (!start) return;
        const away = !!t.walk && start.manualAway;
        if (t.walk && !away && !t.there(start)) void o.walkTo(t.walk).catch((e) => console.warn("Not there:", e));
        const since = t.since ?? Date.now();
        const check = () => {
          const m = me();
          if (!m || m.timer.phase === "focus" || Date.now() - since > GIVE_UP) return cancel();
          if (!away && (!t.there(m) || o.walking(m.uid) || t.also?.() === false)) return;
          if (Date.now() - since < (t.wait ?? 0)) return;
          cancel();
          arrive();
        };
        stop = untilThere(check);
        check();
      },
    };
  }

  /** `load` fetches the chunk and gives what builds its popups; `failed` is what the console says when it can't. */
  function lazy<T extends object>(failed: string, load: () => Promise<(errand: Errand) => T>): Lazy<T> {
    const walk = errand();
    let ui: T | undefined;
    let asked = 0;
    const fetch = (f: (ui: T) => void, wanted: () => boolean) =>
      void load().then(
        (build) => {
          if (!closed && wanted()) f((ui ??= build(walk)));
        },
        (e) => console.warn(failed, e),
      );
    const cancel = () => (asked++, walk.cancel());
    lanes.push({ cancel, dispose: () => (ui as { dispose?(): void } | undefined)?.dispose?.() });
    return {
      get ui() {
        return ui;
      },
      use(f) {
        const ask = ++asked;
        fetch(f, () => ask === asked);
      },
      with: (f) => (ui ? f(ui) : fetch(f, () => true)),
      cancel,
    };
  }

  return {
    lazy,
    /** Calls off every chunk's `use` and walk: something else has been used. */
    cancel: () => lanes.forEach((l) => l.cancel()),
    dispose() {
      closed = true;
      for (const l of lanes) (l.cancel(), l.dispose());
    },
  };
}

/** The popup a chunk has up, if any: redrawn as the Room changes, and forgotten however it closes. */
export function popupSlot() {
  let open: { popup: Popup; draw(force?: boolean): void } | undefined;
  return {
    /** `make` opens the popup, giving it `onclose` to run when it closes. */
    show(make: (onclose: () => void) => Popup, draw: (force?: boolean) => void): Popup {
      let popup: Popup | undefined;
      popup = make(() => void (open?.popup === popup && (open = undefined)));
      open = { popup, draw };
      return popup;
    },
    popup: () => open?.popup,
    redraw: (force?: boolean) => open?.draw(force),
    close: () => open?.popup.close(),
  };
}
export type PopupSlot = ReturnType<typeof popupSlot>;

export interface LiveOptions {
  /** The data attribute naming what a control does: what keeps the keyboard on it across a redraw. */
  mark?: string;
  /** A list in the body whose scroll is kept. */
  scroll?: string;
  /** The keyboard may be put on a disabled control. */
  disabled?: boolean;
  /** Only a control inside this has the keyboard kept on it; from elsewhere in the body it is left alone. */
  within?: string;
  /** Brings a control into view before it takes the keyboard. */
  reveal?(control: HTMLElement): void;
}

/** Puts the keyboard on the control marked `value`, else on `body`: never on a different action. */
export function refocus(body: HTMLElement, value: string | undefined, o: LiveOptions = {}) {
  const control = value ? body.querySelector<HTMLElement>(`[data-${o.mark ?? "act"}="${value}"]${o.disabled ? "" : ":not(:disabled)"}`) : null;
  if (control) o.reveal?.(control);
  (control ?? body).focus({ preventScroll: true });
}

/** Whether the keyboard, last in `body`, is still there or was dropped, as disabling a button drops it. */
export function dropped(body: HTMLElement) {
  const doc = body.ownerDocument, now = doc.activeElement;
  return body.isConnected && (!now || now === doc.body || body.contains(now));
}

/**
 * Redraws `body` when `key` changes, or when forced, keeping the keyboard and a list's scroll where they were.
 * `draw` returns what goes in the body, or changes it itself. With no `key` there is nothing to draw yet.
 */
export function live(body: HTMLElement, key: () => string | undefined, draw: () => Node[] | void, o: LiveOptions = {}) {
  let shown: string | undefined;
  return (force = false) => {
    const next = key();
    if (next === undefined || (next === shown && !force)) return;
    shown = next;
    const held = body.ownerDocument.activeElement as HTMLElement | null;
    const inside = body.contains(held) && (!o.within || !!held!.closest(o.within));
    const value = held?.dataset?.[o.mark ?? "act"];
    const scrolled = o.scroll ? (body.querySelector(o.scroll)?.scrollTop ?? 0) : 0;
    const nodes = draw();
    if (nodes) body.replaceChildren(...nodes);
    const list = o.scroll ? body.querySelector(o.scroll) : null;
    if (list) list.scrollTop = scrolled;
    if (inside) refocus(body, value, o);
  };
}
