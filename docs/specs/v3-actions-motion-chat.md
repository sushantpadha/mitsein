# v3: Action icons, Bundles, Physical Actions, working motions and Chat

This spec covers feedback items B1, B2, B3, B4, C1 and G2 from `docs/feedback/2026-12-11-ui-and-features.md`. They were settled in a grilling session on 2026-12-11. Terms come from `GLOSSARY.md`. B4 changes the security rules, and ADR-0003 records why.

We build them in this order: B1, B2, G2, C1, B3, B4. B1 and B2 are small. G2 doesn't touch the scene. C1 builds the seated poses and the paw overlay that B3 needs. B4 reuses B3's walk-up.

G1 (notifications in Chrome on Android) is a separate bug ticket and is not part of this spec.

## B1. Pixel-art icons

1. Each of the 10 glyphs in `actionArt` (`src/assets.ts`) becomes an 8x8 pixel-art icon, drawn like the usual emoji for that gesture: the 6 Virtual Actions (smile, heart, hug, kiss, drink water, marshmallow) and the 4 Reactions (aww, haha, thanks, return it). Kiss is redrawn too, so the set looks consistent.
2. Icons live in the asset manifest, in the same format as the other sprites. They are drawn 1:1 when they fly in the Room and scaled up on the Send panel buttons and in the Inbox.
3. Physical Actions (B3, B4) have no icon. They are shown as one or two words.
4. **Review later:** the icon resolution. 8x8 is where we start. The human wants to look at 8x8 against something larger once the icons are in the Room.

## B2. Bundles

1. The Inbox groups Virtual Actions by (sender, kind), oldest first, into Bundles of up to 25. The 26th Action of that sender and kind starts a new Bundle.
2. The Inbox card and the pending bubble over the Character both use this rule, because they come from the same list.
3. Delete `INBOX_CAP`. The 7-day expiry (`EVENT_TTL`) is the only limit on the Inbox. There is no cap on the number of Bundles.
4. A Reaction to a Bundle covers only the Actions in that Bundle. `react()` already writes one Reaction per Action id, so it receives that Bundle's ids. An older Bundle of the same kind stays in the Inbox until it gets its own Reaction or is dismissed.

## B3. Physical Actions: Kiss and Hug

### What the Member sees

1. The Send panel gets a second row under the Virtual Action icons, labelled "Physical", with word buttons **Kiss** and **Hug**.
2. These buttons are enabled only when both Characters are seated at their Desks, neither is walking, and neither is part of a Physical Action already. Otherwise they are greyed out. There is no automatic fallback to the Virtual version.
3. The walk-up takes about 8.5 seconds:
   - The giver stands up and walks to the side of the receiver's chair (about 2 s).
   - The giver turns side-on to face the receiver and does the act (about 3.5 s). Its eyes close for the last 1.5 s.
   - Both blush, and one B1 heart floats up from where the two Characters touch (about 1 s). No kiss icon, and no heart over each Character.
   - The giver walks back and sits down (about 2 s).
4. The receiver stays seated. A Physical Action stops whatever working motion (C1) the receiver is in, without waiting for it to end. Afterwards the receiver's motion chain starts again at Typing.
5. During the act and the blush the giver shows its profile sprite, facing the receiver, with its Accessories hidden. Walking stays front-facing, and so does the receiver. The giver draws above the receiver.
   - **Hug:** the giver overlaps the receiver by about 4 px, one paw (in its tint) wraps over the receiver's body, and both squash 1 px vertically, twice. The receiver gets no paws.
   - **Kiss:** the giver leans in 1 px and nods once. Small lips, body-coloured with a pink tip, overlap the receiver by about 1 px.
6. If the receiver starts a Break, leaves the Room or goes Offline during the walk, the walk plays to the end anyway. The giver acts at the now-empty spot and walks back. We don't handle this case specially.
7. If the receiver is **Away**, nobody plays the walk-up. The receiver gets a notification instead.

### Syncing

8. Every client plays the walk-up from the event's `at`. A client that loads or becomes visible more than 8.5 s after `at` doesn't play it. The Inbox carries it instead.

### Inbox

9. Physical Actions appear in the Inbox but have no Reaction buttons. The text is a sentence with no icon, for example "Alice got up to give you a hug · 2h".
10. There is one line per (sender, kind), showing the newest one with a count when there is more than one: "Bob got up to give you a hug (x3) · 2m".
11. Dismiss clears them along with everything else (`inboxClearedAt`).

### Data and rules

12. A new event type: `events/$id: { type: "physical", kind: "kiss" | "hug", from, to, at }`. `type: "action"` stays as the Virtual Action and needs no migration. The two lists of kinds are separate, so "kiss" and "hug" are valid in both.
13. The rule for `kind` checks against the list for the event's `type`.
14. A Kiss or Hug needs the receiver to be not Offline: `rooms/$r/connections/$to` must exist. The rules can't see Away or walking state, so the client checks those.
15. Physical events can't be the target of a Reaction (`replyTo` must point at `type: "action"`, as it does today).

### Art

16. New art for each Base: one side-view (profile) frame with one eye visible. Every profile puts its eye, cheek and mouth at the same pixels, so the closed eye, cheek blush, lips and hug paws are overlays every Base shares. The front blush is one pink overlay every Base shares too. Left and right come from mirroring the inner `svg`, never from a `transform` on `.character`.

## B4. Filling someone else's Mug or Water Bottle

1. B4 adds two more Physical Actions: **Fill Mug** and **Fill water**. They sit in the Physical row on the Send panel.
2. The buttons are greyed out when that drink is already full, and under the same seated-and-idle rule as Kiss and Hug.
3. Walk-up: the giver walks to the receiver's Desk and picks the drink up, carries it to the Refill Machine or the Water Station, fills it there, carries it back, puts it down and walks home. Walks go low: a step out of the seat to a clear column, down, across with feet on the Couch's top line (behind its back where the Desks reach lower), and up. They never touch another Desk or seated Character, and never go under the Couch. A fill stands on the wall side of the receiver's chair. The receiver's level is full in the data as soon as the write lands. On screen, the drink shows as full when the giver puts it down.
   - **At the machine** (a Fill and a Member's own Refill alike): the Character stands right beside it, side-on, and sets the drink under the spout or tap. The drink fills slowly (2.88 s) with a stream. Then the Character picks it up and wipes the Mug's rim or caps the Bottle.
   - 20% of trips: while it fills, the Character steps toward the window, looks at the view and comes back.
   - 50% of trips: after the tidy, a sip there: drink at the mouth, eyes shut, a smile pops, then the drink goes back under the spout to fill the gap (1 s).
   - The choices are seeded from the event's `at` (or `refilledAt`), so every screen plays the same trip. Trips walk at about 59% of the usual speed (30% slower, twice).
4. Fill is allowed while the receiver is Offline. The giver walks up to the sleeping Character and leaves the drink. An Away receiver gets a notification instead of the walk-up, as in B3.
5. Inbox text: "Alice refilled your Mug · 2h", one line per (sender, kind), as in B3.
6. Data: `events/$id: { type: "physical", kind: "fill-mug" | "fill-water", from, to, at }`, written in one multi-path update together with the receiver's `level = FULL` (see C1 for `level`).
7. Rules: any Member may set another Member's `level` to FULL and nothing else. Nobody can lower another Member's level. See ADR-0003.

## C1. Working motions at the Desk

### Motions

1. A seated Character plays short working motions during Focus, while Away, and while Online with no timer. An Offline Character sleeps, as today.
2. The motions and their target long-run shares:

   | Motion | Share | Starting duration |
   |---|---|---|
   | Typing (keyboard and mouse) | 71.7% | 3 s |
   | Writing in the notebook | 12% | 4 s |
   | Drinking from the Mug | ~1.6% | 3 s |
   | Drinking from the Water Bottle | ~1.7% | 3 s |
   | Watering the plant | 5% | 6 s |
   | Still | 8% | 3 s |

   A full Mug (8 sips) lasts about one 25-minute Focus, and a full Water Bottle (5 sips) about 15 minutes of seated time. The rest of the time goes to Typing.

   There is no book motion, because the visual fixes remove the books from the Desk. The book's 5% goes to Typing.
3. Typing is the default. A Character switches motion only when the current one ends. From Typing it sometimes switches to another motion, with set probabilities. While it is away from Typing, the chance of going back to Typing grows with the time spent away.
4. We tune the probabilities and durations until the long-run split matches the table. One vitest runs the chain for 100,000 steps and checks every share is within 3 percentage points of its target, and the two drink shares within 0.3 points.
5. The motions are random on each client and not synced, except for drinking (below). Two screens may show the same Character doing different things.
6. Watering the plant is for show only. The plant has no state.
7. With `prefers-reduced-motion` the motion chain still runs and still sips (so levels stay honest for everyone), but nothing animates: the Character sits still with paws on the Desk.

### Drinking drains the drink

8. The Mug and Water Bottle no longer drain with time. Each stores an integer `level`. A Mug holds 8 sips and a Water Bottle holds 5.
9. Only the owner's client picks the drink motions. When it plays one, it writes `level - 1`. Other clients see the level drop and play the drink motion for that Character. So drinking looks the same on every screen.
10. A drink at 0 is never picked. Its share goes to Typing. The empty drink on the Desk and the status chip remind the Member to Refill.
11. Nothing drains while the owner's tab is closed, while they are Offline, or while they are on a Break. The drink stays where they left it.
12. When a Member receives the "drink water" Virtual Action while seated, with a Water Bottle that isn't empty, their client makes a Water Bottle sip the next motion.

### Data and rules

13. `mugs/$uid: { level, refilledAt }` and `bottles/$uid: { level, refilledAt }`. `level` is an integer from 0 to FULL (8 for the Mug, 5 for the Water Bottle). `refilledAt` stays, because the refill-trip animation and the marshmallow rule use it.
14. The owner may write `level` as `old - 1` (a sip) or FULL (a Refill, together with `refilledAt`). Anyone else may only write FULL (B4).
15. A Room created before v3 has no `level`. Clients treat a missing `level` as full.

### Art

16. Paws are a separate overlay layer, tinted to the Base colour and shared by all three Bases. Each motion is a 2-frame paw loop plus 1-2 prop frames: notebook page, Mug lifted, Water Bottle lifted, watering can. There are no motion frames for each Base. Left and right come from mirroring.

### Bobbing (C2)

17. Bobbing plays only while sitting on the Couch. Walking keeps its walk animation, Football keeps its kick pose and Stand keeps its stretch.

## G2. Chat

### What the Member sees

1. Chat is a fourth tab next to Send, Timer and Me, in both the Compact and Wide layouts. A selector at the top of the panel has one tab for each chat.
2. With 2 Members there is one Pair Chat. When a third Member joins, a Group Chat starts for everyone, and every pair of Members has its own Pair Chat. With 4 Members a person sees 3 Pair tabs and the Group tab. Every tab shows, including pairs who have never chatted.
3. The Group tab shows when the Room has 3 or more Members, or when the Group Chat has ever had a message. After 3 -> 2 Members, it stays only if someone wrote in it.
4. The Pair Chat is the default tab.
5. When a Member leaves, their Pair Chats are archived. An archived chat is read-only, and its tab is dimmed and placed after the live tabs. If the Member rejoins, each Pair Chat with someone still in the Room becomes live again, with its history.
6. With 1 Member, the Chat tab shows "Chat opens when someone joins".
7. A message shows the sender's name and the text. Your own messages are on the right. The time shows on hover or tap. There is no typing indicator, editing or deleting.
8. Unread chats show a quiet dot on the Chat tab and on that chat's tab in the selector. There is no count, favicon badge or system notification. Chat doesn't appear in the Inbox card.
9. Each chat keeps its last 20 messages. A message is at most 200 characters.

### Data and rules

10. The Group Chat lives at `rooms/$r/chat/group` and a Pair Chat at `pairChats/$r/$a_$b`, where `$a` and `$b` are the two uids, sorted. Pair Chats sit outside `rooms/$r` because read rules cascade: every Member can read all of `rooms/$r`, so a Pair Chat there would not be private.
11. Each chat is a ring buffer: `{ seq, messages: { 0..19: { from, text, at } } }`. Sending writes `seq + 1` and `messages/(seq % 20)` in one multi-path update. The rules require the new `seq` to be the old one plus 1 and the message key to equal `seq % 20`. That makes concurrent senders fail and retry. Old messages are overwritten, so nothing needs cleaning up.
12. Message rules: `from == auth.uid`, `text` is a string of 1-200 characters, `at <= now`.
13. A Pair Chat can be read by its two uids and written only while both are Members. Being read-only once archived falls out of this rule.
14. The Group Chat can be read and written by current Members.
15. Each Member stores `members/$uid/lastRead/$chatId = seq`. A chat is unread when its `seq` is greater than `lastRead`. Storing it in the database keeps the dot right across devices. A client also writes `lastRead = 0` for each live Pair Chat it sees, so the chat can still be found once it is archived.
16. When the last Member leaves, the Room and `pairChats/$r` are deleted, and every chat goes with them.

## Done when

- `npm run typecheck` and `npx vitest run` pass, with rule tests for every new path, allowed and refused.
- In `npm run dev:emu`, desktop and mobile both show each feature with no console errors.
- Alice (desktop) and Bob (mobile) in one Room each see the other's Physical Actions, sips and fills, and chat in their Pair Chat. Carol joins and the Group Chat appears. Carol leaves and the Pair Chats with her are archived.
