# Debugging, fixing and polishing the UI

**Hard rule:** Never point a browser or script at production Firebase.

## Run the app locally

Start the Firebase emulators and the Vite dev server together:

```sh
npm run dev:emu
```

Then open `http://localhost:5173/?as=alice`. The `?as=<name>` parameter signs you in as a fake Google account through the Auth emulator, and it only works on the dev server.

If something looks off (emulators not answering, stale rules, a dev sign-in leaking into `dist`), run `scripts/doctor.sh` first.

While `dev:emu` is up, run tests with `npx vitest run`. `npm test` starts its own emulators and clashes with the running ones.

## Check a change

Claude Code reads `.mcp.json`. Codex reads `.codex/config.toml` after you trust the project. Start a new session after approving the project settings. Both files define `pw-desktop` at 1440 by 900 and `pw-mobile` as a Pixel 7. Keep the browser settings in sync.

The human's own play, followed by a new prompt, is the main feedback loop. Layout and art questions go through the Layout Editor below, not agent screenshots. Agents keep to the checks in `CLAUDE.md`: type check, tests, and one page load per UI change that reads the console.

When a change touches what other Members see, open the same Room as two people, for example `?as=alice` on desktop and `?as=bob` on mobile, and confirm each side sees the other's changes.

## Sandbox scenes

`?sandbox` on the dev server lists scenes: the real Room screen on the in-memory store, with no sign-in or emulators. `&as=bob` picks who you are and `&edit` adds the Layout Editor. ⚒ in the header switches person and moves the clock. Scenes are in `src/sandbox/scenes.ts`; add one there for a new state worth looking at. No scene shows the first-time welcome by itself; the `tour-*` scenes (welcome, the basics with and without a friend, a feature) turn it on and start from a clean device.

`npm run check:sandbox` loads every scene at desktop and phone size and fails on console errors and warnings, uncaught exceptions, requests leaving localhost and unlabelled controls. `npm run check:sandbox -- <name>` checks one. It runs its own server, so `dev:emu` may be up or not.

## Outlines

A bold, dark outline (one scene pixel of the art's near-black `o`, all round the silhouette) means "you can use this". Scenery gets a thinner, greyer one, or none when it is flat ground or never had an edge (paths, grass, hills, sky). Unchanged: Characters, Plots, Decorations and where they go, what stands on a Desk, effects (hearts, ball, paw) and items in lists and popups.

For new art:

- **Usable** (a row in `src/things.ts`, or part of one): draw it with `pix()` and an `o` edge with no gap and no pale or mid colour on the silhouette. Add its sprites to the `art` table in `test/outlines.test.ts`; a new `ThingId` without a row is a type error, and a gap fails the test.
- **Scenery**: draw it with `scenic()` (same rows, same size; each `o` becomes a half-pixel strip in `THIN` from `src/outline.ts`). For CSS-drawn scenery use `THIN` at 0.5px. The Pond is CSS: its bank's outer ring is `INK`, checked on the page by `check:sandbox`.
- `check:sandbox` marks each svg `data-edge="bold"` or `"thin"`. Every shown `[data-thing]` must hold a bold one, and no bold one may sit outside the usable things, Characters, Desks, Plots, Decorations and effects (the list is `BOLD_OK` in `src/sandbox/checks.ts`).
- The painter works on `scenic()` sprites, and "Copy for Claude" prints a `scenic()` call for them.

**Brighter usable things.** `VIVID` in `src/things-look.ts` puts a `vivid` class on `.scene` (saturate 1.2, brightness 1.06 on usable things' art, not Characters or Plots). It is on. On the dev server `?vivid` and `?vivid=0` override it, with `?sandbox=...` too.

**The glow.** Settings, Accessibility, "Highlight things you can use" (`glowOn`/`setGlow` in `src/things-look.ts`, key `mitsein:glow`, off by default). On, `.scene` gets `glow`, and every `[data-thing]` that `canUse` allows gets `lit` (set beside `aria-disabled` in `room-scene.ts`, so a Focus starting or ending moves it with no reload). Plots glow, Characters aren't things. `src/glow-copy.ts` puts an `aria-hidden` copy of each lit thing's svg behind the real one (`.glow-copy`, absolute, no taps, `z-index: -1`), kept right by a MutationObserver; its static `drop-shadow` is the halo and only its opacity pulses, so the compositor does it and no filter is animated. Plots and the Pond have no svg, so they get a soft box and an ellipse (`::after`). Reduced motion holds it steady. Look at `?sandbox=glow-room`, `glow-office`, `glow-garden` and `glow-farm`; a sandbox scene sets it with `glow: true`.

## Tune the layout with the Layout Editor

The Layout Editor is a dev-only overlay on the live Room. Use it for "move the Mug a bit" and "where can the Football actually roll" questions instead of going back and forth in chat.

Open a Room on the dev server with `?edit` added, for example:

```
http://localhost:5173/?as=alice&edit
```

A panel appears in the bottom-right corner and outlines appear over the Room. The editor is lazy-imported behind `import.meta.env.DEV`, so production builds contain none of its code.

### What you can change

Drag things by mouse or finger. On a phone the panel starts collapsed; tap "Layout Editor" to open it.

- **Desk props** on the **left-hand** Desk: the plant, Water Bottle, monitor, keyboard, mouse, notebook and Mug. The right-hand Desk mirrors them live. Positions are Desk-local `(u, v)`: `u` runs along the Desk's long edge from its upper-left end, and `v` runs from the back edge toward the viewer. They snap to 0.5 steps, and a prop with a larger `v` draws on top. The panel lists every prop's current `(u, v)`.
- **Furniture** (yellow dashed boxes): the Couch, the "Working on" sign, radio, Arcade, both machines, the corner plants, and Cold Christmas's tree and gifts. A tap without a drag still uses the thing.
- **Standing spots and cups** (off by default): where a Character stands at each machine, where a filling drink stands, the middle Couch seat, the first Stand spot on each side of the Couch and the head of the Arcade queue.

The `SIT_IN` slider sets how far up the Desk's near edge the Character and chair sit. They move at the Room's next refresh, about a second later.

The checkboxes also toggle five outlines. Drag a box edge to change it; its label shows the value. Untick layers to get at something underneath.

| Outline | Colour | What it is | Draggable |
| --- | --- | --- | --- |
| Football floor | green | Where the Football can roll. A roll that reaches an edge bounces back. | yes |
| Couch block | red | Solid for the Football; it bounces off. | yes |
| Kick range | purple | The farthest one kick can send the Football before bounces, `KICK.x` across and `KICK.y` up and down. Each kick picks a random target inside it. | yes, symmetric |
| WALL | blue | The back wall's line. | no |
| Walk-up route | yellow, dashed | The line a Character walks along in front of the Desks on the way to a Kiss, Hug or Fill. | no |

Three more are off by default: blocked areas, the path to the pointer, and "Tap targets and where to stand" (each thing's tap box, the 22 CSS px around it that still counts, and its standing spot).

The "Scene" picker starts on "My view". You can also pick the Room, Garden or Farm.

### Registering something new

Call `register` or `registerPoint` from `src/layout-registry.ts` next to the value, inside `if (import.meta.env.DEV)`, so production builds carry none of it. That one call gives it a handle, a saved value and a line in the copy block. A `number` entry is a slider (give it a `section` for a heading), and `registerSection` adds a panel section for other controls.

### Art notes

Turn on "Notes" in the panel, then click any prop, piece of furniture or Character to pin a short note to it, such as "notebook pages should look open". Clicking an item that already has a note edits it, and saving an empty note deletes it. Notes show as pencil markers on the Room. When items overlap, the click goes to the top one. A note on "desk" applies to every Desk.

### Paint sprites

Turn on "Paint" and click or tap a sprite. The painter opens on the topmost one under the pointer; "Also here" switches to the others, and the list at the top holds every sprite, including ones not on screen (profiles, working motion frames).

Paint, erase, pick a colour off the canvas, change or add a palette colour, add or remove a row or column on any side, undo and redo (Ctrl+Z, Ctrl+Y). Every copy on the page changes as you draw. "b tint" is the Character's own colour. "Revert" goes back to the code's art.

What a function works out pixel by pixel (the Desk, Couch, monitor, keyboard, notebook, the Christmas tree, blush, the Tower) says "drawn by code: not paintable" and takes a note instead. Desk Hop's sprites are not covered.

A new sprite needs no registration if it is made with `pix()` and exported, however deeply, from `src/assets.ts`, a `src/garden/` file or any `*-art.ts` file. Its name is the export and keys, such as `accessories.head.crown` (a final `svg` or `icon` key is left out). Wrap rows that a function computes in `drawn()` from `src/sprites.ts`.

### Effects

The Effects section at the bottom of the panel triggers every sound and visual effect by hand, on the Character picked in "On". The ♪ buttons play each sound. Drinking, Tilting, Kick, and Kiss or Hug (to the second pick) play once. The Drink and presence menus, Cooled and Blushing hold until changed or "Clear holds"; a held Drink shows its steam or condensation. Held effects change only your own screen, never Firebase. The section uses the real scene and sound code, so what you see is what the Room does.

### World

The World section holds the date, season, weather and Lighting on your own screen only. A held date or season brings that day's weather unless a weather is held too.

### Hand it to an agent

"Copy for Agent" copies one plain-text block to the clipboard. It lists every changed value written as the code it replaces (for example `mug: [31, 11],` or `let SIT_IN = 15;`), grouped by file, then every repainted sprite as the `pix()` call that replaces it, then every note with its item and position. Paste the block into chat and the agent applies it.

Edits and notes live in this browser's `localStorage` only and survive a reload. Nothing is written to Firebase or to files. "Reset" drops them. Once the agent has applied your changes, press Reset so the editor reads the new values from code.

If you tweaked things and closed the chat, the agent can still read the saved state from the browser under the `localStorage` key `mitsein.layoutEditor`.

## Where the layout lives in code

Room placements mostly live in `src/desk-layout.ts`. The Garden and Farm register placements in `src/garden/layout.ts` and `src/farm/layout.ts`. "Copy for Agent" names the file for each edit. `WALL`, the back wall's height, is display-only.

The art itself is in `src/assets.ts`, and `src/room-scene.ts` draws the Room and handles stacking (everything on the floor gets `z-index` equal to its feet's `y`). Items the editor can note carry a `data-name` attribute there, and Desk props also carry `data-prop`.

## Explore a new look

For questions about how something should look, as opposed to where it sits, build a throwaway prototype with the `prototype` skill. Serve it from the same `dev:emu` server, because Vite allows one dev server per project.

## Limits

Every Desk follows the left-hand Desk's props, so 3- and 4-Member Rooms pick up your changes, but check them by eye. Art drawn by code can only take notes. The WALL line and walk-up route are display-only.
