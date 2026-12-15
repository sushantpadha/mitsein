# Long-term goals

Ideas we want eventually but haven't specced. When one becomes a GitHub issue, remove it from this list.

- **Desk props per Member.** Each Member picks their own Desk props, stored with their profile.
- **Music Break Activity.**
- **Jenga Break Activity.**
- **Offline Focus becomes a Break.** When an Offline Member's Focus ends, it should still turn into a Break the others can join. Not confirmed in code or tests.
- **Action icon size.** At 1:1 a 16x16 icon is as big as a Character, so the bubbles over Characters may need another look.
- **`seat` in the glossary.** The code says `seat` throughout `src/desk-layout.ts`, but `GLOSSARY.md` lists "seat" under Desk's _Avoid_. Define it as its own term (where a Character sits at a Desk) or rename it.
- **Check notifications on Android Chrome.** `src/notifier.ts` uses the service worker's `showNotification` (G1, `507a3a4`), but nobody has confirmed it on a real phone.

## Bugs to fix next session

From playtesting Drinks (#20) and Sounds (#21).

- **Fill popup.** While filling someone else's Mug, the Drink choice should show only at the machine. Today it also shows up front on the Fill Mug press.
- **Paws while drinking.** The paws move away from the body during a sip.
- **Accessories during rotation, Hug and Kiss.** They still don't stay on the body. This is the open part of #19 (accessories move as one).
