# UX review for v0.4.0

We played Mitsein v0.3.1 on 2026-12-25 as a long-distance couple, one on a laptop and one on a phone. The art, the Room and the small gestures already work well. The biggest problems are that a couple loses shared moments to the Break timer, that starting something together takes too much work, and that nothing grows on the first evening.

Each issue has a size: S is an hour or two, M is about a day of human work, L is more. The sizes are guesses.

## How we tested

We played five journeys on the local emulators:

1. First night: find the site, make a Room, send the link, join from a phone.
2. Weekday Focus: work side by side.
3. Break: Couch, hugs, Arcade.
4. Slow evening: Garden, Farm, fishing, cooking.
5. A month in: coming back to an older Room. We looked at sandbox scenes and code for this one.

Two agents, Mia and Leo, also played an evening together without knowing what we had found.

## Fix first

These break a shared moment or lose a new user.

1. **The Break timer ends your game.** Our 5-minute Break ran out during a Pool match. Both players went back to their Desks with no warning and no message. The match is saved, but you have to start a new Break and find "Back to the match" in the Arcade list. Keep the game open until the match ends, and warn at one minute with an "Add 5 minutes" button. `src/room-screen.ts:1018`. M

2. **Your partner isn't told that you want to play.** Alice opened Pool, and Bob saw only a small icon over her head. The Arcade list he opened said "Pool", with no sign that she was waiting. "Join Alice's Break" joined her timer and left him on the Couch. Send an invitation that names the game, such as "Alice wants to play Pool. Join", and have it walk you there and open the lobby. M

3. **"Join Alice's Break" stays up when you are already together.** After a shared Focus, both people are on the same Break on the same Couch, and both still see the button. On a phone it covers the Couch. Each rolled-over Break counts as its own, so `src/view-model.ts:300` offers it. Hide it when the end times match. S

4. **A custom Focus length doesn't save.** Type 50 in Focus and move to Break. Within a second Focus goes back to 25, and Save stores 25. This happens every time. The one-second refresh overwrites any field without the cursor, `src/panels.ts:580`. Leave edited fields alone until Save, and say "Saved". S

5. **The invited partner lands on an empty page.** The link shows "Sign in to join this Room." and a Google button. It doesn't say who invited you or what Mitsein is. Show the demo Room and one sentence above the button. Naming the inviter needs a small public record, because a signed-out visitor can't read the Room. S without the name, M with it

6. **The home page has an invisible heading, and Sign in is off screen.** "What you can do here" is cream text on a cream card, `src/style.css:648`. The only button sits about 1,150 px down, below the fold on both a laptop and a phone. Put a second button under the logo. S

7. **Failed sign-in says nothing.** If you close the Google popup or the browser blocks it, `startSignIn` (`src/main.ts:65`) has no error handling, so the page does nothing. Google also refuses sign-in inside some in-app browsers, which is where a link sent in a chat app may open. Show a message with a "Try again" button and an "Open in your browser" hint. S. From the code, not reproduced.

## First evening

8. **You both arrive as the same orange cat.** Nothing asks you to choose a look, and the Wardrobe is inside Settings. Make choosing a Character the first step of the welcome, before the text. S

9. **There is no invite button where you need one.** Alone in a new Room, Send says "Invite a friend" with no link. The link is in Settings, below Theme, in a sheet twice the height of the screen. Put a "Copy invite link" button in Send, Chat and on the empty Desk, and use the phone's share menu. The first "Copy link" button after creating a Room gives no feedback either, `src/main.ts:110`. S

10. **Nothing pays off tonight.** The fastest crop takes 80 minutes of Focus, a calf needs about 200, and the Pantry starts empty. You can't cook or feed an animal unless you catch fish. Start each Room with a small welcome basket, such as two carrots, a tomato and an egg, and one Plot that is nearly ripe. Then a couple can cook, serve a Dish and feed Clover on day one. S

11. **Fishing is hard to learn.** Mia lost her fish after two pulls. Make the first catch easier for each person, then use the normal speed. S

## Focus

12. **"Take a Break" is the biggest button during a Focus.** One tap ends the Focus, with no confirmation. Make it small, and ask when more than a minute is left. `src/panels.ts:549`. S

13. **The countdown is hard to see.** It is small text in the side panel, and the browser tab shows only the Room's name. Put the time in the tab title, and a clock in the Room. The Pop out window would help too, but it is under Account in Settings. S

14. **The end of a shared Focus has no message.** You both walk to the Couch, which is lovely, and nothing says what you did. Show "You focused together for 25 minutes", with what grew. S

15. **There are no rounds.** Every Focus is started by hand, and there is no longer Break after a few. Add "Start the next Focus together", and presets of 25/5, 50/10 and an open-ended evening. M

## Playing together

16. **An abandoned match keeps waiting.** Mia walked to the Garden during Pool, and Leo's screen still said "Mia shoots...". A player who leaves the table still counts as available until a 45-second limit passes, and then the turn can come back to them. Say "Mia left the table" and offer to end or pause. M

17. **On a phone, a game hides Chat, reactions and the Break timer.** Add a small bar with four reactions and the time left. M

18. **Being close is mostly a button.** On the Couch you can only sit. Let two people there hold hands, lean in, nap or share a blanket. The Garden and Farm need the same, such as petting one animal together or fishing side by side for a shared catch. M

19. **Kiss and Hug appear twice in Send.** One row throws an icon and the other walks over, but the labels are the same. Label the second row "Walk over", or merge them. S

20. **There are two Footballs.** One is the ball in the Room and the other is an Arcade game. Rename the Arcade one. S

21. **Pool is wordy and hard to aim.** The rules are one dense paragraph, and the aim line is short. Use three short lines or pictures, and offer a longer aim line. S

## On a phone

22. **The screen is badly used.** With the panel open, the Room gets about a third of the height and Characters are roughly 25 px wide. With it folded, about 40% of the screen is empty. Popups fold and unfold the panel, so the scene changes size each time. Fill the height when folded, and keep one scale. M

23. **The sound buttons cover the plant and part of the radio.** Move them into the top bar. S

24. **Member cards overflow.** "Online, in the Garden" pushes the edge of your own card and the Away button off screen. Shorten the status to an icon. S

25. **"Go to" is too long.** It has 13 buttons in the Room and more outside, including one for each Plot and animal. Group it by place, and drop the Plots and animals. S

## Staying for months

26. **Mitsein can't reach you when it is closed.** Alerts work only while the page is open, so a heart or a Letter waits unseen until you happen to come back. This is the largest risk for a long-distance couple. Push needs a sender, which ADR 0001 rules out today, so it needs a decision from you. A cheap first step is a "Tell Bob" button that opens the phone's share menu with a ready message. S for the button, L for push

27. **There is no shared history.** Together time covers this week only, and the log is deleted after 8 days. Couples would come back for a scrapbook: total hours, first fish, longest evening, anniversaries. Store a running total now, because the past can't be recovered later. S for the total, M for the scrapbook

28. **Animals don't remember you.** Pet and Play have no lasting effect, and names are fixed. Let a couple name their animals, and add a slow bond that unlocks small behaviours, such as following you. It should never go down. M

29. **The Collection can run out.** It has 47 entries, and Decorations have fixed places. Seasonal goals for two people, such as "cook three winter Dishes", would reuse what exists. M

30. **There is little to do when you're awake alone.** Letters are slow by design. Add a sticky note on your partner's Desk, or a small gift left there. M

## Reading and navigation

We walked every popup at both screen sizes, plus the changelog page, the guide and Settings.

31. **The guide is a manual.** It has about 1,600 words and is 5,400 px tall with every section open. The popup starts with seven bullets of three lines each. Give each section one picture and at most two short lines, and open the section for the place you are in. M

32. **"How Mitsein grew" is long and backwards.** It starts at v0.1.0, so a returning player scrolls past everything they know. With the lists open it is about 3,200 words. The v0.1.0 list also describes the Focus Plant, which v0.3.0 removed. Put the newest release first, cut each list to its best five lines, and mark removed things. S

33. **Nobody inside a Room hears about a release.** The page is linked only from the home page and My Rooms. Show "What's new" once after an update, with three lines and a link. S

34. **Settings is one long sheet.** It is about three phone screens tall and holds 7 sections. Room settings that change things for everyone sit among settings for this device. Split it into You, Sound, This Room and Account tabs, and put the invite link at the top of This Room. M

35. **Settings hides common things in odd places.** Sign out is inside a closed "Danger" list. The invite link sits below six theme buttons. Themes are names only, with no picture, though they change the Room for everyone. S

36. **There are four ways to go back.** A game has the arrow by the Room's name, "Back to Room", and in Desk Hop also "Leave". Popups have a cross. The arrow leaves the Room entirely, and it sits just above "Back to Room". Hide the arrow during a game, and drop "Leave". S

37. **Item lists repeat themselves.** Cooking, the festival and the Merchant give each item its own row, so three eggs take three rows and a full Pantry could take 60. Show one row per kind with a count. Keep the "grown by Bob" detail for the Pantry. S

38. **The main button is far from the choice.** At the picnic, "Put it on the blanket" is greyed out above the list you must pick from. Put it at the bottom, as the Campfire does. S

39. **Decorate is a list of ten "empty" rows.** You pick "Left floor" from words, with the Room hidden behind the popup. Mark the places in the Room and let people tap one. M

40. **The Merchant's book is slow.** Four offers take five pages, and choosing what to give adds two more. Put the Trade button on each offer, and pick the items for people unless they want to change them. S

41. **The Collection repeats "Not found yet" up to 47 times over 14 pages.** Show a grid of grey shapes, 12 or more to a page, and the hint when you tap one. S

42. **Text lines run into the popup's edge.** On a phone the guide has almost no side margin. Every popup uses the same text size for body, labels and notes, so nothing stands out. Add 8 px of padding and a larger size for headings. S

## The games we have

We played Desk Hop and the Tower alone, and looked at Football's lobby and pitch in the sandbox.

43. **The Tower is tiny on a phone.** Each block is about 15 by 9 px, and the Tower fills a sixth of the screen's width. Make it fill the space. S

44. **The Tower is too steady.** A script that stopped the marker at fixed delays pulled six blocks and nearly always hit the green. Shrink the green zone as the Tower gets taller. S

45. **Desk Hop doesn't say what hit you.** Our run ended after 9 seconds with only "Run over" and a score. Name the cause, such as "A rolling chair got you", and show the controls before the first run. S

46. **Most games reward being good, not being together.** Pool and Football have a winner. The Tower and Desk Hop are the only shared ones, and nothing marks a shared record. Say "Your best Tower together: 24 layers" in the Arcade. S

## New games

A Break is 5 minutes, one person is often on a phone, and partners differ in skill. So a new game should last under 5 minutes, need only taps, and be easy to pick up in one line.

A board game also doesn't need both people at once. We suggest a **Games table** in the Room, where a board stays out between Breaks. You make a move when you pass, and your partner finds it later. This gives a couple in different time zones a reason to come back, which also helps with issue 30.

| Game | Length | Why it fits | Size |
| --- | --- | --- | --- |
| Othello, 6 by 6 | 3 to 4 minutes | One rule, and the pieces can be your Characters. A full game is 32 moves at most. | M, for the first board |
| Drop four, 7 by 6 | 2 minutes | Everyone knows it. It can reuse Othello's board and turns. | S after Othello |
| Dots and boxes, 4 by 4 | 3 minutes | It works well one move at a time, all day. | S after Othello |
| Pairs | 2 to 3 minutes | You both turn cards from the crops, fish and Dishes, and try to clear them in few turns. It is played together. | S after Othello |
| Same answer? | 2 minutes | Both answer a question, such as "Beach or mountains?", and see if you match. Answers must stay hidden until both are in. | M |
| Draw and guess | 5 minutes | Bad drawings are half the fun. It needs live drawing on two screens. | L |
| Hide the snacks, 5 by 5 | 4 minutes | A small Battleship with Pantry items. The rules must hide each board from the other player. | L |
| Jigsaw | Days | One shared picture of your own Room, a few pieces each Break. | L |

We would build the Games table with Othello first, then Drop four and Pairs on the same board code. Same answer? is the best one for couples and the cheapest to add to over time, because new questions are only text.

Some notes on Othello:

- We made a playable sketch. In 40 random games on a 6 by 6 board, each took 31 or 32 moves and neither side had an edge.
- With perfect play the second player wins on this size, so swap who starts each game.
- Show the legal squares as dots. That removes most of the need for rules text.
- Pool and Football already share a lobby and turn code in `src/team-match*.ts`. A two-player board can skip teams and start when the second person sits down.
- Chess and card games are a worse fit. Chess takes too long and shows up skill gaps, and card games need more hidden information.

## Suggested v0.4.0

We would call the release "Together" and ship issues 1 to 10, 12 to 14, 16, 19 and the running total from 27. Most are small, and they cover the whole path a new couple takes on their first evening. From the reading list we would add 32, 35 to 38 and 43, which are all small. The Games table with Othello could be the new thing people talk about, or the start of v0.5.0 if the fixes take longer. Issue 26 needs your decision before anyone builds it.

Issue #115 lists language packs and a new theme for v0.4.0. We would move both after this work, because translating text that is about to change costs twice.

## What works, so keep it

- Both people sitting down on the Couch together when a Focus ends.
- The snowy Garden and Farm, and lines like "Clover leans into your hand".
- The name sign over the Door when someone is outside.
- Nothing wilts, starves or punishes you for being away.
- The Pool table on a phone.

## What we didn't cover

- We played Desk Hop and the Tower alone, never as two. We didn't finish a game of Arcade Football.
- We opened the Merchant, festivals, Letters, cooking and Decorate in the sandbox, with a stocked Pantry. We didn't earn anything over real days.
- We didn't listen to any sound.
- We tested in Chrome only, with an emulated phone and fake sign-in.
- Agents aim badly, so issues 11, 21, 44 and 45 need a check by hand.
