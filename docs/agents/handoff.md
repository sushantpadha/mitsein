# Handoff: after v2 (the cosy Room)

Written 2026-12-11 at the end of the session that built v2 and merged it into `main`. Read `CLAUDE.md`, `GLOSSARY.md`, `docs/specs/v2-room.md` and `docs/feedback/2026-12-11-ui-and-features.md` first.

## Where things stand

- v2 is on `main`: the Lofi-night Room, isometric Desks with props, pixel layouts for 1–4 Members, the Refill Machine, Water Station and Couch, the Water Bottle, Couch Breaks with Break Activities (Couch, Football, Stand), the shared Football, refill trips, hover-only names, and the B5 fix. 68 emulator tests pass. Nothing is pushed.
- The approved prototype is on branch `prototype/room-look` (`src/prototype-room.ts`). Theme A is the base look. The Christmas and Beach themes there are candidates for the later Ambiences add-on.
- Run locally with `npm run dev:emu` and sign in with `?as=<name>`. Vite allows one dev server per project, so serve any prototype page from that same server instead of `npm run prototype`.
- Run tests with `npx vitest run` while `dev:emu` is up; `npm test` would clash with the running emulators.

## Next: visual fixes from the human's v2 review

Do these first, in `src/assets.ts`, `src/desk-layout.ts` and `src/room-scene.ts`. Check each in `pw-desktop` and `pw-mobile`.

### Desk and props

- **Monitor:** move it diagonally up (toward the back of the Desk), and draw it isometric, parallel to the Desk's long edge, like the keyboard.
- **Notebook:** draw it as a flat, open notebook lying on the Desk, isometric like the keyboard.
- **Books:** remove them. Move the Mug to where the books were (the lower-right end), and move the notebook to where the Mug was.
- **Characters:** move them further diagonally up, into the Desk.

### Names and focus

- A name tag, and the keyboard focus ring too, fades out after a few seconds unless the pointer is over that Character. Names should truly disappear when not hovered. Today a name also stays while its Character is selected; make that fade as well.

### Football

- Halve the kick distance (impulse down 50%).
- The Couch is a solid rectangle: the ball bounces off it instead of landing on or passing through it.
- Put an invisible wall along the bottom edge of the Desk area, so the ball stays in the floor area near the Couch.
- Kicks are still random targets with no physics. Bouncing means reflecting the roll path off those walls, computed once by the kicker and stored as the end point. Keep every client's animation the same.

### Known visual issues

- With the Football at its starting spot, a Character playing Football overlaps the Couch's right arm.
- A grey ellipse shows on the floor by an empty Desk while its Member is on a Break.
- A Character at the Stand spot can overlap a Football kicked onto that spot.

## After the visual fixes: v3

B1, B2, B3, B4, C1 and G2 were grilled on 2026-12-11. Everything decided is in `docs/specs/v3-actions-motion-chat.md`, with the rule change in `docs/adr/0003-others-may-fill-drinks.md` and new terms in `GLOSSARY.md`. Next step: `/to-tickets` from that spec, built in the order B1, B2, G2, C1, B3, B4.

Two v3 decisions change v2 code:

- The Mug and Water Bottle stop draining with time. They store an integer `level` and lose a sip only when the owner's Character drinks (C1).
- The books leave the Desk (visual fixes), so C1 has no book motion.

Still pending and not grilled:

- **G1:** notifications in Chrome on Android (a bug, see the feedback doc).
- Desk props chosen per Member, Ambiences (Christmas, Beach), and the Music and Jenga Break Activities.
- Older open items: Offline Focus becoming a Break, ADR-0002's out-of-date Room size, glossary clashes in code (`seat`, `Slot`, `"idle"`), `localStorage` without try/catch in `main.ts`, Pop out dialogs and Copy link, and "(with Bob)" staying after the host ends early.

## How the code is laid out

| File | Role |
|---|---|
| `src/room-client.ts` | The only module that talks to Firebase about Rooms. This is the main test seam. |
| `src/view-model.ts` | Pure: raw state + me + `now` gives what the UI shows: presence, Mug, Water Bottle, timer, Break Activity, Football, Inbox, Invitations, Desk spots. |
| `src/timers.ts` | Phase derivation and `BreakActivity`. |
| `src/desk-layout.ts` | Pixel Desk layouts, seats, Couch slots, Break Activity spots, walking routes. |
| `src/room-screen.ts` | Wires the shell: tabs, target selection, Inbox overlay, presence activity, Pop out, Football kicks. |
| `src/room-scene.ts`, `src/status-strip.ts` | Keyed DOM, updated in place every second. Don't rebuild them, or animations restart. |
| `src/panels.ts`, `src/inbox.ts`, `src/notifier.ts` | Tab panels (incl. Break Activity buttons, Refill Mug and Water Bottle), the Reaction popover and Inbox card, and unread cues. |
| `src/assets.ts` | The single asset manifest. Placeholder pixel art lives here. |
| `src/dev.ts` | Emulator config and the `?as=` sign-in. It is only reachable behind `import.meta.env.DEV`. |
| `database.rules.json` | All security. |
| `test/people.ts` | Signs fake people into the emulators. `person.see(roomId, pred, now?)` waits for a view of the Room that matches `pred`. |

### Testing conventions

- Test through the Room client and view model against the emulators only.
- Assert on what another Member observes. Pass `now` instead of using fake timers.
- Security tests write straight to the database as the attacker and expect `permission_denied`.
- The emulator database is never wiped, so assert on *this* Room, not on global lists.

## Design rule

Anchor things where they touch the floor: centre a rug on the Couch's feet, not on its drawing. See the feedback doc.

## Traps

- **Dev sign-in must stay out of production builds.** Use `import.meta.env.DEV` *literally*. Check with `grep -c "example.com\|9099" dist/assets/*.js`, which must print 0.
- **Realtime Database rules have no `numChildren()`.** The four-Member cap comes from the four fixed Desk slots.
- **Desk keys are numeric**, so a Room's `desks` can come back as an array. Treat it generically.
- **A CSS `transform` on `.character` breaks the idle animation.** Mirror the Desk element or the inner `svg`s instead.
- **A Focus that rolls into its Break is stored as an ended Focus.** `setBreakActivity` and `kickFootball` rewrite it as a Break in the same write, and the Football rule checks the timer after the write.
- **Only one Vite dev server per project.** A second one exits with "Found another Vite dev process".
- **Match Playwright role names exactly.** `getByRole("tab", { name: "Me" })` also matches "Timer"; pass `exact: true`.
- **The service worker only serves offline from the second load.** Reload once after it registers before testing offline.
- **Don't run `pkill` in a compound command.** It can kill the tool's own shell and silently skip whatever came next. Run it on its own, then check.
