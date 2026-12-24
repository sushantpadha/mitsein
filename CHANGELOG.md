# Changelog

All notable changes to Mitsein are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and releases are tagged `vMAJOR.MINOR.PATCH`. See `docs/release.md` for how to cut one.

## [Unreleased]

### Added

- **A first-time welcome and walkthroughs.** Someone new to Mitsein sees a short welcome that says what it is for, then "Show me around" (five bubbles pointing at their Desk, Timer, the Break, a friend or the invite link, and the music button) or "I'll look around myself". Every section of the **?** guide has its own walkthrough of one to three bubbles, started by "Show me" there, and, for those who took the tour, shown by itself the first time they get there on a Break or with no timer. Never during a Focus, over another popup or a game, and at most one a visit. What was seen is kept on this device for each person, so a second device shows the welcome again. Others in the Room see nothing of it.
- **The tome has a secret.** Tap it three times quickly, and everyone in the Room sees a show of 22 to 28 seconds, with music. Your Room's Characters are in it: they dance in Lofi, throw snowballs in Christmas, surf in Beach, light sparklers under fireworks on the Rooftop, and come back dressed as Dwight in the Office.
- **A new Room, Doom Castle:** stone walls, a throne in place of the Couch, and masks on everyone. Pick it in Room settings. Its tome has a bigger secret that takes two of you, each tapping it three times within 30 seconds of the other, with its own music. It leaves the Room changed until you pick another theme.
- **A new Room, Rooftop:** the city at sunset, with string lights, a water tank and washing on the line. Pigeons land now and then, sometimes in pairs, and planes pass; you hear both, in a Focus too. Pick it in Room settings.
- **A menu of things to do**, after the tour: the Arcade (Tower, Desk Hop, Pool and Football), the Garden, the Farm, fishing, cooking, Letters, the Merchant, festivals and the Collection, each with a short looping demo (one still picture with reduced motion).
- **Accessibility** in Settings, with a new switch, "Highlight things you can use": what you can use right now glows with a slow pulse (steady with reduced motion), Plots too, and it follows a Focus starting or ending. Off by default, saved on this device. Easy catch moved there and keeps its setting.
- **Arcade:** Football, a flicking game between two teams, from the Arcade's "Choose a minigame" list. Red and Blue each have three round players and share one small ball on a pitch with steep cut corners and a bulge in the middle of each long side, so a bank shot takes some working out. The teams take one flick each in turn: pick one of your players, pull back from it and let go, and it shoots the other way, harder the further you pull (let go close to it to cancel). A ball over a goal line scores, own goals too, and everything goes back to the kick-off with the team that conceded flicking first. First to 3 goals wins; after 120 flicks the team ahead wins, and a level game goes to the next goal. Touch, mouse and keys work, and the pitch stands upright on a phone. Anyone else on a Break can pick it to watch. A Member who starts a Focus or goes Offline is skipped, and a team left empty ends it with no winner.
- **Arcade:** Pool, eight ball for two teams on one table, from the Arcade's "Choose a minigame" list. Red and Blue have solids and stripes, a foul gives the other team the white ball anywhere, and clearing your group then potting the 8 ball wins. One game is the match. Aim with the mouse or a finger, then hold the strength slider and let go at the right moment: it swings faster the longer you hold. Keys work too (arrows, Space). The table is bigger, and stands upright on a phone. The shooter's screen works out the roll and every screen shows that result. Sounds are in Effects.

- **A bell in the top bar** lists the last 20 things sent to you this session (who, what, when), and any Action still waiting for your Reaction, with a React button. The bell turns gold with a red count when something is new, and clears when you open it. In a Focus there is only the dot.
- **Tap a friend's Character** to open the send menu on them, with everything the Send tab can send them. The side panel folds away while the menu is open. It starts no walk, works by keyboard and on a phone, and closes with Escape.

### Changed

- **Books open flat on a wide screen:** the Collection and the Merchant show two facing pages with a spine between them (a single page on a phone), turned a spread at a time with a leaf that folds over the spine, and a soft rustle you hear only on your own device ("Book: page turn" in Sounds).
- **The menu of things to do always follows the welcome**, however you leave it, once nothing else is up. It has a "Later" button, and every activity and each Arcade game has "Try it out", which walks you there and starts it (offering a Break where it needs one). Open the list again with "Things to do" in the "?" guide.
- The Collection and the Merchant are now books: one page at a time, with chapters on the first page, turned by the arrows, the arrow keys or a swipe. No more scrolling.
- The guide, the walkthroughs, the home page and many notes are rewritten in a friendlier, plainer voice.
- **Easier to read:** cream paper with darker text by day and a deeper night, one more pixel between letters, and more room between lines.
- The side panel is about 10% wider on desktop.
- The Send tab has the same small icons and tight rows as the menu on a friend's Character.
- The Press Start 2P font is gone. Anyone who had picked it gets m6x11, and so does the logo.
- The text bubble that floated over a Character with an unreacted Action is gone; the bell has it. The heart, hug or drink still flies and pops on the Characters.
- Football and Pool share the lobby, scoreboard, winner screen and the code that keeps a stuck turn moving.
- Sounds have separate toggles for Effects, Music and Ambience. Office, Beach, Cold Christmas and Doom Castle each play their own background loop, including during Focus. A new sound button beside the music button mutes the loop, and the Rooftop's pigeons and planes, and on a Break the effects too. It turns back on when a Break starts. The Music (before "Lofi") starts by itself when your Focus starts and stops when it ends, whatever you pressed before. The Focus loops (Rain, Café, Fireplace, Wind) and the rain and wind heard outside are gone; the weather you see stays.
- **Outlines now say what you can use:** a bold dark outline round everything usable (machines, Couch, Radio, Arcade, Door and Gates, Desks, Pond, Campfire, Pantry, Mailbox, Merchant, festival things and every animal, chicks too), and a thinner grey one on scenery you can't use, in all three scenes.
- Things you can use are also a touch brighter than the scenery.
- The radio is now a classic boombox.
- In Cold Christmas, the tree stands in the right corner with the gifts under it, and no longer covers the Arcade.
- The Collection is now a floating tome over a rune circle, high on the back wall right of the window, in place of the book on a stand. It glows when there is a new find.
- The Layout Editor button is now named "Copy for Agent".
- **Quicker taps (#88):** a tap on your Mug or Water Bottle, or a "Drink water" sent to you, starts the sip at once, not after the working motion under way (up to 3 s, 6 s at the plant). The Arcade's list, the pot, the Plot and animal bubbles and the fishing line open the moment your walk ends, not on the next look. The Pond and the Campfire no longer wait for the database before you walk there.

- **Farm:** Pet shows a paw stroking the animal's head. Play throws a ball that the animal fetches and brings back, the same on every screen. Pet and Play wait until it is back.

### Fixed

- A profile saved with an Accessory that doesn't exist can no longer stop the Room from drawing for everyone.

### Removed

- The Focus Plant on the shelf by the window. Crops and animals still grow with the Room's Focus time.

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
