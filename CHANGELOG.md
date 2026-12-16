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
- **Auto refill:** the Drink choice at the coffee machine refills the same Drink by itself after 60 seconds with no taps or keys.
- **Arcade:** the minigames play in their own game screen, away from the Room. In the Room, their players stand at the Arcade cabinet with their game's icon overhead. One Break button, Play minigames, walks you to the Arcade and pops every minigame with its icon.
- **Tower:** a Break Activity in its own Tower Room, with a huge block tower that stays up between Breaks. Members stand around it and take turns pulling a block with a steady-hand meter and stacking it on top. A fall scatters the blocks until someone rebuilds it. The Room keeps its best height.
- **Desk Hop:** a Break Activity and a two-player endless hopper played on the Desk monitor. Hop across rolling chairs, paper planes and coffee spills, Leap over trouble, outrun the Roomba, and hop onto a knocked-down teammate to revive them. Everyone in a run plays the same world live, and each Member's best score is kept. Each player's view follows their own Character, not the run's leader.
- **Follow:** tap a Member, then Follow in the Send tab. You join their Break and do what they do on it, including their minigame, until you tap Stop.
- **Focus together:** when someone is on a Focus, the Timer tab offers Focus with them, sharing their end time. Follow joins their Focus too.
- **Working on:** set a short line in the Timer tab to say what you're working on. It shows on your chip, and as a small sign above your Desk while the pointer is over it.
- **Focus Plant:** a plant on a shelf by the window grows as the Room adds up Focus time, from a sprout at the start to flowers at 100 hours.
- **This week:** the Timer tab shows how long you focused together with the others since Monday, in total and with each Member.
- **More alerts:** in ⚙ Account, choose to be alerted when someone comes Online, starts a Break or invites you to one. Each is off until you turn it on, and saved per device.
- **Radio:** a Break Activity. Tap the radio in front of the Couch on your Break to see the Lofi tracks, with the playing one marked. Pick one to play it for everyone on that Break.
- **Arcade high scores:** tap the Arcade cabinet to see the Tower's best height and each Member's best Desk Hop run. The minigame list shows them too.
- **New look:** the interface is drawn in the Room's own pixel style. Panels are paper notes, the top bar is wood, and buttons press down. Colours come from one warm palette: cream paper by day, plum-brown with an amber lamp at dusk and night, following the Room's Lighting. Text uses the m6x11 pixel font. Amber means Focus, green Break and soft red Offline, and each Member has a colour on their chip, chat messages and sent Actions. Actions show as stickers in the Send tab and the Inbox. Member chips drop the Mug and Water Bottle, show new desktop and phone icons, and hold your Appear Away 💤 toggle in your own chip.
- **Appearance:** in ⚙ Settings, pick the interface font (m6x11, Monogram, Departure Mono or Press Start 2P), its size, and the panel theme: Paper notes, Farmhouse wood or Stone blocks. Sizes are whole multiples of each font's pixel grid, so text stays crisp. Saved per device.
- **Lighting:** the Room is tinted for dawn, dusk and night by your own clock, and untinted by day.

### Changed

- Simplified the Room screen (#27).
  - Tabs are Send, Timer and Chat.
  - Settings sit behind a ⚙ button: Character, Sounds, Room and Account. It opens as a side drawer on wide screens and a bottom sheet on narrow ones.
  - Character editing opens as a full-screen Wardrobe, one group at a time.
  - Reset link, Leave Room and Sign out are grouped under Danger in Account.
  - The Timer tab has one primary button for the likeliest next step. Focus and Break lengths are collapsed.
  - Per-effect sound toggles are collapsed under Advanced.
  - Zoom uses pinch and Ctrl+wheel. A reset button shows while zoomed.
- **Notebook:** a Character writing in its notebook turns side-on toward it, and the page stays on the Desk behind it.
