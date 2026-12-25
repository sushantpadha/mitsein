// The Season goals (#136) and the scrapbook (#135) as pages at the back of the Collection's book. In its chunk.
import "./scrapbook.css";
import { chapter, chunk, type Page } from "./book";
import { seasonOf, weekday, weekKey } from "./calendar";
import { fishArt } from "./content/fish-art";
import { itemOf } from "./content/items";
import { dishOf } from "./content/recipes";
import { momentArt, seasonMarks } from "./content/scrapbook-art";
import { seasonNames, type Season } from "./content/weather";
import { h, svg } from "./dom";
import { dateText, moments, pairDays, roomDays, type Icon } from "./scrapbook";
import { cropsOf, dishesOf, goalsIn, marks, type Goal, type GoalId } from "./seasonal-goals";
import { minutesText } from "./together";
import type { RoomView } from "./view-model";

/** Plain data, so the book can tell when to draw again. */
export function scrapbookModel(view: RoomView, name: (uid: string) => string, now: number) {
  const days = roomDays(pairDays(view.together, view.focusSpans, now));
  const week = weekKey(view.day);
  const { together, focusSpans, found, createdAt, members, tz, day } = view;
  return {
    season: seasonOf(week),
    lastDay: weekday(day) === "sun",
    goals: goalsIn(week, view.goals, days),
    marks: marks(view.goals, days),
    moments: moments({ together, focusSpans, found, createdAt, members, tz, day }, name, now),
  };
}
export type ScrapbookModel = ReturnType<typeof scrapbookModel>;

const done = (g: Goal) => g.done >= g.target;
const sprite = (markup: string, cls = "item-art") => h("span", { class: cls, "aria-hidden": "true" }, svg(markup));
const either = (kinds: string[]) => new Intl.ListFormat("en-GB", { type: "disjunction" }).format(kinds.map((k) => itemOf(k).name));
/** The Season's own crops that go into its Dishes. */
const cookedWith = (season: Season) => cropsOf(season).filter((c) => dishesOf(season).some((d) => dishOf(d)!.of!.includes(c)));

/** Each goal's picture, what it asks, and where it stands. */
const goalRows: Record<GoalId, (g: Goal, season: Season) => { art: string; title: string; detail: string }> = {
  grow: (g, season) => ({ art: itemOf(cropsOf(season)[0]).art, title: `Harvest ${g.target} ${season} crops`, detail: `${g.done} of ${g.target}: ${either(cropsOf(season))}` }),
  cook: (g, season) => ({ art: itemOf(dishesOf(season)[0]).art, title: `Cook ${g.target} ${season} Dishes`, detail: `${g.done} of ${g.target}, with ${either(cookedWith(season))}` }),
  fish: (g) => ({ art: fishArt.perch, title: `Keep ${g.target} fish`, detail: `${g.done} of ${g.target}, from the Pond` }),
  focus: (g) => ({ art: momentArt.hours, title: `Focus together for ${g.target / 60} hours`, detail: `${g.done ? minutesText(g.done) : "0 min"} so far` }),
};

function goalPage({ season, lastDay, goals }: ScrapbookModel): Page {
  const row = (g: Goal) => {
    const { art, title, detail } = goalRows[g.id](g, season);
    return h(
      "li",
      { class: `entry goal${done(g) ? " done" : ""}` },
      sprite(art),
      h("span", {}, h("b", {}, title), h("br", {}), done(g) ? "Done" : detail, done(g) ? null : h("span", { class: "goal-bar", "aria-hidden": "true" }, h("i", { style: `width:${(100 * g.done) / g.target}%` }))),
      done(g) ? sprite(seasonMarks[season], "goal-mark") : null,
    );
  };
  return {
    id: "goals",
    title: `${seasonNames[season]} goals`,
    body: [h("p", { class: "goal-until" }, lastDay ? "Today is the last day for these." : "Yours together until Sunday."), h("ul", { class: "entries" }, ...goals.map(row))],
  };
}

const icon = (i: Icon) => (typeof i === "string" ? sprite(momentArt[i], "item-art moment-art") : sprite(itemOf(i.kind, i.sized ? 1 : undefined).art));

/** The two lines under the chapters on the first page. */
export function scrapbookLinks(model: ScrapbookModel, open: (id: string) => void) {
  return h(
    "ul",
    { class: "book-chapters book-more" },
    chapter("goals", () => open("goals"), h("span", {}, "Goals"), h("span", {}, `${model.goals.filter(done).length} of ${model.goals.length}`)),
    chapter("scrapbook", () => open("scrapbook 0"), h("span", {}, "Scrapbook")),
  );
}

/** Moments on a page. */
const PER_PAGE = 4;
/** Weeks of marks on a page. */
const WEEKS = 5;

export function scrapbookPages(model: ScrapbookModel): Page[] {
  return [
    goalPage(model),
    ...chunk(model.moments, PER_PAGE).map((list, i): Page => ({
      id: `scrapbook ${i}`,
      title: "Scrapbook",
      body: [h("ul", { class: "entries" }, ...list.map((m) => h("li", { class: "entry" }, icon(m.icon), h("span", {}, h("b", {}, m.title), ...m.lines.flatMap((l) => [h("br", {}), l])))))],
    })),
    ...chunk(model.marks, WEEKS).map((list, i): Page => ({
      id: `marks ${i}`,
      title: "Season marks",
      body: [
        h(
          "ul",
          { class: "season-marks" },
          ...list.map((w) =>
            h(
              "li",
              {},
              h("span", {}, h("b", {}, seasonNames[w.season]), h("br", {}), `Week of ${dateText(w.week)}`),
              h("span", { class: "mark-row", role: "img", "aria-label": `${w.got.length} of ${model.goals.length} goals` }, ...w.got.map(() => sprite(seasonMarks[w.season], "goal-mark"))),
            ),
          ),
        ),
      ],
    })),
  ];
}
