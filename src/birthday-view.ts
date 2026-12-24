// What a birthday looks like: the cake and banner on a Desk, and its Settings section.
import { partyArt } from "./assets";
import { monthDays } from "./birthdays";
import { client } from "./client";
import { propPlaces } from "./desk-layout";
import { h, svg } from "./dom";
import type { Panel, RoomContext } from "./panels";
import { onDesk } from "./room-scene";
import type { MemberView } from "./view-model";

/** The cake and banner for one Desk; both go inside the Desk box, so a right-hand Desk mirrors them. */
export function deskParty() {
  const prop = (art: string, cls: string) => {
    const el = h("span", { class: `prop ${cls}`, hidden: true });
    el.append(svg(art));
    return el;
  };
  const cake = prop(partyArt.cake, "cake");
  Object.assign(cake.dataset, { name: "cake", prop: "cake" });
  cake.setAttribute("role", "img");
  onDesk(cake, partyArt.cake, propPlaces.cake);
  const banner = prop(partyArt.banner, "birthday-banner");
  banner.dataset.name = "birthday banner";
  return {
    els: [banner, cake],
    update(m: MemberView) {
      cake.hidden = banner.hidden = !m.isBirthday;
      cake.setAttribute("aria-label", `${m.name}'s birthday`);
    },
  };
}

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const two = (n: number) => String(n).padStart(2, "0");

export function birthdayPanel(ctx: RoomContext): Panel {
  const option = (value: string, text: string) => h("option", { value }, text);
  const month = h("select", { class: "input", "aria-label": "Birthday month" }, option("", "Month"), ...months.map((m, i) => option(two(i + 1), m)));
  const day = h("select", { class: "input", "aria-label": "Birthday day" });
  /** Offers the picked month's days, keeping the pick if the month has it. */
  const fillDays = () => {
    const was = day.value, n = monthDays[Number(month.value) - 1] ?? 31;
    day.replaceChildren(option("", "Day"), ...Array.from({ length: n }, (_, i) => option(two(i + 1), String(i + 1))));
    day.value = Number(was) <= n ? was : "";
  };
  fillDays();
  month.addEventListener("change", fillDays);
  const status = h("p", { class: "muted", role: "status" });
  for (const s of [month, day]) s.addEventListener("change", () => (status.textContent = ""));
  const save = (value: string | null) =>
    client.setBirthday(ctx.roomId, value).then(
      () => (status.textContent = value ? "Birthday saved." : "Birthday cleared."),
      () => (status.textContent = "Birthday not saved."),
    );
  const clear = h("button", { class: "btn small", type: "button", onclick: () => ((month.value = day.value = ""), void save(null)) }, "Clear");
  const el = h(
    "section",
    { class: "panel-section" },
    h("h2", {}, "Birthday"),
    h(
      "form",
      {
        class: "row",
        onsubmit: (e: Event) => {
          e.preventDefault();
          if (month.value && day.value) void save(`${month.value}-${day.value}`);
          else status.textContent = "Pick a month and a day.";
        },
      },
      day,
      month,
      h("button", { class: "btn small", type: "submit" }, "Save"),
      clear,
    ),
    h("p", { class: "muted" }, "Only Members of this Room can see it. On the day, your Desk gets a cake and a banner."),
    status,
  );
  /** What the selects last showed from the Room, so an unsaved pick survives the once-a-second refresh. */
  let shown: string | undefined;
  return {
    el,
    update(v) {
      const mine = v.members.find((m) => m.isMe)?.birthday ?? "";
      if (mine === shown) return;
      shown = mine;
      month.value = mine.slice(0, 2);
      fillDays();
      day.value = mine.slice(3);
    },
  };
}
