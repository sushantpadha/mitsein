# Factory batch 1: what happened and where the tokens went

Batch #172, 2026-12-26: ambient sounds (#111), phone player list (#169), a playthrough runner (#170) and playthroughs for every feature (#171). Follow-ups: #173 (spend), #174 (factory).

## Verdict

- **The factory worked.** All four tickets were built in 3h17m, with 28 of 28 playthroughs passing. The gate and review did their jobs.
- **It is still expensive to orchestrate.** The orchestrator took 29% of raw tokens against a target of under 10%.
- **Not finished at the time of writing:** the demo awaits approval, so nothing is merged to `main`.

## How the spend was measured

`scripts/factory/spend.py` reads Claude Code and Codex logs. "Weighted" tokens use API price ratios (input 1, cache write 2, cache read 0.1, output 5). Plan limits are not published, so treat weighted figures as the best available proxy.

Two views of the same spend, which must not be added together:

- **Action:** what each request did.
- **Context:** what each request was re-reading.

Activity is guessed from tool names and shell command text. Small rows are rough.

## Batch total

37.4M raw, 7.31M weighted, about 3 points of the weekly limit (estimated from this week's totals).

| Token type | Raw | Weighted share |
|---|---|---|
| Cache read | 35.8M (96%) | 49% |
| Cache write | 1.17M | 32% |
| Output | 0.26M | 18% |
| Uncached input | 0.08M | 1% |

### By work, no overlap

| Work | Weighted | Share | Of which browser and screenshots |
|---|---|---|---|
| Playthrough tooling (#170, #171 and its fix) | 2.63M | 36% | 0.75M |
| Orchestrator | 1.70M | 23% | 0.19M |
| Samples to pick from (sounds, mockups) | 1.63M | 22% | 0.52M |
| Building #111 and #169 | 1.14M | 16% | 0.19M |
| Codex Sol review | 0.21M | 3% | 0 |

The last column counts a request in full if it drove the browser, else only its share of browser output in context.

### By action and by context

| | Action | Context |
|---|---|---|
| Fixed prompt (system, tools, project docs) | | 33% |
| Reading code and docs | 27% | 30% |
| Browser and screenshots | 20% | 10% |
| Writing code and docs | 13% | 6% |
| Talking and thinking, no tool | 9% | 2% |
| Ledger, lock, issues | 9% | 4% |
| Tests and typecheck | 8% | 4% |
| Everything else | 14% | 11% |

### By thread

| Thread | Requests | Weighted | Mean context |
|---|---|---|---|
| Orchestrator | 85 | 1.70M | 138k |
| #171 playthroughs | 40 | 1.69M | 229k |
| Sound candidates | 25 | 0.73M | 127k |
| Player list mockups | 29 | 0.64M | 94k |
| #111 build | 14 | 0.55M | 131k |
| #170 runner | 21 | 0.53M | 98k |
| #169 build | 22 | 0.50M | 95k |
| #171 fix | 26 | 0.41M | 87k |
| Final sound page | 9 | 0.25M | 66k |
| Sol review | 18 | 0.21M | 65k |
| Mute fix | 6 | 0.09M | 47k |

### Per line added

Tests and docs count as lines.

| Ticket | Lines | Weighted | Per line |
|---|---|---|---|
| #170 | 492 | 0.53M | 1.1k |
| #171 and fix | 1,053 | 2.10M | 2.0k |
| #111, with sound pages | 575 | 1.62M | 2.8k |
| #169, with mockups | 121 | 1.14M | 9.4k |

## Is playtesting the main cost?

**In this batch it is large, but mostly because the playthroughs were a feature being built.** Across the project's history it is not the main cost.

- Building the playthrough system was 36% of the batch. It found one real crash (Desk Hop).
- Agents checking their own work in the browser, outside that, was about 5%.
- Screenshots for sample pages are a cost of asking the human to choose, and would stay with manual testing.

So manual testing would have saved at most about 5% on the other tickets. Not asking for the playthroughs would have saved 36%.

The playthroughs keep costing: about 1,000 lines of scripts to keep working as the UI changes, and a full run of about 9 minutes. About 19 commands in the batch ran them, some for one scenario.

## Where the spend really is

1. **Re-reading context.** Every request re-sends the conversation. 71% of all weighted tokens on this project went on requests with over 100k of context.
2. **The fixed prompt.** A Claude thread starts at about 40k tokens, and Codex at 19k. Named parts: system prompt, deferred tool names, skill list, project instructions, agent types and MCP instructions, about 20k. The rest is probably tool schemas.
3. **Reading code.** Six threads each read `room-scene.ts` and `room-screen.ts`. Results over 10k characters made up 61% of all tool output by size.
4. **Reading oversized output back.** Six times, output too long to show was then read back whole: 5% of the batch.

## Project history

238M weighted (1.26B raw) since 2026-12-10, including this analysis.

| Week of | Weighted | Mean context | Browser, action | Browser, with context | Fixed prompt |
|---|---|---|---|---|---|
| Dec 7 | 44M | 135k | 22% | 28% | 39% |
| Dec 14 | 33M | 105k | 9% | 11% | 38% |
| Dec 21 | 161M | 144k | 15% | 17% | 28% |

The first two columns of browser figures are not additive: the second includes the first.

| Request context | Share of weighted |
|---|---|
| under 50k | 8% |
| 50-100k | 22% |
| 100-200k | 41% |
| 200-400k | 30% |

Minor: 30 expired-cache rewrites cost 3%, and 56 read-backs of oversized output cost 1.4%. Subagent files were 11%.

## The run itself

- **Human input:** the features, one round of answers, a mockup pick, two rounds on sounds, and the sharing and tuning requests. No messages after the last sample approval. Two messages only relayed rule changes from another session.
- **Taste took two rounds.** Volume and frequency could only be judged after picking the sounds.
- **One worker failed usefully:** #171 hit a real bug and said so; a fix worker passed.
- **Review:** one Sol pass, four findings, one fixed, three listed for the demo.
- **Weekly limit:** reached the `STOP` line (80%) after all tickets had started. The human had said to build the sounds regardless.
- **Departures from `factory.md`:** the final sound page was built without an isolated worktree; the orchestrator read worker reports early to fill the demo's choices.
- **Not checked:** the sounds inside the app, kill and resume, unattended restart.
- **Laptop:** not measured over the whole run. Early on it had load 5 of 16 and 9-10 GB of 15 GB in use.

## Directions for later

Listed in #173. None are applied here.
