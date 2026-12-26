# Playtesting

Agents check for PASS or FAIL and read text, never screenshots. Look, placement and difficulty are the human's to judge by playing. Aim for the fewest tokens per change checked.

## Where a check goes

Take the first row that can catch the fault.

| What could break | Check | Command |
|---|---|---|
| Behaviour: what happens, to whom, and when | a scenario on the in-memory store (`test/memory-people.ts`), with `advance` instead of waiting | `npm run test:fast` |
| Database rules | `*.emu.test.ts` | `npx vitest run` with `dev:emu` up |
| Layout of any screen state: phone 360x740, small desktop 1280x720, fullscreen 1920x1080 | a scene in `src/sandbox/scenes.ts` | `npm run check:sandbox` |
| What needs a real browser and two people: links, reload, keys and taps, walking, sign-out | a step in an existing journey in `scripts/playthroughs.mjs` | `npm run play -- <journey>` |
| Look and feel | the human | `scripts/demo.sh` |

Short and sideways phones are not checked.

## Journeys

| Journey | Covers |
|---|---|
| `join` | make a Room, pick a look, join by link, the phone's list, stored settings across a reload, sign-out |
| `focus` | start and join a Focus, its end card, the Break, an Action and a Reaction |
| `places` | walking through the Door, things that open on arrival, the Pantry |
| `games` | the Arcade, a two-person game, keys |

## Running

- A passing run prints one line. A failure prints one line each, and `-- details` shows the rest: `npm run play -- details <journey>`, `npm run check:sandbox -- details`.
- Start a long run once in the background and wait to be woken. `check:sandbox` takes about 5 minutes and the journeys 1 minute.
- Run what your change touches; run everything once before a demo.

## Waits

A card that has just appeared ignores taps: use `tapCard`. Move timers with `setTimers`. Where only the network or a walk decides when something happens, wait for what the user sees, with a limit.
