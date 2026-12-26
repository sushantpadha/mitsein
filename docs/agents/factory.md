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

1. Run `scripts/factory/lock.sh take <thread id>` on entry, every wake and before each spawn, merge, push or demo. Stop unless it prints `OK`.
2. Find the open tracking issue labelled `factory`. Read its sub-issues and ledger. On resume, keep the original start time, including its UTC offset, and wake count.
3. For a new batch, fetch origin. If the factory checkout was retired, run `git worktree add -b factory ~/.t3/worktrees/mitsein/factory origin/main`. Otherwise fast-forward the clean factory branch to `origin/main`. Resolve any divergence before starting. Grill, then file the tracking issue.
4. On resume, abort an unfinished factory merge and repeat its gate. Verify each done SHA is on the factory branch. Preserve partial worker edits for the next worker.
5. Give workers the absolute path to the factory worktree's `.factory/<batch number>/` directory. Create it once. Reports there survive worker cleanup and stay out of Git.

## Grill

Ask every question in one numbered message, each with a default, so the human can answer "defaults, except 3". Include what you need from them: accounts, credentials, assets. If they named the features, ask about those only. Otherwise offer items from the open `Batch #N leftovers` tickets among the candidates. Ask from the issues and the docs without reading source: whatever you read here, you re-read on every later request.

Where taste decides (sounds, layout, art), the grilling ends when they approve samples: build 2-3, send them together, and build unrelated tickets meanwhile. Expect a second round that tunes their picks. Each sample brief says what a sample must beat, as a number taken from their complaint (no taller than today's 62px). Workers check that by measuring, look at one screenshot sheet at the end, and save their scripts beside the samples for the next round. Put samples in one self-contained file they can forward, under the factory worktree's `.factory/demo/`, which outlives the worker. If they say they are away, build your recommendation and keep the alternatives for the demo.

Copy each requirement into its ticket in their words, including ones added mid-batch.

## Build

Split broad tickets by area. Start one worker. Before adding another, check `uptime` and `free -g` against the laptop limits.

1. Before each spawn and after each merge, check usage and run `python3 scripts/factory/tokens.py <thread id> --since <batch start>`. Treat missing logs as a lower bound. Resolve `UNKNOWN` before adding work. After two waits, demo what passed.
2. Update the same ledger comment by ID. Record the start, wakes, next step and each ticket's state: todo, running with branch and worktree, done with merge SHA, or failed with reason.
3. Use `delegate_task` with `isolation: "worktree"` for each worker, including samples. Workers start from the latest factory commit.
4. On PASS, verify the reported SHA matches the branch tip and the report exists. Run `git merge --no-ff --no-commit <branch>` then `scripts/factory/gate.sh`. Commit only on PASS. Abort a conflicted or failed merge.
5. On failure, send one fix worker the error and original branch. Inspect the diff and report after a second failure. Record skipped checks and flaky reruns as they happen.

## Feedback, at any time

The batch in hand comes first. A bug or small tweak to it: fix it now. Anything else: file a stub issue labelled `needs-info` with the human's words quoted, tell them its number, and carry on. Stubs are grilled when a later batch is picked.

## Worker brief

> Implement #N. Read `docs/agents/codebase.md`. Update tests. Run `scripts/factory/gate.sh` directly. It locks both checks. Wrap each extra check required by `AGENTS.md`, emulator run or browser run in `flock /tmp/mitsein-heavy.lock`. Save long output and grep for failures. Commit on your branch without pushing. Write changes, alternatives, checks, retries and uncertainties to `<report directory>/N.md`. Reply with `N PASS <branch> <sha>` or `N FAIL <reason under 20 words>`.

## Demo

1. Check usage before review. Have another model review the whole batch diff against main. Fix confirmed findings and rerun the gate.
2. Follow `docs/agents/playtest.md`. Run `npm run play -- --video` and `scripts/demo.sh`. Use `--phone` for local Wi-Fi. Check the PASS/FAIL output.
3. Compare each ticket requirement with the code. Read the reports. Give the human playtest links, choices and alternatives, token usage, what passed, what remains and what still needs human judgment.
4. After approval, merge to main and push. Verify the remote SHA before closing tickets. Deploy only on request.
5. Read `docs/agents/keep.md`. When the demo ends, run `scripts/demo.sh stop`. Trash this batch's generated files and reports after recording outstanding items. Keep requested samples and unique work. Remove clean, merged worker worktrees and branches. Keep the factory worktree.
6. File leftovers even if the batch ended early. Release the lease last with `scripts/factory/lock.sh release <thread id>`.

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

Use this index for the post-batch audit.

| What | Where |
|---|---|
| Why the factory works this way | `docs/adr/0006-one-orchestrator-factory.md` |
| Measured batches | `docs/research/` |
| Where a batch's tokens went | `scripts/factory/spend.py <thread id>` or `--all` |
| Batch token total, plan usage, lock, merge gate | `scripts/factory/`: `tokens.py`, `usage.sh`, `lock.sh`, `gate.sh` |
| How agents test | `docs/agents/playtest.md` |
| Reading less: outline and the read hook | `scripts/outline.mjs`, `scripts/hooks/read-guard.py`, `.claude/settings.json` |
| Open work | #174 (factory), #173 (spend), #177 (large reads), #178 (refactoring) |

After a batch, run `scripts/factory/spend.py <thread id>`, add a dated note to `docs/research/`, and change this file for what failed.
