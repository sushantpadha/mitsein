# Changelog

All notable changes to Mitsein are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and releases are tagged `vMAJOR.MINOR.PATCH`. See `docs/release.md` for how to cut one.

## [Unreleased]

First tagged release will be `v0.1.0`. It covers everything below.

### Changed

- Simplified the Room screen (#27).
  - Tabs are now Send, Timer and Chat. The Me tab is gone.
  - Settings moved behind a ⚙ button in the header: Character, Sounds, Room and Account. It opens as a side drawer on wide screens and a bottom sheet on narrow ones.
  - Character editing opens as a full-screen Wardrobe, one group at a time.
  - Reset link, Leave Room and Sign out are grouped under Danger in Account.
  - The Timer tab has one primary button for the likeliest next step. Focus and Break lengths are collapsed.
  - Send holds one grid: Virtual Actions, then the Physical Actions.
  - Per-effect sound toggles are collapsed under Advanced. The sound groups are now Effects, Lofi and Focus music (formerly Ambient).
  - Zoom uses pinch and Ctrl+wheel in place of the − and + buttons. A reset button shows while zoomed.

### Added

- Tap your own Mug or Water Bottle on the stage to take a sip. Tap the Refill Machine or Water Station to refill.
- A Jam link chip in the header, shown once a Member sets a Jam link.
- An Away toggle next to your own chip in the Member strip.
- "Join X's Break" offers float over the stage.

### Removed

- The Me section of the Actions tab (Drink, Drink water, Refill Mug, Refill Water Bottle). The same actions are on the stage.

## Before tagging

Work before the first tag is not itemised here. Notable features already in the app: shared Rooms for up to four Members, Characters with Accessories, Virtual and Physical Actions with Reactions and an Inbox, Drinks and the Refill Machine, Focus and Break timers with Break Activities, Group and Pair Chat, Room themes, sound effects, lofi tracks and Focus music, a Room Jam link, Pop out, and the signed-out demo Room.
