// The panel folds away: when I say so (kept on this device), and by itself while something wants its place: the send
// menu on a Character, or on a phone the fishing line. Then it comes back, unless I opened it meanwhile. Pure.

/** `saved` is what I last said; `save` keeps it. */
export function panelFold(o: { saved: boolean; save(folded: boolean): void }) {
  let byMe = o.saved, crowded = false, overruled = false, popped = false;
  const folded = () => byMe || (crowded && !overruled);
  const set = (fold: boolean) => {
    byMe = fold;
    overruled = !fold && crowded;
    o.save(fold);
  };
  return {
    folded,
    set,
    toggle: () => set(!folded()),
    /** Folded only for a popup: the scene keeps its place, so nothing moves under the bubble or the finger. */
    steady: () => folded() && !byMe && popped,
    /** A popup opened, or the last one closed. */
    popup: (open: boolean) => void (popped = open),
    /** Call as what is on the Room changes. */
    crowd(on: { wide: boolean; sendMenu: boolean; fishing: boolean }) {
      const next = on.wide ? on.sendMenu : on.fishing;
      if (next !== crowded) (crowded = next), (overruled = false);
    },
    /** A tab was pressed, `open` being the one showing: whether to show it. On a phone that one's tab folds the panel. */
    press(open: boolean, wide: boolean): boolean {
      if (folded()) set(false);
      else if (open && !wide) return set(true), false;
      return true;
    },
  };
}
