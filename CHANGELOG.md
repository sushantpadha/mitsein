# Changelog

All notable changes to Mitsein are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and releases are tagged `vMAJOR.MINOR.PATCH`. See `docs/release.md` for how to cut one.

## [Unreleased]

## [v0.1.0] - TBD

First release. `scripts/release.sh` fills in the date.

### Added

- **Rooms** for up to four Members, with a share link, Room rename, link reset and Leave Room. Each Member has a fixed Desk.
- **Characters:** a cat, dog or octopus Base, a tint, and Accessories for head, face and neck.
- **Presence:** Online, Away (idle, hidden or chosen) and Offline, with Characters asleep at an Offline Member's Desk.
- **Desks and working motions:** monitor, keyboard, notebook, plant, Mug and Water Bottle. Seated Characters type, write, drink and water the plant.
- **Actions:** Virtual Actions that fly between Characters, and Physical Actions (Kiss, Hug, Fill Mug, Fill water) where a Character walks over. Reactions, an Inbox for missed Actions, and Bundles of repeats.
- **Drinks:** eight Drinks per Mug, the Refill Machine and Water Station, and refilling someone else's Mug or Bottle. Tap your own Mug or Bottle on the stage to sip, and the machine or station to refill.
- **Focus and Break timers** with per-Member lengths, shared Break end times, Break Invitations (a "Join X's Break" offer over the stage), and Break Activities (Couch, Football, Stand).
- **Chat:** a Pair Chat for every pair and a Group Chat once a third Member joins, with unread cues.
- **Room themes:** Lofi night, Punder Meowfflin office, Christmas and Beach.
- **Sound:** effects, Lofi tracks and Focus music loops that play during your Focus, with a volume control and per-device settings.
- **Jam link:** a shared listening link for the Room, shown as a chip in the header.
- **Alerts** for new Actions, an installable web app, Pop out into an always-on-top mini window, an Away toggle beside your own chip, and a signed-out home page with a live demo Room.

### Changed

- Simplified the Room screen (#27).
  - Tabs are Send, Timer and Chat.
  - Settings sit behind a ⚙ button: Character, Sounds, Room and Account. It opens as a side drawer on wide screens and a bottom sheet on narrow ones.
  - Character editing opens as a full-screen Wardrobe, one group at a time.
  - Reset link, Leave Room and Sign out are grouped under Danger in Account.
  - The Timer tab has one primary button for the likeliest next step. Focus and Break lengths are collapsed.
  - Per-effect sound toggles are collapsed under Advanced.
  - Zoom uses pinch and Ctrl+wheel. A reset button shows while zoomed.
