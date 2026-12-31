<p align="center">
  <img src="docs/brand/logo.svg" alt="Mitsein: a pixel cat and a blue octopus at a night window, beside the word Mitsein in pixel blackletter" width="640">
</p>

<p align="center"><b>A tiny pixel room where you keep someone company while you both get on with your day.</b><br>
<a href="https://sushantpadha.github.io/mitsein/">Open Mitsein</a></p>

> **Mitsein** (German, *mit* "with" + *sein* "being") is Heidegger's word for *being-with*. In *Being and Time* he argues that we are never simply alone: we always exist alongside others, and even solitude is just a thin, deficient kind of being-with. You can be with someone without talking, without doing the same thing, even from another city. That quiet, side-by-side presence is what this project tries to put on a screen.

![Two Characters working at their Desks in a Mitsein Room](docs/demo.gif)

## What it is

Mitsein is a shared room for two to four people, usually a couple or close friends who live apart. Each of you sits at a Desk as a cat, a dog or an octopus. You open the Room and see that the other person is there: typing, sipping coffee, or asleep at their Desk because they went offline. You don't have to call or talk.

To start, open [Mitsein](https://sushantpadha.github.io/mitsein/), choose **Sign in with Google**, then name your Room under **Create a Room** and press **Create**. Send your friend the invite link. If a friend sent you a link, sign in, pick a Character and leave the page open.

## Features

**Be together**

- **See who's around.** Characters type, sip and doze at their Desks, so you know at a glance who is online, away or offline, and what they're working on.
- **Focus side by side.** Run your own timer or join a friend's, then take your Break together. You can see how long you've focused together, this week and in all.
- **Send something small.** Tap a friend to send a Heart, bring them a coffee or walk over for a Hug. The bell keeps whatever they send you.
- **Sit close.** Two on the Couch can hold hands, lean in or share a blanket.
- **Talk when you want to.** Each pair has a private chat, and a Letter arrives the next morning.

**Take a Break**

- **Play at the Arcade.** Build the Tower, run Desk Hop, or split into two teams for Pool or Table Football. At the Games table, a game of Othello or Drop four waits for your next turn.
- **Go outside.** Grow crops in the Garden, fish in the Pond, cook over the Campfire, and look after hens, cows and sheep on the Farm, who you can name. Nothing wilts or goes hungry.
- **Find things.** Fill the Collection, trade with the snail who visits midweek, and celebrate a festival every weekend. The same tome keeps your Room's Scrapbook and weekly Season goals, and has a secret too.

**Make it yours**

- **Pick a Room.** There are seven: Lofi night, the Punder Meowfflin office, Christmas, Beach, Doom Castle, Rooftop and the Eclipse Observatory. Light follows your clock, and the weather and seasons change.
- **Set the mood.** Lofi music plays during your Focus, and most Rooms have small sounds of their own. You can turn either off.
- **Dress up.** Choose a cat, a dog or an octopus and give it a hat. Decorate your Desk, the Room and the Garden.

New here? A short tour shows you around the first time you come in.

[How to use Mitsein](docs/guide.md) explains each one. The same guide is behind the **?** button in the Room.

## How it works

Mitsein is a static site on GitHub Pages, written in TypeScript with no UI framework and built with Vite. It has no server of its own. The browser talks straight to Firebase, which handles Google sign-in and the Realtime Database on the free plan.

There are three scenes: the Room, the Garden and the Farm. Each is plain DOM with pixel art drawn as SVG. The Garden's and Farm's art loads separately, so the Room opens sooner.

The Room syncs in three steps:

1. Every open page watches the Room's data in the database.
2. When you do something, your page writes a small change, such as "Break started" or "walked here". Firebase sends it to everyone else.
3. Each page works out the picture from that data and the shared server time. Crop growth, weather and the animals' positions are calculated this way, so everyone sees the same Room.

When you lose your connection, Firebase marks you offline. The [database rules](database.rules.json) decide who may read and write what. They keep strangers out of a Room, but they trust friends to play fair ([why](docs/adr/0004-rules-do-not-enforce-fair-play.md)).

Having no server has one cost: notifications only arrive while a Mitsein page is open.

## Development

You need Node, and Java for the Firebase emulators.

```sh
npm install
npm run dev:emu        # emulators and the site on http://localhost:5173
npm run test:fast      # tests that need no emulators
npm test               # all tests, on the emulators (stop dev:emu first)
npm run check:sandbox  # opens every sandbox scene at desktop and phone size
npm run build          # type-checks and builds into dist/
```

Add `?as=alice` to the local URL to skip Google sign-in, and open the same Room as `?as=bob` in a second browser to try it with two people. `?sandbox` lists ready-made Rooms that need no emulators.

These docs have the details:

- [Codebase notes](docs/agents/codebase.md): code layout, testing and known traps.
- [Glossary](GLOSSARY.md): the terms used in the code and docs.
- [Decisions](docs/adr/): why there is no server, why the Room is DOM and SVG, and others.
- [UI polish](docs/ui-polish.md): browser checks and the layout editor.
- [Releases](docs/release.md) and the [changelog](CHANGELOG.md).

## Credits

The wordmark is set in [Jacquard 12](https://fonts.google.com/specimen/Jacquard+12) by The Soft Type Project Authors (SIL Open Font License 1.1), rasterised to pixels so no font is needed to show it.

Interface fonts: [m6x11](https://managore.itch.io/m6x11) by Daniel Linssen (the default), [Monogram](https://datagoblin.itch.io/monogram) by datagoblin (CC0) and [Departure Mono](https://github.com/rektdeckard/departure-mono) by Helena Zhang (SIL Open Font License 1.1).

Music: five lofi tracks from [OpenGameArt](https://opengameart.org) (CC0). The other audio files were made for Mitsein. [`public/audio/CREDITS`](public/audio/CREDITS) lists them all.
