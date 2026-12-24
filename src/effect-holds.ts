// The dev Effects viewer's held effects, laid over the real RoomView before the scene draws it,
// so the scene's own code shows them. Dev-only: imported by the Room behind `import.meta.env.DEV`.
import { isBirthday } from "./birthdays";
import { seasonOf, weatherOn, type Season, type Weather } from "./calendar";
import type { DrinkKind } from "./drinks";
import type { LightPhase } from "./lighting";
import { whereAll } from "./places";
import { cropOf, crops } from "./content/crops";
import { merchantOn } from "./merchant";
import { festivalIn, festivalOn, weekFor } from "./festivals";
import { growCrop, PANTRY_CAP, STAGES, type PlotView } from "./garden/growth";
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
  /** Each Plot's crop: "empty", or a kind and a stage as "tomato:growing". */
  [plot: `plot${number}`]: string | undefined;
  pantry?: "empty" | "full";
  /** Brings the Merchant, or sends it away. A held date brings its own visit. */
  merchant?: "visiting" | "away";
  /** Holds a festival on, by its Season; the lawn takes that Season too. A held date brings its own. */
  festival?: Season;
  /** One held Letter from me to me: on its way, or arrived. Its words stay unwritten. */
  mail?: "coming" | "arrived";
}

/** The held Plots and Pantry. */
function grown(view: RoomView, holds: Holds): RoomView {
  if (!holds.pantry && !Object.keys(holds).some((k) => k.startsWith("plot"))) return view;
  const me = view.members.find((m) => m.isMe)?.uid ?? "";
  const plots = view.plots.map((real, i): PlotView | undefined => {
    const held = holds[`plot${i}`];
    if (!held) return real;
    const [kind, stage] = held.split(":") as [string, PlotView["stage"]];
    const crop = cropOf(kind);
    if (!crop) return undefined;
    const at = Date.parse(`${view.day}T12:00:00Z`);
    const left = Math.round((crop.minutes * (3 - STAGES.indexOf(stage))) / 3);
    return { ...growCrop({ id: `held-${i}`, kind, by: me, at, focus: 0 }, { ...view, focusTotal: 0 }), stage, left };
  });
  const pantry =
    holds.pantry === "empty" ? [] : holds.pantry === "full" ? Array.from({ length: PANTRY_CAP }, (_, i) => ({ id: `held-${i}`, kind: Object.keys(crops)[i % Object.keys(crops).length], by: me, at: Date.parse(`${view.day}T12:00:00Z`) - i * 3_600_000 })) : view.pantry;
  return { ...view, plots, pantry };
}

function posted(view: RoomView, mail: Holds["mail"]): RoomView {
  if (!mail) return view;
  const me = view.members.find((m) => m.isMe), at = Date.parse(`${view.day}T06:00:00Z`), arrived = mail === "arrived";
  return { ...view, letters: [{ id: "held", from: me?.uid ?? "", fromName: me?.name ?? "Someone", sentAt: at, opensAt: at, arrived, read: false, inbox: arrived }] };
}

/** The held Merchant. Offers follow the date, so a held season doesn't change them. */
function visit(view: RoomView, { day, merchant }: Holds): RoomView {
  if (!day && !merchant) return view;
  const here = merchant ? merchant === "visiting" : undefined;
  return { ...view, merchant: { ...merchantOn(view.roomId, day ?? view.day, view.tz, view.decorations, here), held: true } };
}

/** The held festival, of a real week so that what is given to it in dev is stored somewhere. */
function party(view: RoomView, { day, festival }: Holds): RoomView {
  if (!day && !festival) return view;
  const on = festival ? festivalIn(weekFor(view.day, festival), view.festivals) : festivalOn(view.day, view.festivals);
  return { ...view, festival: on && { ...on, held: true } };
}

/** The held date, season, weather and Lighting. A held day or season brings its own weather. */
function world(view: RoomView, { day, season, weather, light, festival }: Holds): RoomView {
  if (!day && !season && !weather && !light && !festival) return view;
  const d = day ?? view.day, s = season ?? festival ?? (day ? seasonOf(d) : view.season);
  const w = weather ?? (day || season || festival ? weatherOn(view.roomId, d, s) : view.weather);
  return { ...view, day: d, season: s, weather: w, ...(light && { light }) };
}

export function applyHolds(real: RoomView, holds: Holds): RoomView {
  const view = party(visit(posted(grown(world(real, holds), holds), holds.mail), holds), holds);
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
