# Text players read

How to write for the welcome, tour, demos, guide, popups and notes. The human approved this voice on 2026-12-25. The examples to match are `src/content/tour.ts` and the captions in `src/tour-demos.ts`.

## Voice

Write as a **host** showing a friend around: warm, unhurried, full sentences, "you" and "your friends".

- Open with the scene or the reason to go there, then what you do, then what you get: "Spend a quiet Break at the Pond in the Garden and see what's swimming around today."
- Join clipped fragments into one sentence. "Couch: sit down together. Football: tap to kick." becomes "Sit down together on the Couch, or kick the Football around the Room."
- Say what happens next in place of reassurance. "If it gets away, you can always cast again" does the work of "you lose nothing". One reassurance in a section is plenty.
- Keep a number only if the player decides something with it (days the Merchant visits, pulls to land a fish). Leave out timers, caps and exceptions the screen already shows.
- Use the label exactly as the button has it, and the capitalised terms from `GLOSSARY.md`.
- Name the gesture for each device where they differ: "hold the mouse button, or the strength slider on a phone".

## Length by place

| Place | Shape |
|---|---|
| Welcome | Three short paragraphs: what this is, what you do here, an invitation in |
| Tour bubble | One idea, one to three sentences |
| Demo caption | One instruction, shown at the moment it applies, then the result |
| Guide section | A one-line scene, then two to six points of one to three sentences |
| Error or empty state | What happened or what will be here, then what to do |
| Settings note | What changes when it is on |

A minigame's full rules belong in its lobby. The guide has the controls and how to win.

## Teaching a game

Show, then tell. A looping demo made of the game's own sprites, with one caption at a time, taught fishing better than its five guide points. A new activity gets an entry in `src/content/activities.ts` and a demo in `src/tour-demos.ts`, as well as its guide section and walkthrough.

## Before showing it

- Read a whole section in the app, at phone width, next to the welcome. Rewrite any line that sounds like a manual.
- Run the `unslop` skill's rules over new text.
- `npx vitest run guide -u` prints the guide to `docs/guide.md`. `npm run check:sandbox -- guide tour-basics tour-menu` catches text that no longer fits.
