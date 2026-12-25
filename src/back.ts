// The phone's Back and Escape close what is on top (#133). Each thing open over the screen registers with `onBack` and
// has a history entry of its own, so Back closes one. With nothing open, Back goes to My Rooms (`underRooms`).
// No entry is added before the first tap or key: Chrome's Back would skip it, and the page it was added from.
// History is put right a moment later (`sync`), so that one thing taking another's place changes nothing.

/** What is over what: the higher is closed first, and of two alike the newer. It follows the z-order in the CSS. */
export const OVER = { card: 0, game: 1, popup: 2, chat: 3, sheet: 4 } as const;

type Entry = { depth?: number; rooms?: boolean } | null;
/** As much of `window` as this needs, so that a test can stand in for it. */
export interface BackWindow {
  history: {
    readonly state: unknown;
    pushState(state: unknown, unused: string, url?: string): void;
    replaceState(state: unknown, unused: string, url?: string): void;
    go(delta: number): void;
  };
  location: { readonly hash: string; replace(url: string): void };
  addEventListener(type: "popstate", f: () => void): void;
  addEventListener(type: "pointerup" | "keydown", f: (e: { key?: string }) => void, capture: boolean): void;
  navigator?: { userActivation?: { hasBeenActive: boolean } };
  document: { addEventListener(type: "keydown", f: (e: KeyboardEvent) => void): void };
}

export function createBack(win: BackWindow) {
  type Layer = { close(): void; over: number };
  let open: Layer[] = [];
  const entry = () => win.history.state as Entry;
  const depthNow = () => entry()?.depth ?? 0;
  let depth = depthNow();
  let hash = win.location.hash;
  /** A `go` of mine is on its way, and history.state is stale until it lands. */
  let going = false;
  let leaving = false;
  let queued = false;
  /** A tap or key has reached the page. */
  let gestured = false;
  const active = () => gestured || !!win.navigator?.userActivation?.hasBeenActive;
  /** The Room's address, while My Rooms is still to go under it. */
  let under: string | undefined;
  function putRooms() {
    const room = under;
    under = undefined;
    if (room === undefined || room !== win.location.hash || entry()?.rooms) return;
    win.history.replaceState(null, "", "#/");
    win.history.pushState({ rooms: true }, "", room);
    depth = 0;
    hash = room;
  }

  const go = (delta: number) => ((going = true), win.history.go(delta));
  function sync() {
    queued = false;
    if (going) return;
    const at = depthNow();
    if (leaving) {
      leaving = false;
      // My Rooms is right under the Room's own entry, so going there is going back.
      if (entry()?.rooms) return void go(-(at + 1));
      return win.location.replace("#/");
    }
    const want = active() ? open.length : Math.min(open.length, at);
    if (active() && !at) putRooms();
    for (let d = at + 1; d <= want; d++) win.history.pushState({ ...entry(), depth: d }, "");
    if (want < at) go(want - at);
    else depth = want;
  }
  const later = () => {
    if (!queued) ((queued = true), queueMicrotask(sync));
  };

  function closeTop(): boolean {
    let top: Layer | undefined;
    for (const layer of open) if (!top || layer.over >= top.over) top = layer;
    if (!top) return false;
    // Taken off first, so one that stays open can't be closed round and round.
    open.splice(open.indexOf(top), 1);
    top.close();
    return true;
  }

  win.addEventListener("popstate", () => {
    const was = depth, same = win.location.hash === hash, mine = going;
    depth = depthNow();
    hash = win.location.hash;
    going = false;
    // Another page: what was open goes with the screen it was on, and takes no entries with it.
    if (!same) open = [];
    else if (!mine) for (let i = depth; i < was; i++) closeTop();
    later();
  });
  // Escape, where nothing nearer has taken it: focus may have been lost to the page.
  win.document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    if (closeTop()) (e.preventDefault(), later());
  });
  const gesture = (e: { key?: string }) => {
    if (gestured) return;
    // The browser says which presses count; without that, any but Escape.
    const ua = win.navigator?.userActivation;
    if (ua ? !ua.hasBeenActive : e.key === "Escape") return;
    gestured = true;
    sync();
  };
  win.addEventListener("pointerup", gesture, true);
  win.addEventListener("keydown", gesture, true);
  // Entries left from before a reload, with nothing open now.
  if (depth) later();

  return {
    /** Back and Escape call `close` while this is on top. Call what it returns once it is closed, however it was. */
    onBack(close: () => void, over: number = OVER.game): () => void {
      const layer = { close, over };
      open.push(layer);
      later();
      return () => {
        const i = open.indexOf(layer);
        if (i < 0) return;
        open.splice(i, 1);
        later();
      };
    },
    /** Closes what is on top, for an Escape handler nearer than the document's. */
    closeTop(): boolean {
      const closed = closeTop();
      if (closed) later();
      return closed;
    },
    /** Puts My Rooms under the Room's entry, if it isn't there; `fromRooms` when that's the page just left. */
    underRooms(fromRooms: boolean) {
      if (entry()?.rooms) return;
      if (fromRooms) return win.history.replaceState({ ...entry(), rooms: true }, "");
      under = win.location.hash;
      if (active()) putRooms();
    },
    /** To My Rooms, from the Room: from there Back leaves Mitsein. */
    toRooms() {
      open = [];
      leaving = true;
      later();
    },
  };
}

// Tests without a browser have no history to keep.
const app = typeof window === "undefined" || !window.history ? undefined : createBack(window);
/** See `createBack`. The one call an overlay makes. */
export const onBack = (close: () => void, over?: number): (() => void) => app?.onBack(close, over) ?? (() => {});
export const closeTop = () => app?.closeTop() ?? false;
export const underRooms = (fromRooms: boolean) => app?.underRooms(fromRooms);
export const toRooms = () => app?.toRooms();
