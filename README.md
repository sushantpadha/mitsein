# Mitsein

Mitsein is a small shared pixel-art room for keeping someone company while you each work on your own thing. Up to four people join a Room, each sits at their own Desk, and the Room shows who is there, who is focused and who is on a break. It runs in the browser and installs as a web app on phones.

![Mitsein in use](docs/demo.gif)

## Features

- **Rooms.** You create a Room and invite up to three others with a share link. Members stay part of the Room between visits.
- **Characters.** Each Member picks a cat, dog or octopus, a colour and a few accessories.
- **Presence.** Characters show whether their Member is online, away or offline. Offline Characters fall asleep at their Desk.
- **Desks.** Each Desk has a monitor, notebook, plant, Mug and Water Bottle. Seated Characters type, write, drink and water the plant.
- **Drinks.** Mugs and Water Bottles drain as Characters drink. You refill your own at the Refill Machine or Water Station, or walk over and refill someone else's.
- **Actions.** You can send small gestures to another Member. Some fly across the Room as pixel icons, and others make your Character get up and walk over.
- **Inbox.** Actions you miss wait in an Inbox until you react to them or dismiss them. Repeats of the same Action are bundled together.
- **Focus timer.** Each Member runs their own focus timer.
- **Breaks.** Starting a Break invites the others to join. People on a Break share one end time and can sit on the Couch, kick the Football around or stand.
- **Chat.** Every pair of Members has a private chat. A group chat opens once a third Member joins.
- **Themes.** A Room can switch between a few backdrops, such as a lofi night room, an office, Christmas and a beach.
- **Notifications.** You get a system notification for new Actions while a Mitsein tab is open in the background.

## How it works

Mitsein is a static site with no server of its own. It talks directly to Firebase: Google sign-in for accounts and the Realtime Database for sync and presence, all on the free Spark plan. Access control lives in `database.rules.json`. See `docs/adr/` for the reasoning behind this.

Because there is no server, notifications only arrive while a Mitsein page is open. iOS and closed tabs get none, so missed Actions wait in the Inbox instead.

## Usage

Open the site, sign in with Google and create a Room. Copy the invite link and send it to the people you want in the Room. Each of them signs in, picks a Character and takes a Desk.

From there, click a Character to send them an Action, start a focus timer or a Break from the side panel, and open the chat to talk.

## Development

You need Node and the Firebase CLI (installed as a dev dependency).

```sh
npm install
npm run dev:emu     # Firebase emulators + Vite on http://localhost:5173
npm test            # vitest against the emulators
npm run build       # typecheck and build into dist/
```

In development you can sign in without Google by adding `?as=<name>` to the URL, for example `?as=alice`. Open the same Room as two names in two browsers to test multiplayer.

`scripts/doctor.sh` checks the dev setup. `scripts/deploy.sh` deploys the database rules and the site to production.

More docs:

- `GLOSSARY.md` defines the terms used in the code and docs.
- `docs/specs/` holds the feature specs.
- `docs/ui-polish.md` covers UI debugging and the `?edit` layout editor.
