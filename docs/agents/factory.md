# Factory: running a batch

One orchestrator at a time, in the `factory` worktree (`~/.t3/worktrees/mitsein/factory`, reused between batches). It writes no code. The human appears at the opening grilling and the final demo. Why it is this way: `docs/adr/0006-one-orchestrator-factory.md`.

## Limits

State these, and the week's usage so far, in one line at the grilling. The human's answer overrides them for that batch.

- Laptop: up to 60% CPU, leaving 4 GB RAM available. If the human is away, 80% and 2 GB. No fixed number of workers.
- Plan usage: the human must not run out because of a batch. Run `scripts/factory/usage.sh` before the first worker, after each merge and before the review, and do what its word says.
  - `STOP` (week at 80%): start no new ticket. `DEMO` (85%): go to the demo with what is merged.
  - `WAIT` (5-hour window at 85%): `schedule_task` a one-time wake of this thread just after the reset, then end the turn. At most twice a batch.
- Tokens: 40M total a batch, cache reads included. At 28M start no new ticket. At 36M go to the demo.
- Models: Sonnet to orchestrate and build, Haiku for mechanical work, one to three Codex Sol review passes. Opus or Gemini only if the human says.

## Start or resume

`<thread id>` is your own T3 thread: `parentThreadId` from `orchestrator_capabilities`.

1. `scripts/factory/lock.sh take <thread id>`. Run it again on every wake and before every spawn, merge, push or demo. Anything but `OK` means stop and say so.
2. Find the batch: the open tracking issue labelled `factory`, its sub-issues and its ledger comment. No such issue means a new batch: grill, then file it.
3. Git beats the ledger. A merge left open is unchecked: `git merge --abort`. A ticket is done only when its merge is committed on the factory branch. Uncommitted files in a worker's worktree are partial work: hand them to the next worker.

## Grill

Ask every question in one numbered message, each with a default, so the human can answer "defaults, except 3". Include what you need from them: accounts, credentials, assets. If they named the features, ask about those only. Otherwise offer items from the open `Batch #N leftovers` tickets among the candidates. Ask from the issues and the docs without reading source: whatever you read here, you re-read on every later request.

Where taste decides (sounds, layout, art), the grilling ends when they approve samples: build 2-3, send them together, and build unrelated tickets meanwhile. Expect a second round that tunes their picks. Each sample brief says what a sample must beat, as a number taken from their complaint (no taller than today's 62px). Workers check that by measuring, look at one screenshot sheet at the end, and save their scripts beside the samples for the next round. Put samples in one self-contained file they can forward, under the factory worktree's `.factory/demo/`, which outlives the worker. If they say they are away, build your recommendation and keep the alternatives for the demo.

Copy each requirement into its ticket in their words, including ones added mid-batch.

## Build

One worker covers one area: split a ticket such as "every feature" by area first. Start one worker. Add the next once it is working, if `uptime` and `free -g` show room within the laptop limit and `usage.sh` says `OK`. Per ticket:

1. Update the ledger (`gh issue comment <n> --edit-last --create-if-none`): the batch's start time, each ticket `todo`, `running <branch>`, `done <sha>` or `failed`, plus the next step.
2. `delegate_task` with `isolation: "worktree"` and the worker brief, for sample and mockup workers too. Workers start from your last commit.
3. On `PASS`: `git merge --no-ff --no-commit <branch>`, then `scripts/factory/gate.sh`; commit the merge if it passes, else `git merge --abort`. On `FAIL` or a failed gate, send one fix worker the line and the branch to start from. Before the demo, read reports, source or diffs only after a second failure.
4. `python3 scripts/factory/tokens.py <thread id> --since <batch start>`. Write the start with its offset, such as `2026-12-26T18:30+05:30`.

## Feedback, at any time

The batch in hand comes first. A bug or small tweak to it: fix it now. Anything else: file a stub issue labelled `needs-info` with the human's words quoted, tell them its number, and carry on. Stubs are grilled when a later batch is picked.

## Worker brief

> Implement #N. Read `docs/agents/codebase.md` first. Add or update tests. Check with `scripts/factory/gate.sh`, plus whatever "Checks" in `AGENTS.md` asks for the parts you changed (UI, rules, stores, Room client), each run under `flock /tmp/mitsein-heavy.lock`, as is anything that starts the emulators or a browser. Cap long output with `head` or `grep`, and grep a saved output file instead of reading it. Check behaviour from PASS/FAIL and text, not screenshots. Commit on your branch, never push. Write what changed, choices with alternatives, and anything unsure to `.factory/N.md`, and commit it. Reply with one line only: `N PASS <branch> <sha>` or `N FAIL <reason, under 20 words>`.

## Demo

1. Cross-model review of the batch's whole diff. Fix real findings.
2. `npm run play -- --video` for their page, and `scripts/demo.sh` (`--phone` for the same Wi-Fi). The PASS/FAIL line is your check: drive no browser and read no screenshots.
3. Check every requirement in the tickets against the code. Tell the human: done, not done, what nothing has checked, playtest links, choices with alternatives (from `.factory/N.md`), tokens used.
4. After they approve: merge to `main`, push, file the leftovers ticket, close tickets, `lock.sh release <thread id>`. Deploy only if they ask.
5. Clean up: worker worktrees and branches, the batch's build and test output, then `git gc`. Read `docs/agents/keep.md` first.

## Leftovers

Every batch that ends, approved or cut short, files one ticket titled `Batch #N leftovers` (`#N` is the tracking issue), labelled `needs-triage`. Keep it outside the tracking issue's sub-issues, so it stays open when that closes. Changes the human asked for get their own stubs (see Feedback) and are only linked here.

It is complete when each of these has a line or a ticket: every "not done" and "nothing has checked" from the demo, every skipped step of "Checks" in `AGENTS.md`, every check that failed and then passed on a rerun, everything left on disk, everything deferred.

Body, with `none` under an empty heading:

```
Batch #N, <release tag or merge sha>.
## Not checked
## Flaky
## Not done or deferred
## Left on the machine
## Tickets filed
```

Each line outside "Tickets filed" is a checkbox that says what is open, the evidence (command, file or the human's words) and the next step.

## Improving the workflow

Keep this list current when a part is added.

| What | Where |
|---|---|
| Why the factory works this way | `docs/adr/0006-one-orchestrator-factory.md` |
| Measured batches | `docs/research/` |
| Where a batch's tokens went | `scripts/factory/spend.py <thread id>` or `--all` |
| Batch token total, plan usage, lock, merge gate | `scripts/factory/`: `tokens.py`, `usage.sh`, `lock.sh`, `gate.sh` |
| How agents test | `docs/agents/playtest.md` |
| Reading less: outline and the read hook | `scripts/outline.mjs`, `scripts/hooks/read-guard.py`, `.claude/settings.json` |
| Open work | #174 (factory), #173 (spend), #177 (large reads), #178 (refactoring) |

After a batch, run `spend.py`, add a dated note to `docs/research/`, and change this file for what failed.
