// The journeys `npm run play` runs: what only a real browser shows. Behaviour belongs in `test/`, on the in-memory
// store, and layout in `npm run check:sandbox`. docs/agents/playtest.md says which covers what. Add a step to a
// journey before adding a journey.
//
// Each `step` is one named moment (`--page` photographs both screens after it). Drive the UI by role and name, as
// `two-people.mjs` does, and end a step by waiting for what the user sees (`seen`, `gone`, `until`). A card that has
// just appeared ignores taps: use `tapCard`. Never wait for real minutes: move the clock with `setTimers`.
import { button, db, dialog, gone, inRoom, joinFocus, MIN, seen, setTimers, sign, signMin, sleep, startBreak, startFocus, tab, tapCard, timerOf, travel, until, use } from "./two-people.mjs";

/** A walk through a Door or Gate takes a while. */
const WALK = 25_000;
const thing = (p, id) => p.page.locator(`.scene [data-thing="${id}"]`);
/** Goes to a scene by its Room · Garden · Farm button, and waits to be there. */
async function goTo(p, scene) {
  await travel(p.page, scene);
  await seen(thing(p, { room: "couch", garden: "pond", farm: "garden-gate" }[scene]), `the ${scene}`, WALK);
}
const settings = async (p, section) => {
  await button(p.page, "Settings").click();
  const sheet = dialog(p.page, "Settings");
  await sheet.getByRole("tab", { name: section, exact: true }).click();
  return sheet;
};
/** As if the Room had focused `min` more minutes. */
const addFocus = async (a, min) => db.put(`rooms/${a.id}/focusTotal`, ((await db.get(`rooms/${a.id}/focusTotal`)) ?? 0) + min);
/** Walks to the Arcade and picks `game` from its list. */
async function arcade(p, game) {
  await tab(p.page, "Timer");
  await use(p.page, "arcade");
  await dialog(p.page, "Choose a minigame").getByRole("button", { name: game }).click({ timeout: WALK });
}

export default {
  join: {
    title: "Join by invite link, read the phone's list, reload",
    async run({ step, alice, bob }) {
      let a, b;
      await step("Alice makes a Room and enters it", async () => {
        a = await alice({ welcome: false });
        await seen(button(a.page, "That's me"), "Alice's look picker");
      });
      await step("Alice picks a look", async () => {
        await button(a.page, "That's me").click();
        await button(a.page, "I'll look around myself").click();
        await seen(a.page.getByRole("tab", { name: "Timer" }), "the side panel");
      });
      await step("Bob opens the invite link and takes a Desk", async () => {
        b = await bob(a);
        await gone(button(a.page.getByRole("list", { name: "Members" }), "Invite a friend"), "Invite a friend, with Bob in");
      });
      const members = b.page.getByRole("list", { name: "Members" });
      const row = button(members, /^Alice:/);
      await step("Alice says what she is working on", async () => {
        await tab(a.page, "Timer");
        await a.page.getByRole("textbox", { name: "Working on" }).fill("Thesis chapter 2, the part about methods");
        await a.page.getByRole("textbox", { name: "Working on" }).press("Enter");
        await startFocus(a);
        await seen(row.getByText("25 min"), "Alice's timer on her row");
      });
      await step("Bob taps her row and reads it", async () => {
        await row.click();
        await seen(members.getByText("Working on: Thesis chapter 2, the part about methods"), "what she is working on");
        await seen(members.getByText("Online · on desktop"), "where she is");
      });
      await step("He taps it again to close it", async () => {
        await row.click();
        await gone(members.getByText("Online · on desktop"), "the opened row");
      });
      await step("Bob reloads and is still in the Room", async () => {
        await b.page.reload();
        await inRoom(b.page);
        await seen(row, "Alice's row after a reload");
      });
      await step("Alice changes how things look, and it survives a reload", async () => {
        const highlight = () => dialog(a.page, "Settings").getByRole("checkbox", { name: "Highlight things you can use" });
        const sheet = await settings(a, "You");
        await sheet.getByRole("group", { name: "Text size" }).getByRole("button").last().click();
        await sheet.getByRole("group", { name: "Panels" }).getByRole("button").nth(1).click();
        await highlight().check();
        await a.page.reload();
        await inRoom(a.page);
        await settings(a, "You");
        await until(() => highlight().isChecked(), "highlighting was forgotten");
        await button(a.page, "Close settings").click();
      });
      await step("Alice signs out, and her row says when she was last seen", async () => {
        const sheet = await settings(a, "Account");
        await button(sheet, "Sign out").click();
        await seen(a.page.getByRole("heading", { name: "What you can do here" }), "the home page");
        await seen(row.getByText(/^Last seen/), "Last seen", 15_000);
      });
    },
  },

  focus: {
    title: "Focus together, take a Break, send and react",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      await step("Alice starts a Focus", async () => {
        await startFocus(a);
        await seen(sign(a.page), "Alice's Focus sign");
      });
      await step("Bob joins it", async () => {
        await joinFocus(b, a);
        await until(async () => (await signMin(b.page)) === 25, "Bob's sign doesn't say 25 min");
      });
      const card = (p) => p.page.getByRole("group", { name: "Your Focus is done" });
      await step("The Focus runs out and the Break begins", async () => {
        await setTimers([a, b], 25, 2000);
        for (const p of [a, b]) await seen(card(p), `${p.name}'s end card`, 15_000);
        for (const p of [a, b]) await gone(sign(p.page), `${p.name}'s Focus sign`);
      });
      await step("Both close the card and are on their Break", async () => {
        for (const p of [a, b]) {
          await tapCard(button(card(p), "Close"), `${p.name}'s Close`);
          await gone(card(p), `${p.name}'s end card`);
          await tab(p.page, "Timer");
          await until(async () => (await timerOf(p)).phase !== "focus" || (await timerOf(p)).endsAt <= Date.now(), `${p.name} is still in the Focus`);
        }
      });
      await step("Alice sends Bob a Heart", async () => {
        await tab(a.page, "Send");
        await button(a.page, `Send Heart to ${b.name}`).click();
        await seen(button(b.page, "Sent to you, 1 new"), "Bob's bell");
      });
      await step("Bob opens the bell", async () => {
        await button(b.page, /^Sent to you/).click();
        await seen(button(b.page, `React to Heart from ${a.name}`), "the Heart waiting for a Reaction");
      });
      await step("Bob reacts with Thanks", async () => {
        await button(b.page, `React to Heart from ${a.name}`).click();
        await button(b.page, "Thanks: Heart").click();
        await button(a.page, /^Sent to you/).click();
        await seen(a.page.getByText(`${b.name} reacted: Thanks`), "Bob's Thanks, for Alice");
      });
    },
  },

  places: {
    title: "Plant, water and harvest",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      const plot = (p, n) => p.page.getByRole("button", { name: new RegExp(`^Plot ${n},`) });
      await step("Alice goes through the Door and plants a carrot", async () => {
        await goTo(a, "garden");
        await use(a.page, "plot-2");
        await a.page.getByRole("button", { name: /^Carrot/ }).click({ timeout: WALK });
        await seen(plot(a, 2), "the carrot in Plot 2");
      });
      await step("Bob comes out and waters it", async () => {
        await goTo(b, "garden");
        await use(b.page, "plot-2");
        const water = button(b.page, "Water").or(button(b.page, "The rain watered it"));
        await water.waitFor({ timeout: WALK });
        if (await water.isEnabled()) await water.click();
        else await b.page.keyboard.press("Escape");
      });
      await step("The Room focuses, and the carrot is ripe", async () => {
        await addFocus(a, 100);
        await seen(a.page.getByRole("button", { name: /^Plot 2, carrot, ripe/ }), "a ripe carrot");
      });
      await step("Alice harvests it", async () => {
        await use(a.page, "plot-2");
        await button(a.page, "Harvest").click({ timeout: WALK });
        await until(async () => Object.values((await db.get(`rooms/${a.id}/pantry`)) ?? {}).some((x) => !x.gift && x.kind === "carrot"), "no carrot in the Pantry");
      });
      await step("It is in the Pantry under her name", async () => {
        await use(a.page, "pantry");
        await seen(a.page.getByRole("group", { name: "Pantry items" }).getByText(/grown by (you|Alice)/i), "her carrot", WALK);
      });
    },
  },

  "games": {
    title: "Two people play Desk Hop",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      const game = (p) => p.page.getByRole("application", { name: /^Desk Hop/ });
      await step("Bob picks Desk Hop and reads the controls", async () => {
        await startBreak(b);
        await arcade(b, /Desk Hop/);
        await button(b.page, "I'm ready").click({ timeout: WALK });
        await seen(b.page.getByText(`Waiting for ${a.name}.`), "Bob waiting for Alice");
      });
      await step("Alice joins and the run begins", async () => {
        await startBreak(a);
        await arcade(a, /Desk Hop/);
        await button(a.page, "I'm ready").click({ timeout: WALK });
        for (const p of [a, b]) await seen(game(p), `${p.name}'s run`, 20_000);
      });
      await step("They hop forward", async () => {
        await sleep(5000);
        for (const p of [a, b]) for (let n = 0; n < 4; n++) {
          await p.page.keyboard.press("ArrowUp");
          await sleep(600);
        }
      });
    },
  },
};
