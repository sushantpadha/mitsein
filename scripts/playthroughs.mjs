// The playthroughs `npm run play` runs. To add one, add an entry:
//
//   "short-name": {
//     title: "What a user does",
//     async run({ step, alice, bob }) {
//       const a = await alice();   // Alice on a desktop, in a new Room
//       const b = await bob(a);    // Bob on a phone, joining by her invite link
//       // `carol(a)` adds a third person, for what takes three.
//       await step("Alice does something", async () => { ...press things, then wait for what she should see... });
//     },
//   }
//
// Each `step` is one named moment (`--page` photographs both screens after it). Drive the UI by role and
// name, as `two-people.mjs` does, and end a step by waiting for what the user sees (`seen`, `gone`, `until`).
// To find a control, read the FAIL output, which lists what was on screen. Never wait for real minutes: move the clock with `setTimers`. Where a user would have to wait for something else (a
// crop, a Letter, an animal), set it up with the helpers below. Each playthrough starts with an empty database.
import { button, db, dialog, gone, joinFocus, MIN, running, seen, setTimers, sign, signMin, sleep, startBreak, startFocus, tab, timerOf, travel, until, use } from "./two-people.mjs";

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
const closeSettings = (p) => button(p.page, "Close settings").click();
/** Puts things in the Pantry, as if grown, caught or collected before. */
async function give(a, ...kinds) {
  for (const [i, kind] of kinds.entries()) await db.put(`rooms/${a.id}/pantry/given-${kind}-${i}`, { kind, by: a.uid, at: Date.now(), ...(kind === "perch" ? { size: 12 } : {}) });
}
/** As if the Room had focused `min` more minutes. */
const addFocus = async (a, min) => db.put(`rooms/${a.id}/focusTotal`, ((await db.get(`rooms/${a.id}/focusTotal`)) ?? 0) + min);
/** Both on a Break. */
async function breaks(...people) {
  for (const p of people) await startBreak(p);
}
/** Walks to the Arcade and picks `game` from its list. */
async function arcade(p, game) {
  await tab(p.page, "Timer");
  await use(p.page, "arcade");
  await dialog(p.page, "Choose a minigame").getByRole("button", { name: game }).click({ timeout: WALK });
}
/** Presses "Sit down" on a saved seat's card, which ignores a tap for its first half second. */
async function sitDown(p) {
  const card = p.page.getByRole("group", { name: "Game invitations" });
  await seen(button(card, "Sit down"), "a saved seat", 15_000);
  await sleep(600);
  await button(card, "Sit down").click();
}
/** Opens the send menu's Members list and picks `other`. */
const pick = async (p, other) => {
  await tab(p.page, "Send");
  await button(p.page.getByRole("list", { name: "Members" }), new RegExp(`^${other.name}:`)).click();
};
const weekend = () => [0, 6].includes(new Date().getDay());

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

  "invite-and-rooms": {
    title: "Open an invite, keep your Rooms, leave one",
    async run({ step, alice, bob }) {
      const a = await alice();
      let b;
      await step("Bob, not signed in, opens the invite link and sees who saved him a Desk", async () => {
        const page = await (await a.page.context().browser().newContext()).newPage();
        await page.goto(a.link);
        await seen(page.getByRole("heading", { name: "Alice saved you a Desk" }), "the invite page");
        await seen(button(page, "Sign in with Google"), "the Sign in button");
        await page.context().close();
        b = await bob(a);
      });
      await step("Alice renames the Room and makes a new invite link", async () => {
        const sheet = await settings(a, "This Room");
        await sheet.getByRole("textbox", { name: "Room name" }).fill("Night owls");
        await button(sheet, "Rename").click();
        await seen(sheet.getByText("Renamed."), "Renamed.");
        a.page.once("dialog", (d) => d.accept());
        await button(sheet, "Make a new invite link").click();
        await seen(sheet.getByText("New invite link made."), "the new link");
        await closeSettings(a);
        await seen(b.page.getByRole("heading", { name: "Night owls" }), "the new name on Bob's screen");
      });
      await step("Alice goes to My Rooms and back into hers", async () => {
        await button(await settings(a, "Account"), "Sign out").waitFor();
        await a.page.getByRole("link", { name: "My Rooms" }).click();
        await a.page.getByRole("link", { name: "Night owls" }).click();
        await seen(a.page.getByRole("heading", { name: "Night owls" }), "the Room again");
      });
      await step("Bob leaves the Room", async () => {
        const sheet = await settings(b, "Account");
        b.page.once("dialog", (d) => d.accept());
        await button(sheet, "Leave Room").click();
        await seen(b.page.getByRole("heading", { name: "Your Rooms" }), "My Rooms");
        await seen(b.page.getByText("No Rooms yet."), "no Rooms left");
        await seen(button(a.page.getByRole("list", { name: "Members" }), "Invite a friend"), "Alice alone again");
      });
    },
  },

  "home-page": {
    title: "Look at the home page before signing in",
    async run({ step, alice }) {
      const a = await alice();
      const origin = new URL(a.link).origin;
      await step("Alice signs out and sees the home page", async () => {
        const sheet = await settings(a, "Account");
        await button(sheet, "Sign out").click();
        await seen(a.page.getByRole("heading", { name: "What you can do here" }), "the home page");
      });
      await step("She reads how Mitsein grew", async () => {
        await a.page.getByRole("link", { name: "See how Mitsein grew" }).click();
        await a.page.waitForURL(`${origin}/changelog.html`);
        await seen(a.page.getByRole("heading").first(), "the changelog");
      });
    },
  },

  "welcome-and-guide": {
    title: "Take the welcome tour and read the guide",
    async run({ step, alice }) {
      const a = await alice({ welcome: false });
      await step("Alice picks a look and asks to be shown around", async () => {
        await button(a.page, "That's me").click();
        await button(a.page, "Show me around").click();
        await seen(button(a.page, "Next"), "the first bubble");
      });
      await step("She reads through to the end of the basics", async () => {
        for (let n = 0; n < 8 && !(await button(a.page, "What else is there?").isVisible()); n++) await button(a.page, "Next").click();
        await button(a.page, "What else is there?").click();
        await seen(a.page.getByRole("group", { name: "Activities" }), "the things to do");
      });
      await step("She looks at Fishing", async () => {
        await button(a.page.getByRole("group", { name: "Activities" }), "Fishing").click();
        await seen(button(a.page, "Try it out"), "the Fishing demo");
      });
      await step("She opens the guide with the ? button", async () => {
        await a.page.keyboard.press("Escape");
        await button(a.page, "How to use Mitsein").click();
        await seen(a.page.getByRole("group", { name: "Guide" }), "the guide");
      });
      await step("She asks to be shown a section", async () => {
        await a.page.getByRole("group", { name: "Guide" }).getByRole("button", { name: "Show me", exact: true }).first().click();
        await seen(button(a.page, "Skip").or(button(a.page, "Done")), "the walkthrough", WALK);
      });
    },
  },

  "focus-choices": {
    title: "Choose how long to Focus, say what you're on, end early",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      await step("Alice says what she is working on and picks 50 / 10", async () => {
        await tab(a.page, "Timer");
        await a.page.getByRole("textbox", { name: "Working on" }).fill("Thesis chapter 2");
        await a.page.getByRole("textbox", { name: "Working on" }).press("Enter");
        await button(a.page, "50 minutes of Focus, 10 of Break").click();
        await startFocus(a);
        await until(async () => (await signMin(a.page)) === 50, "the sign doesn't say 50 min");
      });
      await step("Bob sees it beside her name", async () => {
        await tab(b.page, "Send");
        await seen(b.page.getByRole("button", { name: /^Alice:.*Thesis chapter 2/ }), "her line on Bob's screen");
      });
      await step("Alice wants to end early and keeps going", async () => {
        await button(a.page.getByRole("tabpanel"), "End Focus early").click();
        await seen(a.page.getByText("End your Focus with 50 minutes left?"), "the question");
        await sleep(700);
        await button(a.page, "Keep going").click();
        await gone(a.page.getByText("End your Focus with"), "the question");
      });
      await step("This time she stops", async () => {
        await button(a.page.getByRole("tabpanel"), "End Focus early").click();
        await sleep(700);
        await button(a.page, "Just stop").click();
        await gone(sign(a.page), "the Focus sign");
      });
      await step("Alice sets her own Lengths", async () => {
        await button(a.page, "Custom: choose your own Lengths").click();
        await a.page.getByRole("spinbutton", { name: "Focus minutes" }).fill("40");
        await a.page.getByRole("spinbutton", { name: "Break minutes" }).fill("8");
        await button(a.page, "Save").click();
        await seen(a.page.getByText("Saved", { exact: true }), "Saved");
      });
      await step("Alice starts a Focus with no end and takes a Break when she is done", async () => {
        await button(a.page, /^No end:/).click();
        await startFocus(a);
        await db.patch(`rooms/${a.id}/timers/${a.uid}`, { startedAt: Date.now() - 37 * MIN, endsAt: Date.now() + 143 * MIN });
        await until(async () => (await signMin(a.page)) === 37, "the sign doesn't count up to 37 min");
        await button(a.page.getByRole("tabpanel"), "Take a Break").click();
        await running(a, "break");
      });
      await step("After focusing together, This week shows their time", async () => {
        await db.put(`rooms/${a.id}/timers/${a.uid}`, { phase: "none", focusMin: 25, breakMin: 5 });
        await button(a.page, "25 minutes of Focus, 5 of Break").click();
        await startFocus(a);
        await joinFocus(b, a);
        await setTimers([a, b], 25, 2000);
        await seen(a.page.getByText(/^Focused together:/), "This week's total", 15_000);
      });
    },
  },

  "follow": {
    title: "Follow a friend into their Focus and Break",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      await step("Alice taps Bob and follows him", async () => {
        await pick(a, b);
        await button(a.page, `Follow ${b.name}`).click();
        await seen(button(a.page, `Following ${b.name} · Stop`), "Following Bob");
      });
      await step("Bob starts a Focus and Alice is in it too", async () => {
        await startFocus(b);
        await seen(sign(a.page), "Alice's Focus sign");
      });
      await step("The Focus ends and Bob sits at the Pond, so Alice goes along", async () => {
        await setTimers([a, b], 25, 2000);
        for (const p of [a, b]) await running(p, "break").catch(async () => until(async () => (await timerOf(p)).endsAt <= Date.now(), `${p.name} is still focusing`));
        for (const p of [a, b]) await button(p.page.getByRole("group", { name: "Your Focus is done" }), "Close").click({ timeout: 15_000 });
        await goTo(b, "garden");
        await use(b.page, "pond");
        await seen(a.page.getByRole("group", { name: "Fishing" }), "Alice fishing too", WALK);
      });
      await step("Alice stops following", async () => {
        await tab(a.page, "Send");
        await button(a.page, `Following ${b.name} · Stop`).click();
        await gone(button(a.page, `Following ${b.name} · Stop`), "Following");
      });
    },
  },

  "gestures": {
    title: "Kiss, Hug, fill a friend's Mug, sip and refill",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      await step("Alice sends a Smile and a Marshmallow", async () => {
        await tab(a.page, "Send");
        await button(a.page, `Send Smile to ${b.name}`).click();
        await button(a.page, `Send Marshmallow to ${b.name}`).click();
        await seen(button(b.page, /^Sent to you, /), "Bob's bell");
      });
      await step("Alice walks over to hug Bob", async () => {
        await button(a.page, `Hug ${b.name}: walk over`).click();
        await until(async () => Object.values((await db.get(`rooms/${a.id}/events`)) ?? {}).some((e) => e.kind === "hug"), "no hug was stored");
        await sleep(2000);
      });
      await step("Then a Kiss", async () => {
        await seen(a.page.locator(`button[aria-label="Kiss ${b.name}: walk over"]:not([disabled])`), "Alice back at her Desk", WALK);
        await button(a.page, `Kiss ${b.name}: walk over`).click();
        await sleep(2500);
      });
      await step("Alice refills Bob's Mug with cocoa", async () => {
        await seen(a.page.locator(`button[aria-label="Fill Mug ${b.name}: walk over"]:not([disabled])`), "Alice free again", WALK);
        await button(a.page, `Fill Mug ${b.name}: walk over`).click();
        await button(dialog(a.page, "Choose drink"), /^Hot cocoa,/).click({ timeout: WALK });
        await until(async () => (await db.get(`rooms/${a.id}/mugs/${b.uid}/drink`)) === "cocoa", "Bob's Mug has no cocoa", WALK);
      });
      await step("Bob takes a sip", async () => {
        const level = async () => (await db.get(`rooms/${a.id}/mugs/${b.uid}/level`)) ?? 8;
        const before = await level();
        // Ignored while Alice still has the Mug, so tap again.
        await until(async () => {
          await b.page.locator('[aria-label^="Your Mug"]').dispatchEvent("click");
          await sleep(3000);
          return (await level()) < before;
        }, "no sip was taken", 60_000);
      });
      await step("Bob drinks some water and refills his Bottle at the station", async () => {
        const level = async () => (await db.get(`rooms/${a.id}/bottles/${b.uid}/level`)) ?? 5;
        await until(async () => {
          await b.page.locator('[aria-label^="Your Water Bottle"]').dispatchEvent("click");
          await sleep(3000);
          return (await level()) < 5;
        }, "no water was drunk", 40_000);
        await use(b.page, "water");
        await until(async () => (await level()) === 5, "the Bottle wasn't filled", WALK);
      });
    },
  },

  "chat": {
    title: "Chat in private and as a group",
    async run({ step, alice, bob, carol }) {
      const a = await alice();
      const b = await bob(a);
      const say = async (p, text) => {
        await p.page.getByRole("textbox", { name: "Message" }).fill(text);
        await p.page.getByRole("textbox", { name: "Message" }).press("Enter");
      };
      await step("Alice writes to Bob", async () => {
        await tab(a.page, "Chat");
        await say(a, "Tea after this one?");
        await tab(b.page, "Chat");
        await seen(b.page.getByText("Tea after this one?"), "her message on Bob's screen");
      });
      await step("Bob answers", async () => {
        await say(b, "Yes please");
        await seen(a.page.getByText("Yes please"), "his answer");
      });
      await step("Carol joins, and there is a group chat for all three", async () => {
        const c = await carol(a);
        await a.page.getByRole("tab", { name: /^(Group|Everyone)/ }).click();
        await say(a, "Welcome Carol!");
        await tab(c.page, "Chat");
        await c.page.getByRole("tab", { name: /^(Group|Everyone)/ }).click();
        await seen(c.page.getByText("Welcome Carol!"), "the message on Carol's screen");
      });
    },
  },

  "away": {
    title: "Appear Away, miss things, find them on return",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      await step("Bob appears Away", async () => {
        await tab(b.page, "Send");
        await button(b.page, "Appear Away").click();
        await seen(a.page.getByRole("button", { name: /^Bob:.*Away/ }), "Bob Away on Alice's screen");
        await button(b.page, "Appearing Away, tap to appear Online").click();
      });
      await step("Bob closes the page and his Character sleeps", async () => {
        await b.page.goto("about:blank");
        await seen(a.page.getByRole("button", { name: /^Bob:.*Offline/ }), "Bob Offline", 40_000);
      });
      await step("Alice sends him a Heart and is offered words to tell him", async () => {
        await pick(a, b);
        await button(a.page, `Send Heart to ${b.name}`).click();
        await seen(a.page.getByText(/Tell Bob|Bob is offline|Bob's away/i), "the ready words", 8000);
      });
      await step("Bob comes back and finds it waiting", async () => {
        await b.page.goto(`${new URL(a.link).origin}/?as=bob#/r/${a.id}`);
        await seen(button(b.page, "Dismiss"), "the Inbox card", 15_000);
      });
      await step("He reacts to it", async () => {
        await b.page.getByRole("button", { name: /^Thanks: Heart/ }).first().click();
        await gone(button(b.page, "Dismiss"), "the card");
      });
    },
  },

  "couch-and-football": {
    title: "Spend a Break on the Couch, with the Football and the Radio",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      await step("Both start a Break and sit on the Couch", async () => {
        await breaks(a, b);
        for (const p of [a, b]) await use(p.page, "couch");
        await sleep(3000);
      });
      await step("Alice taps the Couch again and they hold hands", async () => {
        const bubble = dialog(a.page, "Together");
        await until(async () => (await bubble.isVisible()) || (await use(a.page, "couch"), await sleep(500), bubble.isVisible()), "the Couch offers nothing", 20_000);
        await button(bubble, "Hold hands").click();
        for (const p of [a, b]) await seen(p.page.locator(".scene .cuddle"), `hands held on ${p.name}'s screen`);
      });
      await step("Bob kicks the Football", async () => {
        await use(b.page, "football");
        await sleep(4000);
        const before = JSON.stringify(await db.get(`rooms/${a.id}/football`));
        await use(b.page, "football");
        await until(async () => JSON.stringify(await db.get(`rooms/${a.id}/football`)) !== before, "the ball didn't move", WALK);
      });
      await step("Alice taps the floor and walks over", async () => {
        const stage = await a.page.locator(".scene").boundingBox();
        await a.page.mouse.click(stage.x + stage.width * 0.5, stage.y + stage.height * 0.62);
        await until(async () => (await db.get(`rooms/${a.id}/places/${a.uid}`)) || (await timerOf(a)).activity === "stand", "she didn't walk", 8000);
      });
      await step("Bob picks a track on the Radio", async () => {
        await use(b.page, "radio");
        await dialog(b.page, "Choose a track").locator(".radio-track:not(.now)").first().click({ timeout: WALK });
        await until(async () => db.get(`rooms/${a.id}/radio`), "no track was stored");
      });
    },
  },

  "games-table": {
    title: "Leave a board game out and take turns",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      const board = (p) => dialog(p.page, "Games table");
      const open = async (p) => {
        await use(p.page, "table");
        await seen(board(p), `${p.name}'s board`, WALK);
      };
      const drop = async (p, column, pieces) => {
        await button(board(p), `Drop a piece in column ${column}`).click();
        await until(async () => (await db.get(`rooms/${a.id}/gamesTable/log`))?.length === pieces, `move ${pieces} didn't land`);
      };
      await step("Alice sets out Drop four", async () => {
        await open(a);
        await button(board(a), /^Drop four/).click();
        await seen(board(a).getByText("as soon as a friend sits down"), "Alice waiting");
        await button(board(a), "Close").click();
      });
      await step("Bob sits down and moves", async () => {
        await open(b);
        await button(board(b), "Sit down and start").click();
        await drop(b, 1, 1);
        await button(board(b), "Close").click();
        await seen(button(a.page, "Games table, your turn"), "the mark over the table", 15_000);
      });
      await step("They play until Bob gets four in a row", async () => {
        await open(a);
        await drop(a, 2, 2);
        await open(b);
        for (let n = 3; n <= 5; n += 2) {
          await drop(b, 1, n);
          await drop(a, 2, n + 1);
        }
        await drop(b, 1, 7);
        await seen(board(b).getByText("You got four in a row!"), "Bob's win");
      });
      await step("Alice starts Othello", async () => {
        await button(board(a), /^Othello/).click();
        await seen(board(a).getByText("Your turn. Tap a dot."), "Alice to move");
        await board(a).getByRole("button", { name: /^Play row/ }).first().click();
        await seen(board(b).getByText("Your turn. Tap a dot."), "Bob to move");
      });
    },
  },

  "pool": {
    title: "Play Pool",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      const table = (p) => dialog(p.page, "Pool");
      const state = () => db.get(`pool/${a.id}/state`);
      await step("Bob starts a Break and picks Pool at the Arcade", async () => {
        await startBreak(b);
        await arcade(b, /^Pool/);
        await button(table(b), "Join Red").click();
      });
      await step("Alice takes the saved seat", async () => {
        await sitDown(a);
        await seen(button(table(a), "Leave Blue"), "Alice in Blue", 15_000);
      });
      await step("Bob starts the match", async () => {
        await button(table(b), "Start").click();
        await until(async () => (await state())?.phase === "play", "the match didn't start");
      });
      await step("The player whose turn it is breaks", async () => {
        const up = (await state()).turn === a.uid ? a : b;
        const before = JSON.stringify(await state());
        await table(up).getByRole("group", { name: "Pool" }).focus();
        await up.page.keyboard.down(" ");
        await sleep(700);
        await up.page.keyboard.up(" ");
        await until(async () => JSON.stringify(await state()) !== before, "no shot was stored", 15_000);
        await sleep(5000);
      });
      await step("Bob ends the match", async () => {
        await button(table(b), "End the match").click();
        await button(table(b), "Really end it?").click();
        await seen(table(b).getByText("Called off"), "the match called off");
      });
    },
  },

  "table-football": {
    title: "Play Table Football",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      const table = (p) => dialog(p.page, "Table Football");
      const state = () => db.get(`flick/${a.id}/state`);
      await step("Bob picks Table Football and joins Red", async () => {
        await startBreak(b);
        await arcade(b, /^Table Football/);
        await button(table(b), "Join Red").click();
      });
      await step("Alice takes the saved seat and Bob starts", async () => {
        await sitDown(a);
        await seen(button(table(a), "Leave Blue"), "Alice in Blue", 15_000);
        await button(table(b), "Start").click();
        await until(async () => (await state())?.phase === "play", "the match didn't start");
      });
      await step("The first flick", async () => {
        const up = (await state()).turn === a.uid ? a : b;
        const before = JSON.stringify(await state());
        await table(up).getByRole("group", { name: "Table Football" }).focus();
        await up.page.keyboard.press("2");
        await up.page.keyboard.press("Enter");
        await until(async () => JSON.stringify(await state()) !== before, "no flick was stored", 15_000);
        await sleep(5000);
      });
    },
  },

  "tower": {
    title: "Pull blocks from the Tower",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      const tower = (p) => p.page.getByRole("group", { name: "Tower", exact: true });
      const seq = async () => (await db.get(`rooms/${a.id}/tower/seq`)) ?? 0;
      await step("Both pick the Tower on their Break", async () => {
        await breaks(a, b);
        for (const p of [a, b]) await arcade(p, /^Tower/);
        for (const p of [a, b]) await seen(tower(p), `${p.name}'s Tower`, WALK);
      });
      await step("The first player picks a block and pulls", async () => {
        const before = await seq();
        await until(async () => {
          for (const p of [a, b]) {
            await tower(p).focus();
            await p.page.keyboard.press("ArrowUp");
            await sleep(300);
            await p.page.keyboard.press(" ");
          }
          return (await seq()) > before;
        }, "no block was pulled", 20_000);
      });
      await step("Alice goes back to the Room", async () => {
        await button(a.page, "◂ Back to Room").click();
        await gone(tower(a), "the Tower");
      });
    },
  },

  "desk-hop": {
    title: "Hop across the office",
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

  "garden": {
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

  "farm": {
    title: "Look after the animals",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      const bubble = (p) => p.page.locator(".animal-bubble");
      const open = async (p, id) => {
        await use(p.page, `animal-${id}`);
        await seen(bubble(p), "the animal's bubble", WALK);
      };
      await step("Both go through the Gate to the Farm", async () => {
        for (const p of [a, b]) await goTo(p, "farm");
      });
      await step("Alice pets Clover and Bob does too", async () => {
        await open(a, "cow-1");
        await open(b, "cow-1");
        await button(bubble(a), "Pet").click();
        await button(bubble(b), "Pet").click();
        await seen(bubble(b).getByText(/petted Clover together/), "petting together");
      });
      await step("Alice throws Clover a ball", async () => {
        await button(bubble(a), "Play").click();
        await seen(bubble(a).getByText(/off after the ball/), "Clover fetching");
      });
      await step("Alice gives Clover a name of her own", async () => {
        await button(bubble(a), "Rename").click();
        await bubble(a).getByRole("textbox").fill("Buttercup");
        await button(bubble(a), "Save").click();
        await seen(bubble(a).getByText("Buttercup", { exact: true }), "the new name");
      });
      await step("Bob feeds her a carrot", async () => {
        await bubble(b).getByRole("button", { name: /^Feed Buttercup carrot/ }).click();
        await seen(bubble(b).getByText(/^Fed today by/), "the feeding");
      });
      await step("After more Focus she has milk, and Alice collects it", async () => {
        await addFocus(a, 500);
        await bubble(a).locator('[data-act="collect"]').click({ timeout: WALK });
        await until(async () => Object.values((await db.get(`rooms/${a.id}/pantry`)) ?? {}).some((x) => x.kind === "milk"), "no milk in the Pantry");
      });
      await step("After five days of company, Buttercup follows Alice", async () => {
        await db.put(`rooms/${a.id}/bonds/${a.uid}/cow-1`, { days: 5, on: "2020-01-01" });
        await seen(bubble(a).getByText(/follows you around the Farm/), "the bond");
      });
    },
  },

  "fishing": {
    title: "Fish at the Pond",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      const panel = a.page.getByRole("group", { name: "Fishing" });
      await step("Alice turns on Easy mode", async () => {
        await (await settings(a, "You")).getByRole("checkbox", { name: "Easy mode" }).check();
        await closeSettings(a);
      });
      await step("On a Break she sits down at the Pond", async () => {
        await startBreak(a);
        await goTo(a, "garden");
        await use(a.page, "pond");
        await seen(button(panel, "Cast"), "the line", WALK);
      });
      await step("She casts, and something bites", async () => {
        await button(panel, "Cast").click();
        await seen(button(panel, "Hook it!"), "a bite", 20_000);
        await a.page.keyboard.press(" ");
      });
      await step("She pulls it in", async () => {
        await until(async () => {
          for (let cast = 0; cast < 400; cast++) {
            if (await button(panel, "Keep").isVisible()) return true;
            const again = button(panel, "Cast again");
            if (await again.isVisible()) await again.click();
            else if ((await button(panel, "Hook it!").isVisible()) || (await a.page.locator(".fish-net.on").isVisible())) await a.page.keyboard.press(" ");
            await sleep(120);
          }
        }, "never landed a fish", 90_000);
      });
      await step("She keeps it", async () => {
        await sleep(600);
        await button(panel, "Keep").click();
        await seen(panel.getByText("Kept in the Pantry."), "the catch kept");
      });
      await step("Bob reads the biggest catch on the Pond's sign", async () => {
        await goTo(b, "garden");
        await use(b.page, "sign");
        await seen(b.page.locator(".popup").getByText(/cm/), "the sign", WALK);
      });
    },
  },

  "cooking": {
    title: "Cook a Dish and serve it to a friend",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      const pot = a.page.getByRole("group", { name: "Cooking pot" });
      await step("On a Break Alice goes to the Campfire", async () => {
        await startBreak(a);
        await goTo(a, "garden");
        await use(a.page, "campfire");
        await seen(pot, "the pot", WALK);
      });
      await step("She puts in a carrot and a tomato", async () => {
        await pot.getByRole("button", { name: /Carrot/ }).first().click();
        await pot.getByRole("button", { name: /Tomato/ }).first().click();
        await button(pot, "Cook").click();
        await seen(button(pot, "Cook more"), "the Dish", 15_000);
      });
      await step("She serves it at Bob's Desk", async () => {
        await button(pot, "Done").click();
        await goTo(a, "room");
        await pick(a, b);
        await a.page.getByRole("tabpanel").locator('[data-kind="serve"]').click();
        await until(async () => db.get(`rooms/${a.id}/dishes/${b.uid}`), "no Dish on Bob's Desk", WALK);
      });
      await step("Bob takes a bite", async () => {
        const left = async () => JSON.stringify(await db.get(`rooms/${a.id}/dishes/${b.uid}`));
        const before = await left();
        await sleep(6000);
        await b.page.getByRole("button", { name: /^(Eat|Your Dish|.*, on your Desk)/i }).first().dispatchEvent("click");
        await until(async () => (await left()) !== before, "no bite was taken", WALK);
      });
    },
  },

  "letters": {
    title: "Leave a Letter for the morning",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      const mailbox = async (p) => {
        await goTo(p, "garden");
        await use(p.page, "mailbox");
        await seen(dialog(p.page, "Mailbox"), "the Mailbox", WALK);
      };
      await step("Alice writes to Bob and tucks in a carrot", async () => {
        await mailbox(a);
        await button(dialog(a.page, "Mailbox"), "Write a Letter").click();
        const form = dialog(a.page, "Write a Letter");
        await form.getByRole("textbox", { name: "Your Letter" }).fill("Good morning. I saved you a carrot.");
        await form.getByText("Enclose something from the Pantry").click();
        await form.getByRole("button", { name: /Carrot/ }).first().click();
        await button(form, "Send").click();
        await seen(a.page.getByText(/^Sent\./), "Sent", 10_000);
      });
      await step("Morning comes, and Bob hears of it", async () => {
        const envelopes = `letters/${a.id}/${b.uid}/envelopes`;
        const [id] = Object.keys(await until(() => db.get(envelopes), "no envelope was stored"));
        await db.patch(`${envelopes}/${id}`, { opensAt: Date.now() - 1000 });
        await seen(b.page.getByRole("button", { name: /^Read the Letter from Alice/ }), "word of the Letter", 20_000);
      });
      await step("Bob opens it", async () => {
        await b.page.getByRole("button", { name: /^Read the Letter from Alice/ }).first().click();
        await seen(b.page.getByText("Good morning. I saved you a carrot."), "her words", WALK);
      });
      await step("He throws it away", async () => {
        const letter = dialog(b.page, "Letter");
        await button(b.page, "Delete").click();
        await button(b.page, "Delete for good").click();
        await gone(letter, "the Letter");
      });
    },
  },

  "merchant-and-decorating": {
    title: "Trade with the Merchant and decorate",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      const today = new Date().getDay(), visiting = today === 3 || today === 4;
      await step(visiting ? "Alice trades with the Merchant" : "The Merchant is away, and its trail says when it comes back", async () => {
        await give(a, "carrot", "carrot", "carrot", "tomato", "tomato", "tomato", "sunflower", "sunflower", "sunflower", "wool", "wool");
        await goTo(a, "garden");
        await use(a.page, "merchant");
        if (visiting) {
          await a.page.getByRole("button", { name: /^Trade for the/ }).first().click({ timeout: WALK });
          await button(a.page, "Decorate").first().click();
        } else await sleep(12_000);
      });
      await step("The Room owns some decorations, and Alice chooses Decorate", async () => {
        for (const kind of ["wall-painting", "rug-daisy", "desk-duck"]) await db.put(`rooms/${a.id}/decorations/${kind}`, { at: Date.now(), by: a.uid });
        await a.page.keyboard.press("Escape");
        await goTo(a, "room");
        await tab(a.page, "Timer");
        if (!(await button(a.page, "Done").isVisible())) await button(a.page.getByRole("tabpanel"), "Decorate").click();
        await seen(a.page.locator("[data-mark]"), "the dashed places");
      });
      await step("She hangs the painting and puts the duck on her Desk", async () => {
        await a.page.locator('[data-mark^="wall"]').first().click();
        await button(a.page, "Little landscape").click();
        await a.page.locator('[data-mark="desk"]').click({ timeout: WALK });
        await button(a.page, "Rubber duck").click();
        await button(a.page, "Done").click();
        await until(async () => (await db.get(`rooms/${a.id}/deskDecor/${a.uid}`)) === "desk-duck", "the duck wasn't saved");
        await seen(b.page.locator('.scene .decor-desk[data-kind="desk-duck"]'), "the duck on Bob's screen");
      });
    },
  },

  "festival": {
    title: "Take part in the weekend's Festival",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      const popup = a.page.getByRole("group", { name: "The festival" });
      if (!weekend()) {
        await step("On a weekday there is no Festival in the Garden", async () => {
          await goTo(a, "garden");
          await gone(thing(a, "festival"), "a Festival");
        });
        return;
      }
      await step("Alice finds the Festival in the Garden", async () => {
        await give(a, "carrot", "tomato");
        await goTo(a, "garden");
        await use(a.page, "festival");
        await seen(popup, "the Festival", WALK);
      });
      await step("She takes part, and the Room gets a keepsake", async () => {
        const part = popup.getByRole("button", { name: /^Add / }), wish = popup.getByRole("textbox", { name: "Your wish" });
        await until(async () => (await part.first().isVisible()) || (await wish.isVisible()) || (await popup.locator(".item").first().isVisible()), "nothing to give");
        if (await part.first().isVisible()) await part.first().click();
        else if (await wish.isVisible()) {
          await wish.fill("A calm new week");
          await button(popup, "Release lantern").click();
        } else {
          await popup.locator(".item").first().click();
          await popup.locator('[data-act="give"]').click();
        }
        await seen(popup.getByText(/The Room has a new Decoration/), "the keepsake", 15_000);
      });
      await step("Bob comes by and sees what she gave", async () => {
        await goTo(b, "garden");
        await use(b.page, "festival");
        await seen(b.page.getByRole("list", { name: "Taken part" }), "who has taken part", WALK);
      });
    },
  },

  "collection": {
    title: "Look back in the Collection, Season goals and scrapbook",
    async run({ step, alice, bob }) {
      const a = await alice();
      await bob(a);
      const book = dialog(a.page, "Collection");
      const open = async () => {
        await use(a.page, "book");
        await seen(book, "the Collection", WALK);
      };
      const turnTo = async (text) => {
        for (let n = 0; n < 40 && !(await book.getByText(text).first().isVisible()); n++) await a.page.keyboard.press("ArrowRight");
        await seen(book.getByText(text), String(text), 2000);
      };
      await step("Alice harvests something, and it is new in the Collection", async () => {
        await goTo(a, "garden");
        await addFocus(a, 600);
        await use(a.page, "plot-1");
        await button(a.page, "Harvest").click({ timeout: WALK });
        await seen(a.page.getByText("New in the Collection: Sunflower"), "the new find", 15_000);
        await goTo(a, "room");
      });
      await step("She opens the tome", async () => {
        await open();
        await seen(book.getByText(/You've found/), "what she has found");
      });
      await step("The crops page says who found each first", async () => {
        await turnTo(/First: /);
      });
      await step("This week's Season goals", async () => {
        await turnTo(/^Keep 3 fish|^Keep \d+ fish/);
      });
      await step("The scrapbook", async () => {
        await turnTo(/The Room opened/);
      });
    },
  },

  "make-it-yours": {
    title: "Change the Room, your Character and your settings",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      await step("Alice moves the Room to the beach", async () => {
        await button(await settings(a, "This Room"), "Beach").click();
        await until(async () => (await db.get(`rooms/${a.id}/meta/theme`)) === "beach", "the theme wasn't stored");
        await closeSettings(a);
      });
      await step("She gives her Character a new base and a hat", async () => {
        const sheet = await settings(a, "You");
        await button(sheet, "Change look").click();
        const wardrobe = dialog(a.page, "Wardrobe");
        await button(wardrobe, "dog").click();
        await wardrobe.getByRole("tab", { name: "Head" }).click();
        await wardrobe.getByRole("group", { name: "Head" }).getByRole("button").nth(1).click();
        await button(wardrobe, "Done").click();
      });
      await step("She adds her birthday, today, and there is a cake", async () => {
        const now = new Date(), two = (n) => String(n).padStart(2, "0");
        const sheet = dialog(a.page, "Settings");
        await sheet.getByRole("combobox", { name: "Birthday month" }).selectOption(two(now.getMonth() + 1));
        await sheet.getByRole("combobox", { name: "Birthday day" }).selectOption(two(now.getDate()));
        await sheet.getByRole("group", { name: /birthday/i }).or(sheet.locator("section", { hasText: "Birthday" })).first().getByRole("button", { name: "Save" }).click();
        await closeSettings(a);
        await seen(b.page.getByRole("img", { name: "Alice's birthday" }).or(b.page.locator('[aria-label="Alice\'s birthday"]')), "the cake on Bob's screen");
      });
      await step("She makes the text bigger and picks another panel look", async () => {
        const sheet = await settings(a, "You");
        await sheet.getByRole("group", { name: "Text size" }).getByRole("button").last().click();
        await sheet.getByRole("group", { name: "Panels" }).getByRole("button").nth(1).click();
      });
      await step("She has usable things highlighted", async () => {
        await dialog(a.page, "Settings").getByRole("checkbox", { name: "Highlight things you can use" }).check();
        await closeSettings(a);
      });
      await step("She sets the Room's time zone", async () => {
        const sheet = await settings(a, "This Room");
        await sheet.getByRole("combobox", { name: "Time zone" }).selectOption("Europe/Berlin");
        await button(sheet.locator("form").filter({ has: a.page.getByRole("combobox", { name: "Time zone" }) }), "Save").click();
        await seen(sheet.getByText("Time zone saved."), "saved");
      });
      await step("She sets a Jam link, and Bob can join it", async () => {
        const sheet = dialog(a.page, "Settings");
        await sheet.getByRole("textbox", { name: "Jam link" }).fill("https://open.spotify.com/socialsession/abc123");
        await button(sheet, "Set").click();
        await seen(sheet.getByText("Jam link set."), "set");
        await closeSettings(a);
        await seen((await settings(b, "This Room")).getByRole("link", { name: "Join jam" }), "Join jam on Bob's screen");
      });
    },
  },

  "phone-list": {
    title: "See a friend on the phone's list",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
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
      await step("Alice leaves, and her row says when she was last seen", async () => {
        await a.page.goto("about:blank");
        await seen(row.getByText(/^Last seen/), "Last seen", 15_000);
      });
    },
  },

  "tome-secrets": {
    title: "Find the tome's secret",
    async run({ step, alice, bob }) {
      const a = await alice();
      const b = await bob(a);
      const tap = async (p) => {
        for (let n = 0; n < 3; n++) {
          await use(p.page, "book");
          await sleep(150);
        }
      };
      await step("Alice taps the tome three times, quickly", async () => {
        await tap(a);
        await until(async () => db.get(`rooms/${a.id}/party/taps/${a.uid}`), "the taps weren't counted");
        await sleep(1500);
      });
      await step("In Doom Castle it takes both of them", async () => {
        await button(await settings(a, "This Room"), "Doom Castle").click();
        await closeSettings(a);
        await sleep(1500);
        await tap(a);
        await tap(b);
        await until(async () => db.get(`rooms/${a.id}/meta/ritual`), "the ritual didn't start", 15_000);
        await sleep(4000);
      });
    },
  },
};
