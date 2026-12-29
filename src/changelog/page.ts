// changelog.html: how Mitsein grew, one chapter per release, oldest first. The text comes from CHANGELOG.md, so a new
// release shows up by itself; CHAPTERS adds a title, pictures and
// a story, which replaces the summary.
import "../style.css";
import "./changelog.css";
import markdown from "../../CHANGELOG.md?raw";
import { h } from "../dom";
import { lightPhase } from "../lighting";
import { applyLighting } from "../theme";
import { parseChangelog, type Entry, type Release } from "./parse";

const CHAPTERS: Record<string, { title: string; story?: string; shots: [file: string, caption: string][] }> = {
  "v0.1.0": {
    title: "A Room to share",
    story:
      "The first version, on 11 December, let you sign in, create a Room or join a friend's. The Couch and the Football arrived that same evening, and Chat, Kisses and Hugs the day after. By the first release, up to four friends could share a Room, keep a Focus together, and spend their Break pulling blocks from the Tower or playing Desk Hop.",
    shots: [["v0.1.0", "Two friends at their Desks, with the city lit up outside"]],
  },
  "v0.2.0": {
    title: "Out the back door",
    story:
      "Eight days after that first release, the Room got a Door in its back wall. Your Character could walk out to a Garden, and on through a Gate to a Farm. You could grow carrots, fish at the Pond, cook what you caught and carry the Dish to a friend's Desk. Crops and animals grew with the whole Room's Focus time, so an hour of your own work helped all of them along.",
    shots: [
      ["v0.2.0-garden", "The Garden, on a day the Merchant came by"],
      ["v0.2.0-farm", "The Farm, while the hens were still chicks"],
    ],
  },
  "v0.8.0": { title: "Your own corner", shots: [] },
  "v0.6.1": { title: "Where to put it", shots: [] },
  "v0.6.0": { title: "Take it easy", shots: [] },
  "v0.5.0": { title: "Room in your pocket", shots: [] },
  "v0.4.0": { title: "Better together", shots: [] },
  "v0.3.1": { title: "The story so far", shots: [] },
  "v0.3.0": {
    title: "Game night, and two new Rooms",
    story:
      "On Christmas Day, Football and Pool came to the Arcade, both for two teams. You could move your Desks up to the Rooftop or into Doom Castle, and friends you invited got a welcome and a short tour. There's also a half-rubbed-out note on the first page of the tome. We'll leave that one for you to work out.",
    shots: [
      ["v0.3.0-rooftop", "The Rooftop at sunset, with the washing still out"],
      ["v0.3.0-castle", "Doom Castle, where everyone gets a mask"],
    ],
  },
};

/** `**bold**` and `` `code` `` as elements; everything else as text. */
const inline = (text: string) =>
  text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part) => (part.startsWith("**") ? h("strong", {}, part.slice(2, -2)) : part.startsWith("`") ? h("code", {}, part.slice(1, -1)) : part));

const item = (e: Entry): HTMLElement => h("li", {}, ...inline(e.text), e.sub.length > 0 && h("ul", {}, ...e.sub.map((s) => h("li", {}, ...inline(s)))));

/** The bold lead of each new thing, as a row of tags. */
const highlights = (r: Release) =>
  (r.groups.find((g) => g.name === "Added")?.entries ?? []).flatMap((e) => {
    const lead = /^\*\*(.+?)[.:,]?\*\*/.exec(e.text);
    return lead ? [h("li", {}, lead[1])] : [];
  });

const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

function chapter(r: Release) {
  const about = CHAPTERS[r.version];
  return h(
    "section",
    { class: "cl-chapter", id: r.version, "aria-labelledby": `${r.version}-title` },
    h("p", { class: "cl-when" }, h("span", { class: "cl-version" }, r.version), " ", r.date !== "TBD" && h("time", { datetime: r.date }, day(r.date))),
    h(
      "div",
      { class: "frame cl-card" },
      h("h2", { id: `${r.version}-title` }, about?.title ?? r.version),
      h("p", {}, ...inline(about?.story ?? r.summary)),
      about && h("div", { class: "cl-shots" }, ...about.shots.map(([file, caption]) => h("figure", {}, h("img", { src: `changelog/${file}.png`, alt: "", loading: "lazy" }), h("figcaption", { class: "muted" }, caption)))),
      h("ul", { class: "cl-tags", "aria-label": "New in this release" }, ...highlights(r)),
      ...r.groups.map((g) => h("details", { class: `cl-group cl-${g.name.toLowerCase()}` }, h("summary", {}, g.name, h("span", { class: "muted" }, ` ${g.entries.length}`)), h("ul", {}, ...g.entries.map(item)))),
    ),
  );
}

const light = () => applyLighting(lightPhase(new Date()));
light();
setInterval(light, 60_000);

const releases = parseChangelog(markdown);
document.getElementById("app")!.replaceChildren(
  h(
    "header",
    { class: "cl-head" },
    h("a", { href: "./" }, h("img", { class: "home-logo", src: "logo.svg", alt: "Mitsein", width: 328, height: 80 })),
    h("h1", {}, "How Mitsein grew"),
    h("p", {}, "Mitsein began as one small Room where friends could work side by side. Here is how it has changed since, one release at a time. Open the lists in each chapter for the details."),
  ),
  h("nav", { class: "cl-nav", "aria-label": "Releases" }, h("a", { class: "btn small", href: "./#/home" }, "Home page"), h("a", { class: "btn small", href: "./#/" }, "My Rooms"), ...releases.map((r) => h("a", { class: "btn small", href: `#${r.version}` }, r.version))),
  h("main", { class: "cl-line" }, ...releases.map(chapter)),
  h("footer", { class: "cl-end" }, h("p", {}, "Merry Christmas! 🎄"), h("p", {}, "That's the story so far. Come on in, and bring up to three friends."), h("a", { class: "btn primary", href: "./" }, "Open Mitsein")),
);
// The chapters didn't exist when the browser looked for the address's anchor.
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
