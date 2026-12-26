# Codebase notes

How the code is laid out, how to test it, and the traps that have bitten past sessions. The hard rules are in `AGENTS.md`.

## Traps

- **Realtime Database rules have no `numChildren()`.** The four-Member cap comes from the four fixed Desk slots.
- **Desk keys are numeric**, so a Room's `desks` can come back as an array. Treat it generically.
- **A CSS `transform` on `.character` breaks the idle animation.** Mirror the Desk element or the inner `svg`s instead.
- **A Focus that rolls into its Break is stored as an ended Focus.** A write made on a Break (`setBreakActivity`, or `onBreak` for the Football, Tower, radio and Desk Hop) rewrites it as a Break in the same write, and the Football rule checks the timer after the write.
- **A joined Focus with no end is still stored as running after its host ends theirs**, as only its owner can write it. Read other Members' raw timers through `timersNow` (`timers.ts`).
- **A `.validate` rule doesn't run on a delete.** A value that must never be deleted needs the guard in a `.write` above it (`meta/tz`, which a Member can change but not remove).
- **Only one Vite dev server per project.** A second one exits with "Found another Vite dev process". Serve any prototype page from the `dev:emu` server. `check:sandbox` makes its server through Vite's API, which takes no lock.
- **The page policy lists every outside host.** A new one needs adding to the `Content-Security-Policy` tag in `index.html`. The dev server strips the tag (`vite.config.ts`), so a missing host only fails in a build. Jam hosts are in both `src/jam.ts` and `database.rules.json`.
- **The emulator keeps old rules** until they are pushed. `scripts/doctor.sh` detects this and prints the fix.
- **Match Playwright role names exactly.** `getByRole` matches substrings unless you pass `exact: true`.
- **The service worker only serves offline from the second load.** Reload once after it registers before testing offline.
- **Restarting the emulators wipes their data.** Open browser tabs keep a stale sign-in and Room link, so their first load logs `permission_denied` and an auth 400. Reload from `?as=<name>`.
- **One `update at / failed: permission_denied` when joining by link is normal.** A newcomer can't see which Desks are free, so `joinRoom` tries each in turn, and Firebase logs every refusal.
- **`person.see()` only re-checks when data changes.** For something derived from time alone (a Focus rolling into a Break), wait past that moment first, or pass `now`.

## Design rule

Anchor things where they touch the floor: centre a rug on the Couch's feet, not on its drawing. Everything on the floor gets `z-index` equal to its feet's `y`.

## Code layout

One row per file in `docs/agents/code-layout.md`. `grep -i <word>` it for the area you are changing, then `npm run outline -- <file>` for where things are in a file.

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
- The scene's choreography is the exception: `test/room-scene.test.ts` runs `createScene` on a stand-in DOM (`fake-scene-dom.ts`, a Room from `scene-room.ts`) under Vitest's fake timers. There is no layout or CSS there, so assert on classes, styles and handler calls.
- Tests share the emulator database during a run. Assert on the Room created by your test.
- **Playtesting:** `docs/agents/playtest.md` says where a check goes: a scenario in `test/`, a sandbox scene, or a step in one of the few browser journeys `npm run play` runs.
