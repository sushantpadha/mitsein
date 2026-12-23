// The dev Effects viewer's held effects, laid over the real RoomView before the scene draws it,
// so the scene's own code shows them. Dev-only: imported by the Room behind `import.meta.env.DEV`.
import { isBirthday } from "./birthdays";
import { seasonOf, weatherOn, type Season, type Weather } from "./calendar";
import type { DrinkKind } from "./drinks";
import type { LightPhase } from "./lighting";
import { whereAll } from "./places";
import type { Presence, RoomView } from "./view-model";

export interface Holds {
  /** The picked Character. */
  uid?: string;
  drink?: DrinkKind;
  cooled?: boolean;
  presence?: Presence;
  football?: RoomView["football"];
  /** World controls (world-controls.ts). */
  day?: string;
  season?: Season;
  weather?: Weather;
  light?: LightPhase;
  /** Whose birthday it is today: a uid, or "all". */
  birthday?: string;
}

/** The held date, season, weather and Lighting. A held day or season brings its own weather. */
function world(view: RoomView, { day, season, weather, light }: Holds): RoomView {
  if (!day && !season && !weather && !light) return view;
  const d = day ?? view.day, s = season ?? (day ? seasonOf(d) : view.season);
  const w = weather ?? (day || season ? weatherOn(view.roomId, d, s) : view.weather);
  return { ...view, day: d, season: s, weather: w, ...(light && { light }) };
}

export function applyHolds(real: RoomView, holds: Holds): RoomView {
  const view = world(real, holds);
  const members = view.members.map((real) => {
    // A held date brings its own birthdays.
    const held = holds.birthday === "all" || holds.birthday === real.uid;
    const m = held || holds.day ? { ...real, isBirthday: held || isBirthday(real.birthday, view.day) } : real;
    if (m.uid !== holds.uid) return m;
    const presence = holds.presence ?? m.presence;
    const mug = { ...m.mug };
    if (holds.drink) (mug.drink = holds.drink), (mug.sips = Math.max(1, mug.sips));
    if (holds.presence) mug.cooled = presence === "offline";
    if (holds.cooled) mug.cooled = true;
    return { ...m, presence, mug };
  });
  const football = holds.football ?? view.football;
  // A held Football or presence moves people too.
  if (!holds.football && !holds.presence) return { ...view, members, football };
  const wheres = whereAll(members, football, view.theme);
  return { ...view, members: members.map((m, i) => ({ ...m, where: wheres[i] })), football };
}
