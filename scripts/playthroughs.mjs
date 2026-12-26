// The playthroughs `npm run play` runs. To add one, add an entry:
//
//   "short-name": {
//     title: "What a user does",
//     async run({ step, alice, bob }) {
//       const a = await alice();   // Alice on a desktop, in a new Room
//       const b = await bob(a);    // Bob on a phone, joining by her invite link
//       await step("Alice does something", async () => { ...press things, then wait for what she should see... });
//     },
//   }
//
// Each `step` is one named moment: it runs, the screens settle, and both are photographed. Drive the UI by role and
// name, as `two-people.mjs` does, and end a step by waiting for what the user sees (`seen`, `gone`, `until`).
// Never wait for real minutes: move the clock with `setTimers`. Each playthrough starts with an empty database.
import { button, gone, joinFocus, seen, setTimers, sign, signMin, startFocus, tab, timerOf, until } from "./two-people.mjs";

export default {
  "join-room": {
    title: "Join a Room by invite link",
    async run({ step, alice, bob }) {
      let a;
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
        await bob(a);
        await gone(button(a.page.getByRole("list", { name: "Members" }), "Invite a friend"), "Invite a friend, with Bob in");
      });
    },
  },

  "focus-break": {
    title: "Focus together, then take a Break",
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
          await button(card(p), "Close").click();
          await gone(card(p), `${p.name}'s end card`);
          await tab(p.page, "Timer");
          await until(async () => (await timerOf(p)).phase !== "focus" || (await timerOf(p)).endsAt <= Date.now(), `${p.name} is still in the Focus`);
        }
      });
    },
  },

  "action-react": {
    title: "Send an Action and react to it",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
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
};
