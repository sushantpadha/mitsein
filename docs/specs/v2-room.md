# v2: the cosy Room, Couch Breaks and the Football

Spec for the second build, from `docs/feedback/2026-12-11-ui-and-features.md` (items A1–A6, B5, C2, G3) and the Room prototype (branch `prototype/room-look`, theme A "Lofi night"). Small calls made without the human are listed in `docs/feedback/v2-decisions.md`. Terms are from `GLOSSARY.md`.

## In scope

1. **Lofi-night look (A1).** Port theme A from `src/prototype-room.ts` into the real Room: plank floor, a taller back wall (38px) with a big window showing a night sky, moon and a skyline of dark rectangular buildings with lit windows, string lights, a warm glow, and a round rug centred on the Couch's feet. Placeholder art still lives in `src/assets.ts`.
2. **The Desk (A2, A3).** An isometric rectangle: long edge `\` 39 units, short edge `/` 16 units (57px wide), drawn as in the prototype. Props on every Desk, same set for all: monitor (big), diagonal keyboard, mouse, Mug, notebook, books, plant and Water Bottle. The plant and Water Bottle sit at the upper-left end, the books at the lower-right end. The right-hand Desk mirrors the left. The Character sits in front of the near long edge, toward the keyboard.
3. **Layouts (A5).** The prototype's `layout()`: 1 Desk centred, 2 a V, 3 the V plus one Desk on top, 4 an X. Pixel positions, not whole tiles.
4. **Fixed furniture (A6).** The Refill Machine at top left and the Water Station at top right, both standing on the floor just below the wall. Tall plants in the bottom corners. The Couch at the bottom centre.
5. **Names on hover.** A Character's name tag is hidden; it shows on hover, on keyboard focus, and while that Character is selected (touch screens have no hover).
6. **Couch Breaks (A4, C2).** On a Break a Character walks to the Couch and sits on it (up to 4). Characters don't bob at the Desk; they bob on the Couch.
7. **Break Activities (G3).** During a Break a Member picks Couch (default), Football or Stand from the Timer panel, any number of times. The choice is stored on the Member's timer (`timers/$uid/activity`), so everyone sees it and it clears when the timer is next written. Football: the Character stands near the Football and plays. Stand: the Character stands beside the Couch.
8. **The Football (G3).** One shared record per Room, `rooms/$roomId/football: { x, y, by, at }`, in Room px. A Member whose Break Activity is Football taps the Football to kick it: it rolls to a new spot in the open floor near the Couch, and every client animates the roll from the old to the new spot. Only Members on a Break may write it. No physics, no score.
9. **Water Bottle (A3).** Per Member, `rooms/$roomId/bottles/$uid: { refilledAt }`, like the Mug, draining over `BOTTLE_DRAIN` (30 min). It shows on the Desk with its level, and on the status chip next to the Mug.
10. **Refill trips (A6).** The Me panel has "Refill Mug" and "Refill Water Bottle". The data updates at once; on every client the Character walks to the Refill Machine or Water Station and back to its Desk. With `prefers-reduced-motion` it fades instead of walking.
11. **B5 fix.** Flying Actions and Reactions start and end at where the Characters are now (Desk, Couch, Football spot or mid-walk), not at the Desks.

## Data and rules

- `bottles/$uid`: same rules as `mugs/$uid` (owner only, `refilledAt <= now`). Created on join like the Mug; removed when the Member leaves (add to `memberParts`).
- `timers/$uid/activity`: one of `couch | football | stand`, only valid when `phase == 'break'`.
- `football`: `x` 0–176, `y` 40–144, `by == auth.uid`, `at <= now`; writable only by a Member whose own timer is a running Break (`phase == 'break'` and `endsAt > now`).
- Tests in `test/` cover each rule: allowed and refused.

## Out of scope (later tickets)

Desk props chosen per Member, Christmas and Beach Ambiences, pixel-art Action icons (B1), Bundles (B2), Physical Actions and filling someone else's drink (B3, B4), working motions at the Desk (C1), Group and Pair Chat (G2), Android notifications (G1), Music and Jenga.

## Done when

- `npm run typecheck` and `npm test` pass.
- In `npm run dev:emu`, desktop and mobile both show the new Room for 1–4 Members with no console errors.
- Alice (desktop) and Bob (mobile) in one Room: each sees the other's Refill trips, Couch Break, Break Activity and Football kicks.
