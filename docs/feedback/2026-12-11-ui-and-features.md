# Feedback after the MVP: UI and features

Raw feedback from the human after using the live MVP on 2026-12-11, with a first round of answers folded in. This is the input for a `/grill-with-docs` → `/to-spec` → `/to-tickets` → `/implement` pass. Merge it with the "plus goals": everything the MVP spec left for later, listed under its Out of Scope ("small chat, ambiences, plants and football") plus the new goals at the end of this file.

Items marked **Decided** are settled; don't reopen them unless they conflict with something. **Gaps** are still open.

Terms in **bold capitals** are from `GLOSSARY.md`. Terms in *italics* are new and need glossary entries during grilling.

Context to read first: the spec (`gh issue view 1`), `GLOSSARY.md`, ADR-0002 (out of date: it says the Room is 192×108; code and spec use 176×144), `src/assets.ts` (all placeholder art), `src/desk-layout.ts`, `src/room-scene.ts`.

Each item has **Asks** (what the human said, tidied) and **Gaps** (questions to settle while grilling). "Code today" notes are facts checked against `main` at `3958aee`.

---

## A. Look of the Room

### A1. Warmer, cuter background

- **Asks:** a cuter, warmer background for the Room.
- **Decided:** base the mood on standard lo-fi virtual rooms ("lofi girl"-style study rooms) or cosy rooms: warm light, soft colours, homely clutter.
- **Gaps:**
  - Floor only, or walls, window and lighting too?
  - Is this still placeholder art in `src/assets.ts`, or the start of the real art? The spec puts final art out of scope.
  - Does it change between Focus and Break, or by time of day?

### A2. Fix the Desk shape

- **Asks:** the Desk is too short and should be wider. The Mug and monitor are in the wrong places on it.
- **Decided** (the human's Desk spec; they will fine-tune positions by hand afterwards):
  - **Shape:** today the long edge runs diagonally and the short edge vertically. That's wrong. Both edges run diagonally, in opposite directions, so the Desk reads as a 90° corner seen in isometric view. Use isometric pixel art as the reference.
  - **Size:** lengthen the short edge.
  - **Placement**, described for the left-hand Character in the 2-Member layout; the right-hand one mirrors it:
    - the chair moves slightly down and right, toward the centre of the Desk;
    - the laptop and Mug move the same way, to the lower right;
    - the plant and water bottle sit at the upper-left end of the Desk;
    - the books sit at the lower-right end.
- **Decided:** keep the monitor, with a keyboard and mouse. Where the human said "laptop" above, read monitor.
- **Gaps:**
  - The spec above covers the 2-Member V. The 3-Member top bar and the 4-Member X need the same treatment, and must still fit in 176×144.

### A3. Things on the Desk

- **Asks:** a small plant, a keyboard and mouse, a notebook, a pile of 3 books and a water bottle.
- **Decided:** plant and water bottle at the upper-left end of the Desk, books at the lower-right end (see A2).
- **Gaps:**
  - Does every Desk get the same set, or can a Member choose? If they can choose, it becomes Character-like data saved in `profiles`.
  - **Decided:** the *Water Bottle* has a level, like the Mug. It shows on the status chip and drains faster than the Mug; the exact rate can be tuned later. Still open: does the "drink water" Action relate to it?
  - Is the plant the same as the "plants" add-on in the spec's Out of Scope list? Can it be watered (C1), and does anything change if it isn't?
  - Where do the keyboard, mouse and notebook go?

### A4. Couch for Breaks

- **Asks:** a small couch for Breaks.
- **Decided:** the couch sits at the bottom centre of the Room. See A6 for the full Room layout.
- **Gaps:**
  - Does it replace today's floor Break spots (`breakSpot` in `desk-layout.ts`) or add to them? Do 4 Characters fit on it?
  - Do Characters sit on it (needs a sitting pose) or stand next to it?
  - Bottom centre is where the lower half of the 4-Desk X goes today. Does the X need to move up or shrink?

### A5. Move the 2-Desk V down

- **Asks:** with 2 Members, move both Desks down by 5–10% of the Room's height, so their centre lines up with the Room's middle line instead of their base.
- **Gaps:**
  - Only the 2-Desk layout, or check the 3 and 4 too?
  - The Room is drawn on whole 16px tiles. 5–10% of 144px is 7–14px. Is half a tile (8px) acceptable, or does layout need pixel offsets?

### A6. Refill machine, water station and Room layout

- **Asks:** a small machine at the side of the Room that refills any Mug or water bottle.
- **Decided:** the Room's fixed furniture goes here:

  | Where | What |
  |---|---|
  | Top left | the machine that refills Mugs |
  | Top right | a *Water Station* that fills water bottles |
  | Bottom centre | the couch (A4) |
  | Bottom left and bottom right | decor; tall plants for now |

- **Gaps:**
  - How do you use the machines? Tap the machine, or does your Character walk over to it? Does the Refill button on the Me panel stay?
  - Top left and top right are where the 3-Member top bar sits today. Check everything fits in each layout.

---

## B. Actions

### B1. Proper icons for every Action

- **Asks:** proper icons for all Actions. The human said kiss is already fine; hug, marshmallow and heart need icons.
- **Code today:** every Action and Reaction glyph is a Unicode character or emoji (`actionArt` in `src/assets.ts`). Kiss is the 💋 emoji, which is why it looks finished; hug is the text `⊂⊃` and marshmallow is `☁`.
- **Decided:** cute pixel-art icons, each one looking like a pixelated version of the usual emoji for that Action. They go in the asset manifest like the other sprites.
- **Gaps:**
  - Do smile, drink water and the four Reactions get pixel-art icons too? Presumably yes, for consistency.

### B2. Uniform stacking: up to 25, then a new bundle

- **Asks:** stacks of the same Action seem to top out at 18 or 20 at random. Make it uniform: a stack holds up to 25, and the 26th starts a new *Bundle* of that Action.
- **Code today:** the "random" cap is a real effect. The Inbox takes the newest `INBOX_CAP = 20` Actions across **all** kinds *before* grouping them by sender and kind (`src/view-model.ts`, `inbox()`). So a heart stack is 20 minus whatever else arrived, and Actions older than 7 days drop out too.
- **Gaps:**
  - Where does the 25 apply: the Inbox card, the pending bubble over the Character, or both? Today they come from the same list.
  - Is there still a cap on the whole Inbox (number of Bundles, or total Actions)?
  - When someone Reacts to a Bundle, does the Reaction cover just that Bundle of 25, or every Action of that kind?

### B3. Flying Actions and physical Actions

- **Asks:**
  - Kiss splits into a *Flying Kiss* (today's projectile) and *Giving a Kiss*. Hug splits the same way.
  - A *Physical Action* is one-off: it doesn't pile up, and it can only be sent when the receiver is not Offline.
  - Giving a Kiss plays like this:
    1. The giver walks up to the receiver.
    2. The giver closes their eyes and gives the kiss, with a slight shake or nod of the head.
    3. Both Characters blush, and effect icons float up as they do for the flying version.
  - Giving a Hug is similar.
- **Decided:**
  - A Physical Action sent to an **Away** Member doesn't play the walk-up. It reaches them as a notification instead.
  - Physical Actions land in the Inbox, but they can't be Reacted to the way flying Actions can. They are something that happened to you, not a message sent to you.
  - In the Inbox they read as "Alice got up to give you a hug, 2 hours ago" (or a kiss).
  - Dismiss clears them along with everything else in the Inbox. *(Agent's call, delegated by the human.)*
- **Gaps:**
  - Online but with the tab hidden counts as Online, not Away, so the walk-up plays while nobody is watching. Is that fine?
  - **Clashes** (the human asked what this meant, so here it is plainly): the walk-up is choreography that takes a few seconds and moves Characters around the Room. Decide what happens when it collides with something else:
    - the receiver starts a Break and walks to the couch while the giver is walking toward their Desk;
    - the giver is already on the couch, or already walking;
    - Bob hugs Alice while Carol is also on her way to kiss Alice;
    - the receiver leaves the Room, or goes Offline, mid-walk.

    Simplest rule to propose: one Physical Action per pair of Characters at a time, the walk goes to wherever the receiver currently is, and anything that arrives during a walk waits or turns into the flying version.
  - Every Member's screen should show the same walk. Today each client derives what it shows from the stored data, so a Physical Action probably needs to be an event in `events` with a new `type`, plus rules for it.
  - How long does it last? Does the giver walk back to their seat afterwards?
  - Every client must play the walk the same way. Is it an event in the `events` log with a new `type`, and do the rules need to change?
  - What does a hug look like in pixels when Characters are 16px?
  - Sprite work: closed eyes, blush and head-shake frames for each **Base** (cat, dog, octopus).

### B4. Fill someone's Mug or bottle

- **Asks:** a Physical Action that fills another Member's Mug or water bottle.
- **Gaps:**
  - Is the choreography: the giver walks to the refill machine (A6), then to the receiver?
  - **Security change. Decided: write an ADR for it.** Today the rules only let a Member Refill their own Mug, and a test checks it ("nobody can Refill another Member's Mug"). Letting others fill it changes `database.rules.json` and the data model. The ADR should settle who may fill, and how abuse is limited.
  - Same "not Offline" rule as B3?

### B5. Bug: Actions fly from Desk to Desk during a Break

- **Asks:** flying Actions should go from Character to Character. Physical Actions (B3) have Character A walk up to Character B. Sending an Action while someone is on a Break today makes the effect fly between the Desks, not between the Characters.
- **Code today:** confirmed. `fly()` in `src/room-scene.ts` takes its start and end points from `member.spot.seat` and ignores where the Character actually is (Break spot, or mid-walk).
- **Gaps:** none. This is a small fix that could be its own ticket now, before the larger work.

---

## C. Motion

### C1. Working motions at the Desk

- **Asks:** background motion for a Character at their Desk:
  - hands or paws on the Desk, typing on the keyboard and moving the mouse;
  - now and then: writing in the open notebook, opening a book, watering the plant, drinking from the Mug.
- **Decided:**
  - The working motions play during Focus and while the Member is Away.
  - The Character's hands or paws rest on the Desk.
  - Time split:

    | Motion | Share |
    |---|---|
    | Typing (keyboard and mouse) | 55% |
    | Writing in the notebook | 12% |
    | Drinking from the Mug | 12% |
    | Opening a book | 5% |
    | Watering the plant | 5% |
    | Still | 11% |

  - **Timing and switching** (the human's later answer, which refines the split above):
    - Every motion is short. Durations differ: plant is longer than book, which is longer than notebook. *Typing* (the human's term for keyboard and mouse movement) is short and is the default motion.
    - Switch motions only at the end of a motion.
    - Occasionally switch from typing to plant, book, notebook or still, with set probabilities.
    - Make it slightly pseudo-deterministic: while the Character is doing non-typing motions, the chance of switching back to typing grows in proportion to the time spent away from typing.
  - Every motion must work while seated, so Actions other Members send (flying or physical) can play on a seated Character.
  - Drinking from the Mug is one of the non-typing motions.
  - The table above is the target long-run share. Tune the switching probabilities and durations so that, over time, the split comes out close to it.
- **Gaps:**
  - What does the Character do at the Desk when Online with no timer, and when Offline?
  - Is the timing random on each client, or the same on every client (seeded)?
  - Does drinking from the Mug drain it, or is it only for show?
  - With `prefers-reduced-motion`, does all of this stop?
  - Art budget: frames per action × 3 Bases × facing left and right.

### C2. Bobbing only on Breaks

- **Asks:** the working motions replace today's bobbing idle animation at the Desk. Bobbing can come back for Breaks.
- **Gaps:**
  - Bobbing while walking to the couch, or only once there?
  - Trap from the last session: a CSS `transform` on `.character` breaks the idle animation. See `docs/agents/handoff.md`.

---

## New terms to settle in `GLOSSARY.md`

*Flying Action*, *Physical Action*, *Bundle*, *Couch*, *Refill Machine*, *Water Station*, *Water Bottle*, *Desk props* (plant, keyboard, mouse, notebook, books), *Group Chat*, *Pair Chat*. Also decide whether "kiss" and "hug" stay as **Action** names or become two kinds each.

## Other open items to fold in

These were left open from the MVP code review:

- **Offline Focus becomes a Break:** an Offline Member's Focus still turns into a Break and opens a Break Invitation others can join.
- **ADR-0002 is out of date:** it gives the Room size as 192×108 instead of 176×144.
- **Glossary clashes:** the code uses `seat`, `Slot` and the timer phase `"idle"`, which are words the glossary avoids.
- **`localStorage` in `main.ts`:** it has no try/catch, so the app won't render where storage is blocked.
- **Pop out:** the confirm dialogs and Copy link don't work while the Room is in the mini window.
- **Joined Breaks:** "(with Bob)" stays after the host ends their Break early.

## New goals

### G2. Small chat

This is the "small chat" add-on from the MVP spec's Out of Scope list.

- **Decided:**
  - A simple chat inside the Room. Each chat keeps only its last 20 messages. Messages are at most 200 characters.
  - With 2 Members there is one chat between them.
  - When a third Member joins, that chat becomes the *Pair Chat* of the first two, and a new *Group Chat* starts for all three. Every pair of Members has its own Pair Chat, and the same happens as a fourth joins.
  - A Pair Chat is private: the rules must stop other Members reading it, so pair chats need their own paths in the data model.
  - When a Member leaves, their Pair Chats are kept, archived. The Group Chat stays a group and just loses that Member.
  - Example, 2 → 3 → 2 Members: the original chat stays private between the first two, the 3-way Group Chat now exists, and it drops to 2 Members when the third leaves.
  - Chat messages never trigger notifications.
  - Chat gets its own pane, with a selector at the top to pick which chat. Each chat is a tab in that selector, and new chats are added as new tabs.
  - The Pair Chat is the default tab. After 2 → 3 → 2, the two remaining Members land on their Pair Chat, not the 2-person Group Chat.
  - Anyone who was a member of an archived Pair Chat can still read it.

  The human delegated the rest to the agent. These are the agent's calls; revisit them only if they conflict with something:

  - **Archived chats are read-only.** Nobody can write to an archived Pair Chat. If the Member who left rejoins the Room, the Pair Chat with each Member who is still there becomes active again, with its history. A Pair Chat belongs to its two uids, so this falls out naturally.
  - A Member who has left can't open the Room, so in practice only the Member who stayed reads the archive until the other one rejoins.
  - **When the last Member leaves**, the Room is deleted and every chat goes with it, as the spec already says for all Room data.
  - **Placement:** Chat is a fourth tab next to Send, Timer and Me, in both the Compact (phone) and Wide layouts. The chat selector sits at the top of that tab's panel.
  - **Unread:** a quiet dot on the Chat tab and on each chat's tab in the selector. No count in the title, no favicon badge, no system notification.
  - Chat does not appear in the "while you were away" Inbox card.

### G3. Football near the Couch

This is the "football" add-on from the MVP spec's Out of Scope list.

- **Asks:** a football near the Couch (A4) that Members can play with.
- **Decided** (grilling, 2026-12-11):
  - A regular Break means sitting on the Couch. During a Break a Member picks a *Break Activity*: Couch (default), Football or Stand. Play music and Jenga come later.
  - The Football is shared: one record per Room (position, last kicker, when). Only Members on a Break may kick it; each kick is one write that every screen animates the same way. No physics, no score.
  - Only Members on a Break can play. The Football sits still during Focus.
  - Stand: the Character stands beside the Couch with a small stretch. Visual only.
  - The Break Activity buttons sit on the Timer panel during a Break. A Member can switch any number of times.
  - Each Member's Break Activity is stored, so everyone sees it, and it clears when the Break ends.

### G1. Notifications don't work in Chrome on Android

- **Asks:** system notifications don't appear in Chrome on Android. Debug this later.
- **Notes for whoever picks it up:**
  - Likely cause: Chrome on Android doesn't support `new Notification(...)` from a page; it throws. Notifications there must go through the service worker with `registration.showNotification(...)`. `src/notifier.ts` line 34 uses `new Notification(...)`.
  - The service worker is only registered in production builds (`main.ts`), so this has to be tested against a build, not `npm run dev:emu`.
  - Use `/diagnosing-bugs`: get a red signal on a real Android device first.

## Design rule: anchor things where they touch the floor

From the human's prototype review: when something stands on something else (a Couch on a rug, a Desk's shadow, a plant on the floor), centre it on where its feet touch the floor, not on the middle of its drawing. Seen from above at an angle, the visual centre of an object sits higher than its footprint. Centring a rug on the Couch's drawing looks wrong; centring it on the Couch's feet looks right.

## Room look (prototype review, 2026-12-11)

- The isometric room and the sunny daylight look are rejected.
- "Lofi night" placement is the base: V/X Desks re-centred, Characters in front of the Desk, machines top corners, Couch bottom centre.
- Desks are 50% bigger than in the first prototype so the props read. Bigger monitor. The Water Bottle sits next to the books.
- Themes still under review: Lofi night (city skyline in the window), Christmas (snowy mountains, decorations, tree and gifts), Beach.

## Suggested order

1. Fix B5 now; it is a bug and needs no decisions.
2. Grill item A (look, Desk, layout) first, because B3, B4 and C1 depend on where things sit and how big the Desk is.
3. Then grill items B and C together. Physical Actions, the refill machine and the working motions share walking, poses and sprite frames.
