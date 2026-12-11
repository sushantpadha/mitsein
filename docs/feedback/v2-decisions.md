# v2 decisions waiting for the human's review

Calls made while the human was away, each with the default taken. Change any of them and the build follows. Newest at the bottom.

| # | Decision | Default taken | Why |
|---|---|---|---|
| 1 | Scope of v2 | Room look, Desk and props, layouts, machines, Couch Breaks, Break Activities, Football, Water Bottle, Refill trips, B5 fix. Chat (G2), Physical Actions (B3, B4), working motions (C1), icons (B1) and Bundles (B2) are later. | Gives a finished, testable checkpoint without spending the whole budget. Chat and Physical Actions each need their own spec and rules work. |
| 2 | "Move the agents diagonally up" | Moved each Character up and to the right, into the Desk toward the keyboard. | Read "up" as toward the Desk. Names are now hover-only, so they no longer cover the keyboard either way. |
| 3 | Names on touch screens | A name shows on hover, on keyboard focus, and while its Character is selected. | Phones have no hover. |
| 4 | Water Bottle drain | 30 minutes from full to empty (the Mug takes 60). | "Drains faster than the Mug"; tunable in `BOTTLE_DRAIN`. |
| 5 | Where the Break Activity is stored | On the Member's timer (`timers/$uid/activity`). | Every new timer write clears it, so it ends with the Break for free. |
| 6 | Refill trips | The level updates at once; the walk to the machine and back is only animation, played on every client. | Simplest way to show the trip without waiting on the walk. |
| 7 | Football kicks | A kick moves the Football to a random spot in the open floor near the Couch; clients animate the roll. Only Members on a Break may kick. | No physics, as agreed. |
| 8 | Snow in the Christmas theme | Only seen through the window. | Indoor snow looked wrong. Christmas and Beach are not in v2 anyway. |
| 9 | Prototype viewer | Served by the main dev server at `http://localhost:5173/prototype-room.html`. | Vite allows one dev server per project, so `npm run prototype` can't run next to `npm run dev:emu`. |
| 10 | Break Activity when lengths change mid-Break | `setTimerLengths` keeps the Activity while the same Break goes on. Every other timer write (start Focus or Break, join, stop) clears it. | Changing lengths doesn't end the Break, so the Character shouldn't jump back to the Couch. |
| 11 | Activity and kicks on a Break a Focus rolled into | That Break is stored as an ended Focus, which the rules don't count. `setBreakActivity` and `kickFootball` first write it out as a Break with the same end time, in the same write. The Football rule checks the kicker's timer as it will be after the write (`newData`), not before (`root`). | Otherwise the Member couldn't pick an Activity or kick until they started a fresh Break. Checking after the write allows nothing extra, since a Member can always write their own timer. |
| 12 | Which part of a Character catches taps | Only its painted pixels (and its name tag), so the Mug behind a seated Character stays tappable. | The seat sits toward the keyboard and covers the Mug's corner. |
| 13 | Several Members on one Break Activity | Football: first player left of the ball, second right, then a step back; they walk after the ball when it's kicked. Stand: left of the Couch, then right, then further out. | Simple slots that don't overlap. |
| 14 | Refill trip route | Out to the aisle on the machine's side, up to the machine, a short pause, and back. Reduced motion fades out, shows the Character at the machine, then fades back to the Desk. | Shortest walk that avoids the Desks. |
| 15 | Water Bottle on the status chip | Mug, its level bar, then the Bottle (its level shows in the sprite). Both drinks drawn at 2x on the chip. | At Room size (8px Mug, 4px Bottle) they were barely visible on the chip. |
