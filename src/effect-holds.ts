// The dev Effects viewer's held effects, laid over the real RoomView before the scene draws it,
// so the scene's own code shows them. Dev-only: imported by the Room behind `import.meta.env.DEV`.
import type { DrinkKind } from "./drinks";
import type { Presence, RoomView } from "./view-model";

export interface Holds {
  /** The picked Character. */
  uid?: string;
  drink?: DrinkKind;
  cooled?: boolean;
  presence?: Presence;
  football?: RoomView["football"];
}

export function applyHolds(view: RoomView, holds: Holds): RoomView {
  const members = view.members.map((m) => {
    if (m.uid !== holds.uid) return m;
    const presence = holds.presence ?? m.presence;
    const mug = { ...m.mug };
    if (holds.drink) (mug.drink = holds.drink), (mug.sips = Math.max(1, mug.sips));
    if (holds.presence) mug.cooled = presence === "offline";
    if (holds.cooled) mug.cooled = true;
    return { ...m, presence, mug };
  });
  return { ...view, members, football: holds.football ?? view.football };
}
