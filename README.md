<p align="center">
  <img src="docs/brand/logo.svg" alt="Mitsein: a pixel cat and a blue octopus at a night window, beside the word Mitsein in pixel blackletter" width="640">
</p>

<p align="center"><b>A tiny pixel room where you keep someone company while you both get on with your day.</b><br>
<a href="https://sushantpadha.github.io/mitsein/">Open Mitsein</a></p>

> **Mitsein** (German, *mit* "with" + *sein* "being") is Heidegger's word for *being-with*. In *Being and Time* he argues that we are never simply alone: we always exist alongside others, and even solitude is just a thin, deficient kind of being-with. You can be with someone without talking, without doing the same thing, even from another city. That quiet, side-by-side presence is what this project tries to put on a screen.

![Two Characters working at their Desks in a Mitsein Room](docs/demo.gif)

## What it is

Mitsein is a shared room for two to four people, usually a couple or close friends who live apart. Each of you sits at your own Desk as a little cat, dog or octopus. You don't have to call, and you don't have to talk. You just open the Room and see that the other person is there: typing, sipping coffee, watering their plant, or asleep at their Desk because they've gone offline.

When you want more than presence, it's one click away: send a Heart, walk over for a Hug, refill their Mug, start a Break together on the Couch, or head out to the Garden.

## New here?

If a friend sent you a link, sign in, pick a Character and leave the page open. That's enough: they can see you're there. When you want to work, start a Focus or join theirs. When it ends, take a Break together, or play some music from the corner of the Room. Everything else is an optional side quest.

[How to use Mitsein](docs/guide.md) starts with just that, then explains each side quest and minigame for anyone who wants to explore. The same guide is behind the **?** button in the Room.

## Features

**Being there**
- **Rooms** hold up to four Members. Make one, share the invite link, and it stays yours between visits.
- **Characters**: pick a cat, dog or octopus, a colour and a few accessories.
- **Presence**: Characters show who is online, away or offline. Offline ones nod off at their Desk.
- **Desks** come with a monitor, keyboard, mouse, notebook, plant, Mug and Water Bottle, and seated Characters type, write, drink and water the plant on their own.
- **Walking**: with no timer or on a Break, tap the floor to walk there, or tap a thing to walk over and use it. "Go to" lists the places, so the keyboard works too.
- **Birthdays**: add a day and month to a Room, and on the day your Desk gets a cake and a banner.

**Small gestures**
- **Actions**: send a Smile, Heart or Marshmallow that flies across the Room, or get up and walk over for a Kiss or a Hug.
- **Drinks** drain as Characters sip. Tap the Refill Machine or Water Station and your Character fetches the drink from your Desk and fills it, or refill someone else's.
- **Inbox**: Actions you miss wait for you, with repeats bundled together, and so do Letters and Dishes you were served.
- **Chat**: a private chat for every pair, plus a group chat once a third Member joins.

**Working side by side**
- **Focus timer**: everyone runs their own, or joins someone else's to share its end time.
- **Working on**: a short line saying what you're working on, on your chip and on a sign at your Desk.
- **This week**: how long you focused together with each Member since Monday.
- **Breaks**: start one and the others are invited. Everyone on Break shares an end time and can hang out on the Couch, kick the Football around, stand, listen to the Radio together, play minigames at the Arcade, or fish and cook in the Garden.
- **Music**: play or pause tracks at any time, just for you. They also play by themselves during your Focus.
- **Follow** someone to copy their Focus and Break, and to walk where they go on it.
- **Themes**: switch the Room between a lofi night room, an office, Christmas and a beach. Lighting follows your own clock from dawn to night. Each week is a new season and each day has its own weather, the same for everyone in the Room.
- **Notifications** for new Actions while a Mitsein tab is open in the background, and, if you turn them on, for someone coming Online, starting a Break or inviting you, or a Letter arriving.
- **Installable** as a web app on phones.

**Side quests in the Garden and the Farm**
- **Crops**: plant seeds in six Plots. They grow as the Room focuses, a daily watering or rain helps, nothing wilts, and the harvest goes into a shared Pantry. Each season brings two more crops.
- **The Farm**: through a Gate in the Garden live three hens, two cows and two sheep. Pet them and play with them any time you can walk. They grow as the Room focuses, then give eggs, milk and wool, and a daily treat from the Pantry helps. None of them ever goes hungry.
- **Fishing**: on a Break, tap when the fish swims over the net to pull in one of sixteen kinds. There is an Easy catch setting.
- **Cooking**: on a Break, put two or three things from the Pantry in the pot, then serve the Dish to someone or eat it yourself.
- **Letters**: they open the next morning, and only the reader can open them. Tuck in something from the Pantry.
- **Collection**: an album of every crop, fish and Dish the Room has found and what the Farm gave, and who found it first.
- **Merchant and Decorations**: a snail visits on Wednesdays and Thursdays and trades pieces for the Room, the Garden and your Desk.
- **Festivals**: each season's week ends with one, from Blossom Picnic to Snow Day. Take part any time that weekend, and the Room gets a keepsake.

## Using it

1. Open [Mitsein](https://sushantpadha.github.io/mitsein/) and sign in with Google.
2. Create a Room and send the invite link to your people.
3. Each of them signs in, picks a Character and takes a Desk.

Then click a Character to send them an Action, use the side panel for your focus timer or a Break, and open Chat to talk.

## How it works

Mitsein is a static site with no server of its own. The browser talks straight to Firebase: Google sign-in for accounts, and the Realtime Database for sync and presence, all on the free Spark plan. Access control lives in [`database.rules.json`](database.rules.json), and the reasoning is in [`docs/adr/`](docs/adr/).

The Room is drawn with plain DOM and SVG sprites in vanilla TypeScript, built with Vite.

One catch of having no server: notifications only arrive while a Mitsein page is open. Closed tabs and iOS get none, which is why missed Actions wait in the Inbox.

## Development

You need Node. The Firebase CLI comes in as a dev dependency (its emulators also need Java).

```sh
npm install
npm run dev:emu     # Firebase emulators + Vite on http://localhost:5173
npm run test:fast   # unit and in-memory tests, no emulators
npm test            # all tests, against the emulators
npm run check:sandbox  # load every sandbox scene on desktop and phone sizes
npm run build       # typecheck and build into dist/
```

In development you can skip Google sign-in by adding `?as=<name>` to the URL, for example `?as=alice`. Open the same Room as two names in two browsers to test multiplayer.

`?sandbox` on the dev server opens ready-made Rooms held in memory, with no emulators or sign-in.

- `scripts/doctor.sh` checks the dev setup.
- `scripts/deploy.sh` deploys the database rules and the site to production.
- `scripts/brand.mjs` rebuilds the logo, app icons and link-preview image (`docs/brand/`, `public/icons/`, `public/logo.svg`, `public/og.png`).

More docs: [`docs/guide.md`](docs/guide.md) for players, [`GLOSSARY.md`](GLOSSARY.md) for the terms used in code and docs, and [`docs/ui-polish.md`](docs/ui-polish.md) for UI debugging and the `?edit` layout editor.

## Credits

The wordmark is set in [Jacquard 12](https://fonts.google.com/specimen/Jacquard+12) by The Soft Type Project Authors (SIL Open Font License 1.1), rasterised to pixels so no font is needed to show it.

Interface fonts: [m6x11](https://managore.itch.io/m6x11) by Daniel Linssen (the default), [Monogram](https://datagoblin.itch.io/monogram) by datagoblin (CC0), [Departure Mono](https://github.com/rektdeckard/departure-mono) by Helena Zhang and [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) by CodeMan38 (both SIL Open Font License 1.1).

Music: five lofi tracks from [OpenGameArt](https://opengameart.org) (CC0), listed in [`public/audio/CREDITS`](public/audio/CREDITS).
