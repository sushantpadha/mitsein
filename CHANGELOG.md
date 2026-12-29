# Changelog

All notable changes to Mitsein are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and releases are tagged `vMAJOR.MINOR.PATCH`. See `docs/release.md` for how to cut one.

## [Unreleased]

### Changed

- **Place Decorations anywhere.** Any Member can drag owned pieces anywhere in the Room, Garden or Farm (walls, on furniture, or in walk paths), put them back in the tray, or nudge them with arrow keys in Decorate mode. Rugs always lie under people, and everything else stacks by depth and on top of furniture. Outside Decorate mode, pieces ignore taps. Desk-sized pieces still have their personal Desk spot and can be placed freely too. Existing placed pieces stay where they were.

## [v0.8.0] - 2026-12-29

Your own settings moved to your row, and the Radio holds Spotify Jams.

### Added

- **Volume bars.** Sounds now has Effects, Ambience and Music bars. Tap a channel's icon to mute or unmute it without losing its level.
- **Text size.** Pick Small, Normal or Large text under Appearance in Your settings.
- **Spotify Jams.** Open the Radio and expand Spotify Jams to save up to four Spotify links. Joining opens Spotify and silences Mitsein until you leave, with a note button at the top to reopen Jams and a badge on the Radio. The list updates live for everyone in the Room.
- **Next track.** Skip to the next track from the Radio popup.
- **Media keys.** Use keyboard, headset or lock screen controls to play, pause and skip Mitsein's music. During a Jam they stay with Spotify.
- **Resizable bottom panel.** On an upright phone, drag the handle above the Member list to resize it, or double-tap to reset.

### Changed

- **Split settings.** Your own settings moved to the gear on your row, with You, Appearance, Sounds and Account tabs. Shared Room settings sit behind the ⋮ button at the top.
- **Phone layout.** Narrow screens have a tighter top bar, tabs and rows, with two Members shown in full in the list.
- An Offline friend's row now says "Last online 2h ago" instead of "Last seen".
- The top bar, close, Reset zoom and Appear Away buttons now use pixel icons.
- **Spotify only for Jams.** Saved YouTube or other non-Spotify music links no longer show.

## [v0.7.0] - 2026-12-26

Sounds for every Room, and a tidier phone.

### Added

- New ambient sounds for every Room theme but the Rooftop, and for the Garden and the Farm, which follow the time of day, the weather and cooking.

### Changed

- **A tidier list of friends on phones.** Your phone now shows one row for each of you, with "Last seen" for anyone offline. Tap a row to see what they're working on, their device and where they are.

### Fixed

- Desk Hop no longer hits an error when your friend joins you while you're waiting for them.

## [v0.6.1] - 2026-12-26

### Changed

- The tour and guide now say how to put up a festival keepsake, and that Decorate appears once the Room has a decoration.

## [v0.6.0] - 2026-12-26

Easy mode for the games, and a round of fixes.

### Changed

- **Easy catch is now Easy mode**, under Accessibility in Settings. Besides easier fishing, it gives you a wider green zone in the Tower, more room to dodge in Desk Hop and a longer aim line in Pool. It stays on if you had it on.

### Fixed

- Joining a Focus with no end no longer fails when your device's clock is a little behind your friend's.
- A harvest, catch or Dish used straight away still counts towards the Season goals.
- The last game at the Games table stays on the board's page until you've seen how it ended, even after a rematch is under way.
- An update to Mitsein no longer clears the offline files of other apps on the same web address.
- Something you were doing together on the Couch no longer comes back after one of you gets up and sits down again.
- Opening the Collection book or the Merchant's shop over and over no longer slowly weighs Mitsein down.
- Picking a length and pressing Start straight away no longer leaves you without a Focus.
- Focus time is no longer lost if your connection fails just as it's being counted.
- If you joined a friend's Focus and then change your Lengths, you still share their Break.
- A Focus with no end that you joined now stops when your friend stops theirs or takes a Break.
- A Season goal, a first find or your hours together that fail to save are now tried again, and old Focus time is only tidied away once your hours together are saved.
- Leaving a Room no longer throws away Focus time whose hours together haven't saved. Join again within a week and they're saved.
- Leaving a Room no longer leaves its Characters' animations running in the background and slowing Mitsein down.

## [v0.5.0] - 2026-12-26

The Room fits your phone, and there's more to do together in it.

### Added

- **More ways to be close.** Two on the Couch can hold hands, lean in or share a blanket, and petting an animal at the same time is shared. Name the Farm's animals, and one you've petted or played with on five days follows you
- The Collection's tome now holds a **Scrapbook** of your Room: hours together, your longest day, first and biggest catch, first finds, and when the Room opened and each friend joined.
- **Season goals** in the same tome: grow, cook, fish and focus together during the week's Season. Each goal reached leaves a mark in the scrapbook.
- **A new Room, the Eclipse Observatory.** A domed window on a black sun, a star chart on the floor, and an orrery and telescope in the corners. Pick it in Room settings.
- A **Games table** in the Room, with 6 by 6 Othello and Drop four. The board stays out between Breaks, so you can each play a turn when you pass by, and a mark over the table says when it's yours.
- When your Break is over, a card asks whether you're ready for another Focus. When a friend starts one, you can join them from a card, even in a game.
- **25 / 5**, **50 / 10**, **No end** and **Custom** above Start Focus. Custom opens your own Lengths. A Focus with no end counts up until you press **Take a Break** or **Stop**.
- After 100 minutes of Focus in a row, the card at the end offers **Add 10 minutes** to your Break.
- On a phone, a bar under a game shows the time left and sends a Heart, Smile, Hug or Kiss, and opens Chat without leaving. On any screen, what friends send shows over the game.
- A newcomer picks their look first: an animal nobody has yet, and a colour.
- Desk Hop shows its controls before your first run, and says what knocked you over.
- When the friend you're sending to is offline, the Send tab offers **Tell <name>** to open your phone's share menu (or copy a message) with a link back to the Room.

### Changed

- **Decorate** marks each place in the Room and the Garden with a dashed outline to tap, in place of the list. **Done**, Back or Escape ends it.
- **Room**, **Garden** and **Farm** are at the top on a wide screen too. The **Go to** list under Timer is gone: tap a thing where it stands. **Decorate** stays in Timer.
- Your phone's **Back** button, and **Escape**, close whatever is on top: a popup, Settings or a game. With nothing open, Back goes to **My Rooms**, which is also under **Account** in Settings.
- The arrow beside the Room's name and Desk Hop's **Leave** are gone.
- Settings fills the phone and is split into **You**, **Sound**, **This Room** and **Account** tabs. Themes show as pictures, **Sign out** is a plain button, and **Reset link** is now **Make a new invite link**.
- On a phone, or any screen taller than it is wide, the Room stays one size. The Member boxes, cards and popups sit in a drawer under it, and **Room**, **Garden** and **Farm** sit above it beside the sound buttons. On its side, the Room fills the height with everything else beside it.
- Two people who press Start Focus within a minute of each other share one Focus. Joining a Focus shares its Break length too, and leaves your own lengths as they were.
- The Tower gets harder as it grows past 18 layers, and fills a phone's screen.
- The Arcade's Football is now called Table Football. Its rules and Pool's are three short lines each.
- Pickers for cooking, letters, festivals and trades show each kind once with a count, and the Merchant's offers each have their own **Trade** button, with the items picked for you.
- **Walk over** labels the Kiss and Hug where your Character goes to a friend.
- The welcome shows its menu of things to see only when you ask for it.
- The Room's occasional sounds and ambience vary a little in volume, pitch and side from one play to the next, and fade in and out instead of starting and stopping abruptly.
- **Join jam** takes only links to music and listening-together sites, such as Spotify, YouTube, Apple Music and SoundCloud. The page also limits which sites it loads from.

## [v0.4.0] - 2026-12-26

It's easier to invite a friend, stay in a game together and see a Focus through to the end.

### Added

- A new Room starts with a welcome basket: carrots and tomatoes in the Pantry, and a sunflower one watering from a friend short of ripe.
- When a friend opens Pool, Football or Desk Hop, you get a card with **Sit down** and **Not now**, and their lobby saves your seat.
- Desk Hop waits up to 20 seconds for your partner, with **Start alone**.
- The Timer tab adds **In all** under This week: the hours you've focused together, now kept for good.
- An invite link now tells your friend who saved them a Desk and what Mitsein is.
- Alone in a Room, **Invite a friend** sits next to your name, and Send and Chat offer the link too.
- A sign over the Room and the tab title count down your Focus in minutes, and a phone's screen stays awake for it.
- When a Focus runs out, a card says how long you focused, with whom, and what grew.

### Changed

- Everyone's box beside the Room is shorter: a dot and a greyed Character say who's here, a coloured square who's in a Focus or on a Break.
- The Pool table is bigger.
- **End Focus early** asks before it ends your Focus. **Focus with** and Follow no longer change a Focus that's running.

### Fixed

- After you reopen the page in the middle of a game, **Arcade** opens the list again, so you can get back to your match.
- "Try it out" for fishing opens even while the Garden is still loading.
- A Pool or Football match stays on screen when your Break runs out, with **Add 5 minutes**. The Tower stays too.
- Leaving the table, closing the tab or losing your connection only pauses a match. Only **End the match** ends it.
- The signed-out home page has a Sign in button under the logo, and "What you can do here" is readable again.
- A failed or blocked sign-in now says what happened and lets you try again.
- A new Focus or Break length now stays as you typed it until you press **Save**, which tells you when it's saved.
- **Join Alice's Break** no longer shows during your Focus, or when your Break already ends at the same time as theirs.

## [v0.3.1] - 2026-12-25

The story of the Room so far, in one place.

### Added

- Links between **My Rooms**, the home page and **How Mitsein grew**.
- **How Mitsein grew**, a page that tells the story in pictures, one release at a time. The link is at the bottom of the signed-out home page.

## [v0.3.0] - 2026-12-25

Two new games in the Arcade, two new Rooms, and a proper welcome for the friends you invite.

### Added

- **Football**, in the Arcade: two teams, Red and Blue, flick three players each at one small ball. Pull back from a player and let go, and it shoots the other way. The corners are cut off, so you can bank the ball round the other team. First to 3 goals wins, and after 120 flicks the team ahead does.
- **Pool**, in the Arcade: eight ball for two teams, with solids and stripes. Aim, hold the mouse button or the strength slider, and let go at the right moment. A foul gives the other team the white ball anywhere on the table.
- Football and Pool work with a mouse, a finger or the keyboard, and the table stands upright on a phone. Anyone on a Break can watch. A Member who starts a Focus or goes offline is skipped.
- **Two new Rooms.** Rooftop is the city at sunset, with string lights, washing on the line, and pigeons and planes that come by. Doom Castle has stone walls, a throne for a Couch, and a mask for everyone. Pick them in Room settings.
- **The tome is more than a book.** There's a half rubbed out note on its first page. Work out what it says, and everyone in the Room gets a surprise. In one of the Rooms it takes two of you.
- **A welcome for newcomers**, with a short tour of the Room. Each section of the **?** guide can also show you around with "Show me". What you've seen is kept on your device.
- **Things to do**, a menu of every activity with a small looping demo of each. "Try it out" walks you there and starts it. Open it again from the **?** guide.
- **A bell in the top bar** lists the last 20 things your friends sent you since you opened the Room, with a button to react. It turns gold when there's something new.
- **Tap a friend's Character** to send them something.
- **Room sounds.** The Office, Beach, Christmas and Doom Castle Rooms now have small sounds of their own that come by now and then, such as a stapler or a gull. You hear them during a Focus too. The new speaker button beside the music button turns them off, and Ambience in Settings does so for good.
- **Highlight things you can use**, under Accessibility in Settings, puts a soft glow on whatever you can use right now. Easy catch has moved there too.

### Changed

- **Easier to read:** cream paper, darker text, a deeper night, and more space between letters and lines. The side panel is about 10% wider on a desktop.
- **The Collection is now a floating tome** on the back wall. It and the Merchant's shop open as books with pages to turn, two at a time on a wide screen, and a soft rustle as you turn them.
- **Music** (called Lofi before) starts by itself when your Focus starts and stops when it ends. You can still play or pause it any time.
- **Farm:** Pet shows your paw stroking the animal, and Play throws a ball that it fetches and brings back.
- **Outlines show what you can use:** a bold dark one round things you can use, and a thin grey one round scenery. Things you can use are also a little brighter.
- **Quicker taps:** a sip starts at once, and lists and bubbles open the moment your walk ends.
- Popups open in the middle of the Room.
- The Send tab has smaller icons and tighter rows.
- The guide, the home page and many notes are rewritten in a friendlier voice.
- The radio is now a classic boombox, and the Christmas tree has moved to the right corner, where it no longer covers the Arcade.

### Fixed

- A profile saved with an Accessory that doesn't exist no longer stops the Room from drawing for everyone.

### Removed

- The Focus Plant by the window. Crops and animals still grow with the Room's Focus time.
- The Focus loops (Rain, Cafe, Fireplace and Wind) and the sound of rain and wind outside. You still see the weather.
- The bubble over a Character with something to react to. The bell has it now.
- The Press Start 2P font. Anyone who had picked it gets m6x11.

## [v0.2.0] - 2026-12-24

The Room opens up: you can walk around it, out to a Garden, and on to a Farm.

### Added

- **Walking:** with no timer or on a Break, tap the floor and your Character walks there, around the furniture. Tap a thing (the Couch, Football, Radio, Arcade, Refill Machine, Water Station or your own Desk) to walk over and use it. With no timer, the Couch, Football and Arcade offer to start a Break there. Everyone in the Room sees where you are.
- **Garden:** a second scene, through the Door on the Room's back wall. Actions, Kisses, Hugs, Fills and Follow work across scenes, and a Focus brings you back to your Desk.
- **Farm:** a third scene, through a Gate in the Garden's fence, with three hens, two cows and two sheep. Pet them or play with them as often as you like. They grow with the whole Room's Focus time, then give an egg every 100 minutes, milk every 200 or wool every 360. Feed each once a day from the Pantry to bring the next one 20 minutes closer, or 40 with its favourite food. They are never hungry or ill, and what they give waits until someone collects it.
- **Growing:** six Plots in the Garden, with free seeds. Crops grow with the whole Room's Focus time. Water each once a day, which helps more on someone else's, or let the rain do it. Nothing wilts. Carrot, tomato and sunflower grow all year, and each season adds two more crops.
- **Pantry:** a crate by the house that the whole Room shares. It holds 60 items and shows who grew, caught, cooked or collected each.
- **Fishing:** on a Break, cast at the Pond, tap when something bites, then tap whenever the fish is over the sliding net. Three good taps land most fish, and a perfect one counts twice. You have 12 seconds, and a miss takes off 3. The season, weather and time of day decide which of the 16 kinds bite. **Easy catch** in Settings gives a wider net, slower fish and more time.
- **Cooking:** on a Break, put two or three things from the Pantry in the pot at the Campfire. There are 16 recipes to find, and any other mix makes a Mystery Stew.
- **Serving a Dish:** carry one to someone's Desk from the Send tab, or serve yourself. It takes three bites, and your Character lifts the plate for each. Tap your Dish to take one.
- **Letters:** write up to 500 characters to another Member at the Mailbox, and tuck in something from the Pantry. A Letter opens at the reader's next 06:00 that is at least four hours away. Nobody can read it earlier or in their place.
- **Collection:** a book in the Room with every crop, fish, Dish and Farm item the Room has found, who found each first, and hints for the rest.
- **Merchant:** a snail with a shop on its shell, in the Garden on Wednesdays and Thursdays. It trades Decorations for things from the Pantry, and one woollen piece for wool.
- **Decorations:** pieces the Room owns, for nine places in the Room and the Garden and one on each Desk. Use "Go to: Decorate" or tap a place to put one up. Taking a piece down keeps it.
- **Festivals:** each weekend is a Blossom Picnic, Lantern Night, Harvest Feast or Snow Day, by the season. Each Member can take part once, and the first to do so wins the Room a Decoration.
- **Seasons and weather:** each week is a new season and each day has its own weather, the same for everyone in the Room. You can see it through the window, and hear rain and wind outside your own Focus.
- **Room time zone:** it sets when the Room's day starts. A new Room takes its creator's, and an older one that of the first Member to open it. Any Member can change it in Settings.
- **Birthdays:** set a day and month in Settings, which only Members of that Room can see. On the day, your Desk gets a cake and a banner.
- **Music button:** play or pause the music from the corner of the Room, with or without a timer. It is for you alone, and it shows when a track is loading or didn't load.
- **Guide:** a **?** button in the Room opens "How to use Mitsein". It starts with the little you need to hang out, then covers each side quest and minigame.
- **Folding side panel:** tap its arrow, or on a phone the open tab. On a phone it also makes way for popups and the fishing line, and comes back after.
- **Sounds** for footsteps, the end of a Kiss or a Hug, eating, planting, cooking, fishing and the Farm. Each has its own switch in Settings.
- **Reset look** in Settings, Appearance: back to the default font, size and panels.

### Changed

- The Break Activity buttons are now a "Go to" list. It is there with or without a timer and works from the keyboard. During a Focus you can still use the Refill Machine, Water Station and Radio.
- Kiss, Hug and Fill work on a Break too, and your Character walks to wherever the other person is.
- Follow also takes you to stand beside someone who walks somewhere on a Break.
- A Refill works from wherever you are. Your Character fetches the Mug or Water Bottle from your Desk, then goes to the machine.
- All walking has one speed.
- With no timer, tapping the Arcade shows the high scores together with the offer to start a Break.
- Popups share two looks: a bubble that points at a thing, and a titled box. A close button, Escape or a tap outside closes them. "While you were away" is now a box at the top of the Room that doesn't block anything.
- Drink sounds are louder.

### Removed

- Text sizes of 24 px and up. A device that had one saved gets the nearest smaller size.

### Fixed

- The Football draws behind or in front of Characters and furniture by where it stands, while rolling too.
- Text no longer spills out of buttons and panels, in any font, on phones and wide screens.
- If part of the app can't load, because you are offline or a newer version replaced it, a note offers to reload.
- A Room you've closed no longer keeps taking sips from your Mug and Water Bottle.

## [v0.1.0] - 2026-12-16

First release.

### Added

- **Rooms** for up to four Members, with a share link, Room rename, link reset and Leave Room. Each Member has a fixed Desk.
- **Characters:** a cat, dog or octopus Base, a tint, and Accessories for the head, face and neck.
- **Presence:** Online, Away (idle, hidden or chosen) and Offline. A Character sleeps at the Desk of an Offline Member.
- **Desks:** a monitor, keyboard, notebook, plant, Mug and Water Bottle. A seated Character types, writes, drinks and waters the plant.
- **Actions:** Virtual Actions fly between Characters. For Physical Actions (Kiss, Hug, Fill Mug, Fill water) a Character walks over. The Inbox keeps Actions you missed and bundles repeats. Actions show as stickers in the Send tab and the Inbox.
- **Drinks:** eight Drinks per Mug, a Refill Machine and a Water Station. Tap your own Mug or Bottle to sip and the machine or station to refill. You can also refill someone else's.
- **Auto refill:** the Drink choice at the coffee machine refills the same Drink after 60 seconds without a tap or key press.
- **Focus and Break timers** with a length per Member and a shared Break end time. A Break Invitation shows as a "Join X's Break" offer over the stage. Break Activities are the Couch, Football, Stand, Radio, Tower and Arcade.
- **Follow:** tap a Member, then Follow in the Send tab. You join their Focus or Break and do what they do, including their minigame, until you tap Stop.
- **Focus together:** when someone is on a Focus, the Timer tab offers to share their end time.
- **Working on:** a short line you set in the Timer tab. It shows on your chip and on a small sign above your Desk while the pointer is over it.
- **Focus Plant:** a plant on the shelf by the window grows with the Room's total Focus time, from a sprout to flowers at 100 hours.
- **This week:** the Timer tab shows how long you focused together with the others since Monday, in total and per Member.
- **Radio:** tap the radio in front of the Couch on a Break to see the Lofi tracks, with the playing one marked. Pick one to play it for everyone on that Break.
- **Arcade:** the minigames run in their own game screen. In the Room, their players stand at the Arcade cabinet with their game's icon overhead. The Play minigames button walks you to the cabinet. Tap the cabinet to see the high scores.
- **Tower:** a Break Activity in its own Tower Room. A block tower stays up between Breaks. Members stand around it and take turns pulling a block, using a steady-hand meter, and stacking it on top. A fall scatters the blocks until someone rebuilds it. The Room keeps its best height.
- **Desk Hop:** a co-op endless hopper played on the Desk monitor. Hop across rolling chairs, paper planes and coffee spills, Leap over trouble, outrun the Roomba, and hop onto a knocked-down teammate to revive them. Everyone in a run plays the same live world, each player's view follows their own Character, and each Member's best score is kept.
- **Chat:** a Pair Chat for every pair and a Group Chat once a third Member joins, with unread cues.
- **Room themes:** Lofi night, Punder Meowfflin office, Christmas and Beach.
- **Lighting:** the Room is tinted for dawn, dusk and night by your own clock.
- **Sound:** effects, Lofi tracks and Focus music loops that play during your Focus, with a volume control and per-device settings.
- **Jam link:** a shared listening link for the Room, shown as a chip in the header.
- **Alerts** for new Actions. In Account settings you can also turn on alerts for a Member coming Online, starting a Break or inviting you to one. Each is off by default and saved per device.
- **Pop out:** an always-on-top mini window.
- **Installable web app,** and a signed-out home page with a live demo Room.
- **New look:** the interface uses the Room's pixel style. Panels are paper notes, the top bar is wood, and buttons press down. Colours come from one warm palette: cream paper by day, plum-brown with an amber lamp at dusk and night. Amber means Focus, green means Break and soft red means Offline. Each Member has a colour on their chip, chat messages and sent Actions.
- **Appearance:** in Settings, pick the interface font (m6x11, Monogram, Departure Mono or Press Start 2P), its size, and the panel theme (Paper notes, Farmhouse wood or Stone blocks). Sizes are whole multiples of the font's pixel grid. Saved per device.

### Changed

- **Simpler Room screen (#27).**
  - The tabs are Send, Timer and Chat.
  - Settings open from a gear button as a side drawer on wide screens and a bottom sheet on narrow ones. Sections are Character, Sounds, Room and Account.
  - Character editing opens as a full-screen Wardrobe, one group at a time.
  - Reset link, Leave Room and Sign out sit under Danger in Account.
  - The Timer tab has one primary button for the likeliest next step. Focus and Break lengths are collapsed.
  - Per-effect sound toggles are collapsed under Advanced.
  - Zoom uses pinch and Ctrl+wheel. A reset button shows while zoomed.
  - Member chips drop the Mug and Water Bottle, show desktop and phone icons, and hold your Appear Away toggle.
- **Notebook:** a Character writing in its notebook turns side-on to it, and the page stays on the Desk behind it.
