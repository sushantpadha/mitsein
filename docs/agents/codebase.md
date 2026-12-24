# Codebase notes

How the code is laid out, how to test it, and the traps that have bitten past sessions. The hard rules are in `CLAUDE.md`.

## Traps

- **Realtime Database rules have no `numChildren()`.** The four-Member cap comes from the four fixed Desk slots.
- **Desk keys are numeric**, so a Room's `desks` can come back as an array. Treat it generically.
- **A CSS `transform` on `.character` breaks the idle animation.** Mirror the Desk element or the inner `svg`s instead.
- **A Focus that rolls into its Break is stored as an ended Focus.** `setBreakActivity` and `kickFootball` rewrite it as a Break in the same write, and the Football rule checks the timer after the write.
- **A `.validate` rule doesn't run on a delete.** A value that must never be deleted needs the guard in a `.write` above it (`meta/tz`, which a Member can change but not remove).
- **Only one Vite dev server per project.** A second one exits with "Found another Vite dev process". Serve any prototype page from the `dev:emu` server. `check:sandbox` makes its server through Vite's API, which takes no lock.
- **The emulator keeps old rules** until they are pushed. `scripts/doctor.sh` detects this and prints the fix.
- **Match Playwright role names exactly.** `getByRole` matches substrings unless you pass `exact: true`.
- **The service worker only serves offline from the second load.** Reload once after it registers before testing offline.
- **Restarting the emulators wipes their data.** Open browser tabs keep a stale sign-in and Room link, so their first load logs `permission_denied` and an auth 400. Reload from `?as=<name>`.
- **`person.see()` only re-checks when data changes.** For something derived from time alone (a Focus rolling into a Break), wait past that moment first, or pass `now`.

## Design rule

Anchor things where they touch the floor: centre a rug on the Couch's feet, not on its drawing. Everything on the floor gets `z-index` equal to its feet's `y`.

## Code layout

| File | Role |
|---|---|
| `src/room-client.ts` | The only module that knows about Rooms. It reads and writes through a Store and imports nothing from the database SDK. The main test seam. |
| `src/store.ts` | The Store interface: get, multi-path update, transaction, watch, new key, on-disconnect writes, server time. `Expect` is for writes the rules would refuse: Firebase ignores it, memory checks it. |
| `src/firebase-store.ts`, `src/memory-store.ts` | The Store on the Realtime Database, and in memory (`memoryServer`, one `connect()` per person, no security rules). |
| `src/clock.ts` | The one clock for "what time is it in the Room", settable. Code that needs that uses it or `client.now()`, never `Date.now()`. |
| `src/view-model.ts` | Pure: raw state + me + `now` gives what the UI shows: presence, Mug, Water Bottle, timer, Break Activity, Football, Inbox, Invitations, Desk spots. |
| `src/timers.ts` | Phase derivation and `BreakActivity`. A joined Break or Focus records its host in `joinedBreakOf` or `joinedFocusOf`. |
| `src/places.ts`, `src/paths.ts` | Places: the Room's solid map, when a Place counts, who stands where (`MemberView.where`, which the scene only draws) and where a tap lands. `paths.ts` is the pure grid search (`floor`, `nearest`, `findPath`). |
| `src/floor-tap.ts` | What counts as a floor tap, the marker, and the 4-a-second limit. |
| `src/things.ts` | The table of usable things (`roomThings`: tap box, where to stand, when it's allowed, what using it does), the "Go to" list, `canUse` and tap picking. A new thing is a new row. Pure. |
| `src/physical-walk.ts` | Where a Kiss, Hug or Fill walks: the giver's spot beside the receiver, the legs there and back, and what cuts a Kiss or Hug short. `across` and `frames` take a walk through the Door and the Gate. `footfall`: when my own step is heard, and on what. Pure; the scene plays it. |
| `src/garden/` | The Garden. `layout.ts` (pure, in the main bundle): the Door's two sides, every spot and prop position, the solid map, the `?edit` registrations. `scene.ts` and `garden-art.ts`: the drawing, a lazy chunk. `room-scene.ts` draws both scenes in one element; `data-in` says which scene an element belongs to, and no `data-in` means the Room. To add to the Garden: a position in `layout.ts` (and in `gardenSpots`), art in `garden-art.ts` drawn by `scene.ts`, a row in `gardenThings` (`things.ts`) once it does something, and its own module beside these. |
| `src/ways.ts` | How the three scenes join: the Door, the Farm Gate and which way leads where. Pure. |
| `src/farm/` | The Farm, laid out like the Garden. `layout.ts` (pure, in the main bundle): the Farm Gate's two sides, each animal's `STANDS`, the solid map, `?edit` registrations. `herd.ts` (pure): where each animal is, from the clock, so every screen agrees and nothing is stored; it comes to a Character nearby. `fetch.ts` (pure): the ball's trip (2, 3.5 or 6 s by species), where it lands (hashed from the thrower and `at`, so every screen agrees), the animal's and the ball's paths, and which throw counts (the earlier `at` of two whose trips overlap). `farmPlay/$uid` keeps only a Member's last play, so the Room client remembers each settled throw for its trip (`RoomState.throws`) and counts my own only once `playWith`'s write has been answered, as until then its `at` is a local guess. `calls.ts` (pure): which Farm sound plays when, the 500 ms limit and the background calls' timer. `growth.ts` (pure): `raise`, from the Focus total and `rooms/$room/farm/$animal`, and `mealFor`. `client.ts`: `collect`, `feed` and `playWith`, spread into the Room client. `playWith` writes only `farmPlay/$uid`, which others watch. `scene.ts`, `farm-art.ts`, `animal-art.ts`, `ui.ts`: lazy, the drawing and the animal's bubble. |
| `src/content/animals.ts`, `goods.ts`, `goods-art.ts` | The Farm's tables: who lives there, what each kind gives, its minutes and the only food it is offered (sources in the comment), and the Farm Goods. The rules check a feeding's shape and races but not the food list (ADR 0004), so an unsafe food must never get into `eats`. A Farm Good marked `inedible` is kept out of the pot by `cookable()` and by the rules. |
| `src/content/crops.ts`, `crop-art.ts`, `items.ts` | The crops as a table (minutes, seasons, flower, hint), their stage and item sprites, and `itemOf(kind)`, which names and draws any Pantry item. A new crop is a row in `crops` and its art; the rules take any lower-case kind. |
| `src/garden/growth.ts`, `client.ts`, `chores.ts`, `ui.ts` | Plots and the Pantry. `growth.ts`: a crop's stage from the Focus total, waterings and rain (pure, `view.plots`). `client.ts`: the writes, spread into the Room client; `consume` uses items up atomically. `chores.ts`: who planted, watered or harvested, told from two views (no write); `cookSounds`, the same for the Campfire. `ui.ts`, a lazy chunk: the Plot bubble, the Pantry, and `itemList`, which with `pick` is the item picker. A new way for items to appear needs another branch in the `pantry/$id` `.write` rule. |
| `src/garden/fishing.ts`, `fishing-client.ts`, `fishing-ui.ts`, `easy.ts`, `names.ts` | Fishing at the Pond. `fishing.ts`: the game, pure (`cast`, `step`), and its `?edit` sliders. `content/fish.ts` and `fish-art.ts`: the table and sprites. `fishing-client.ts`: what others see (`rooms/$room/fishing/$uid`, counted only while fishing), the catch and `found/$kind` (every catch; `foundUpdate` for any later kind of find). `fishing-ui.ts`, a lazy chunk: the panel, hold-and-release and the catch card. A Pantry item with `size` is a fish. `?edit` "Force a bite" and the sandbox send a `mitsein:fish` window event, which writes nothing. |
| `src/content/recipes.ts`, `recipe-art.ts`, `src/garden/cooking.ts`, `cooking-client.ts`, `cooking-ui.ts` | Cooking at the Campfire. `recipes.ts`: the Dishes as a table; a Dish's kind starts `dish-`, which the rules and `isDish` go by. A new recipe is a row and its art, with no rule change. `cooking.ts`: pure matching (a test keeps recipes from clashing). `cooking-client.ts`: one update that uses the items and adds the Dish, which stores their ids (`used1`..`used3`) for the rules to check. `cooking-ui.ts`, a lazy chunk: the pot's modal. A cook's spot is stored (`rooms/$room/cooking/$uid`), as an angler's is. |
| `src/garden/serving-client.ts`, `src/serve-ui.ts`, `src/dish-view.ts` | Serving a Dish. `serving-client.ts`: one update moving the Pantry item to `rooms/$room/dishes/$uid` (with the `serve` Physical Action, unless to yourself), and the bite. `serve-ui.ts`: the Send panel's buttons and picker. `dish-view.ts`: the plate on a Desk (`propPlaces.dish`). The walk is `serveWalk` in `room-scene.ts`; eating is the `dish` motion, picked like a sip. |
| `src/content/collection.ts`, `finds.ts`, `collection-client.ts`, `collection-ui.ts` | The Collection. `content/collection.ts`: the entries, a group per content table (a new crop or fish needs only its row and art). `finds.ts` (pure): which first finds are news, and whether each is celebrated or waits in the away card (`view.newFinds`). `collection-client.ts`: records a Pantry item as found (at a harvest, and for what was there before) in its maker's name, which the rules tie to the item, and marks finds seen (`members/$uid/foundSeen`). `collection-ui.ts`, a lazy chunk: the book's modal and the celebration. |
| `src/content/decorations.ts`, `decor-art.ts`, `src/decor.ts`, `decor-client.ts`, `decor-scene.ts`, `decor-ui.ts` | Decorations. The table of pieces (a kind starts with its slot, which the rules check; `from: "festival"` keeps one from the Merchant, `from: "wool"` sells it for wool) and their sprites; the nine shared places and which tap opens one (`decor.ts`, pure, `?edit` registrations; a Desk's spot is `propPlaces.decor`); the writes (`decorations/$kind` owned, `decor/$place`, `deskDecor/$uid`); and two lazy chunks, the drawing and the list and picker. A new piece is a row and a sprite; a new place is a row in `decorPlaces` and its id in the rules. No piece is solid. |
| `src/merchant.ts`, `src/content/offers.ts`, `src/garden/merchant-client.ts`, `merchant-scene.ts`, `merchant-ui.ts` | The Merchant. `merchant.ts`: visit days and the week's offers, pure, from the Room id, the day and what was owned before the visit (`view.merchant`); nothing is stored. The woollen offer (`view.merchant.wool`) is apart from the three, so it never changes them. `offers.ts`: the asks. `merchant-client.ts`: `trade`, one write. The rules refuse a new `decorations/$kind` unless `paid1..3` name Pantry items that leave in that write; they don't check the visit day, the week's offers or that the items match (ADR 0004). A festival keepsake (#69) needs its own `||` branch beside the paid one in that `.write`. `grantDecoration` works only on the memory store; emulator tests use `test/pay.ts`. |
| `src/festivals.ts`, `src/content/festivals.ts`, `festival-art.ts`, `src/garden/festival-client.ts`, `festival-scene.ts`, `festival-ui.ts`, `src/festival-room.ts` | Festivals. `festivals.ts` (pure, `view.festival`): which weekend is on and what was given, from the date and `rooms/$room/festivals/$weekKey/$uid`. `festival-client.ts`: `takePart`, one write that adds it, takes the Pantry item and, the first time, the keepsake (`decorations/$kind` with `week`; the rules tie it to the writer's new entry, not to the date, ADR 0004). Entries outlive their Member and `trimEvents` deletes them after 14 days. The drawing is in the Garden's chunk, the popup in the Garden's popups chunk, the Room's dressing its own. |
| `src/use-things.ts` | What using a thing does: walk and use it, or offer to start a Break there. |
| `src/letters.ts`, `src/letters-client.ts`, `src/garden/letters-ui.ts` | Letters (ADR-0005). When one opens (pure, `view.letters`); sending, reading and deleting, spread into the Room client; and the lazy chunk with the Mailbox, the writing and reading popups and the envelope by the Door. They live at `letters/$room/$reader`, outside the Room; a body is fetched once open, never watched. |
| `src/motion.ts` | Working motions at the Desk. Pure. |
| `src/working-on.ts` | Cleans the "Working on" line (`members/$uid/workingOn`) and shortens it for the Desk sign. Pure. |
| `src/together.ts` | Together time from the Focus log (`focusLog/$uid/f<start>`, kept 8 days). Every timer write logs the Focus it ends first, in `myTimer`. Pure. |
| `src/focus-plant.ts` | The Focus Plant's growth stage from the Room's `focusTotal` minutes. Only the write that creates a log entry adds to it. Pure. |
| `src/calendar.ts`, `src/content/weather.ts` | The Room's day, weekday, week, season and weather from `now` and `meta/tz` (`view.day`, `.season`, `.weather`); nothing is stored. Any Member can change `meta/tz` (`setTimeZone`); a popup that shows a date needs `view.tz` in its redraw key. Seasons count from `SEASON_EPOCH`. The tables: weights, names, window colours. |
| `src/weather-view.ts`, `src/world-controls.ts` | Draws season and weather in slots a backdrop places over a window or a whole scene. The dev-only World controls (`?edit`), held through `applyHolds`. |
| `src/birthdays.ts`, `src/birthday-view.ts` | Whether a day is a birthday ("MM-DD", 29 February on the 28th otherwise); the cake, banner and Settings section. |
| `src/content/guide.ts`, `src/guide-ui.ts` | The player guide ("?" in the Room). `content/guide.ts` is the only copy to edit; `docs/guide.md` is printed from it by `npx vitest run guide -u`. Update it when a feature changes. |
| `src/play-button.ts` | The music's button, a pair of beamed notes. Its rules are `musicPlays` and `musicState` in `sound-policy.ts`. |
| `src/radio.ts` | The music track list, and which track a Radio listener hears (`radio`, tied to one Break by its `endsAt`). Pure. |
| `src/room-alerts.ts` | Opt-in alerts (Online, Break, Invitation) from the previous and next view. Per-device choices in localStorage. |
| `src/arcade-scores.ts`, `src/lighting.ts` | The Arcade's high-score lines, and the Lighting phase from the local clock. Pure. |
| `src/desk-layout.ts` | Pixel Desk layouts, `propPlaces`, seats, Couch spots, Break Activity spots, walking routes. Draw anything on a Desk against `propPlaces`. |
| `src/room-screen.ts` | Wires the shell: tabs, target selection, what each popup holds, presence activity, Pop out, Football kicks. |
| `src/room-scene.ts`, `src/status-strip.ts` | Keyed DOM, updated in place every second. Don't rebuild them, or animations restart. `room-scene.ts` also holds the theme `backdrops`. |
| `src/panels.ts`, `src/inbox.ts`, `src/notifier.ts`, `src/chat-panel.ts` | Tab panels (Send, Timer, the "Go to" list, refills, Room settings), the Reaction popover and Inbox card, unread cues and system notifications, and Chat. |
| `src/popup.ts` | The two popup styles, `bubble` and `modal`, one open at a time (plus a `quiet` modal that blocks nothing), and `placeBubble`, the pure placement near edges. Every popup goes through it. |
| `src/sound-policy.ts`, `src/sounds.ts` | Pure policy for whether a sound plays, how loud and where; and the WebAudio synth with per-device Sounds settings. `sounds.ts` also plays the music from `public/audio` (CC0 recordings, sources in `CREDITS`); the service worker skips `/audio/`. `room-screen.ts` turns Room changes into sound events. |
| `src/assets.ts` | The single asset manifest. All pixel art lives here. |
| `src/home-page.ts`, `src/demo-room.ts` | The signed-out home page, with a demo Room that feeds made-up state through the real `roomView` and scene. No Firebase. |
| `src/layout-registry.ts` | What the Layout Editor can move or tune: one registration each, next to the value, behind `import.meta.env.DEV`. |
| `src/layout-editor.ts`, `src/effects-viewer.ts`, `src/effect-holds.ts` | The dev-only Layout Editor (`?edit`) and its Effects section. See `docs/ui-polish.md`. |
| `src/outline.ts`, `src/things-look.ts` | The outline rule (`docs/ui-polish.md`): `THIN`, `INK`, how `scenic()` draws a thin edge and how a drawn sprite's silhouette is read back (the test and `check:sandbox` use it); the `VIVID` switch, and the saved "Highlight things you can use" switch (`glowOn`, `setGlow`, `onGlow`) with `glowing(phase)`, the things that glow, read off `canUse`. A thing glows when it has the `lit` class under `.scene.glow`. Easy catch and the glow are in Settings, Accessibility (`accessibilitySection` in `panels.ts`). |
| `src/sprites.ts`, `src/pixel-edit.ts`, `src/pixel-painter.ts` | Dev-only pixel painter: `pix()` and `scenic()` record their rows in dev, under an id on the `<svg>`; the pure edits, undo, names and printing; and the painter itself. |
| `src/client.ts` | The app's one `client`, set by `startFirebase` or by the sandbox. Import it from here, and don't read it at import time. |
| `src/sandbox/`, `scripts/check-sandbox.mjs` | Dev-only `?sandbox` scenes (`scenes.ts`, also used by tests), their runner and dev bar (`run.ts`), and the page-side checks (`checks.ts`) of `npm run check:sandbox`. |
| `src/dev.ts` | Emulator config, the `?as=` sign-in and the check that the emulators are up. Only reachable behind `import.meta.env.DEV`. |
| `src/game-frame.ts` | The game screen frame both minigames open in, over the Room stage. In the Room, their players stand at the Arcade (`room-scene.ts`). |
| `src/tower.ts`, `src/tower-room.ts` | The Tower: pure pull, risk and stacking rules, and the Tower Room (the big Tower, its players, the selector bar). |
| `src/hop/` | Desk Hop. `world.ts` is the pure world from (seed, row, t), so every client agrees without talking; `sim.ts` the player; Chains, the rope and Gates (a barrier: every standing Chain member on a plate) are pure in `world.ts`, and `game.ts` checks them each tick from streamed positions; `game.ts` the overlay, input and sync; `launcher.ts` the Timer panel's Play or Join. Its data lives at top-level `hop/$roomId`, not in the Room, so hops don't stream to the whole Room. |
| `src/theme.ts`, `src/style-dev.ts` | Chrome colours by role (one Resurrect 64 list per day and night variant, following Lighting), panel themes, Member colours, the 9-slice pixel frames as SVG data URIs set as CSS variables, and the per-device Look (font, size, panels) from ⚙ Appearance. `style-dev.ts` is the dev-only `?edit` night-palette toggle. Fonts and credits: `src/fonts/`, also credited in the README. |
| `src/dom.ts`, `src/firebase.ts` | The `h()` element builder, and Firebase bootstrap (`startFirebase`). |
| `database.rules.json` | All security. |
| `test/people.ts`, `test/memory-people.ts` | Fake people on the emulators, or in memory. Same interface: `person.see(roomId, pred, now?)` waits for a view of the Room that matches `pred`, and `person.store` reads and writes raw data. |

## Testing conventions

Test through the Room client and view model, in three layers:

1. **Unit** (`*.test.ts`): pure functions, no database.
2. **In memory** (`*.test.ts`, with `./memory-people`): two or more fake people on the in-memory store. Feature behaviour goes here. Don't sleep: `advance(ms)` moves the server's clock, and each write moves it 1 ms.
3. **Emulators** (`*.emu.test.ts`, with `./people`): security rules, written as the attacker (`person.db`) expecting `permission_denied`; writes whose point is that the rules accept them; and one real round trip per feature.

`npm run test:fast` runs layers 1 and 2; `npm test` runs all three.

- `test/old-room.test.ts` opens a Room as v0.1.0 stored it (the `old-room` sandbox scene). A new field must not be required of old data.
- `test/whole-day.test.ts` runs the Garden features end to end for two people.
- `test/store-contract.ts` holds both stores to the same behaviour. A new Store method needs a case there.
- In memory, `person.db` throws: it checks no rules.
- Assert on what another Member observes. Pass `now` instead of using fake timers.
- Tests share the emulator database during a run. Assert on the Room created by your test.
