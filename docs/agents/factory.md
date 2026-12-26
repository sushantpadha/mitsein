# Factory: running a batch

One orchestrator at a time, in the `factory` worktree (`~/.t3/worktrees/mitsein/factory`, reused between batches). It writes no code. The human appears at the opening grilling and the final demo. Why it is this way: `docs/adr/0006-one-orchestrator-factory.md`.

## Start or resume

`<thread id>` is your own T3 thread: `parentThreadId` from `orchestrator_capabilities`.

1. `scripts/factory/lock.sh take <thread id>`. Run it again on every wake and before every spawn, merge, push or demo. Anything but `OK` means stop and say so.
2. Find the batch: the open tracking issue labelled `factory`, its sub-issues and its ledger comment. No such issue means a new batch: grill the human once, then file it.
3. Git beats the ledger. A merge left open is unchecked: `git merge --abort`. A ticket is done only when its merge is committed on the factory branch. Uncommitted files in a worker's worktree are partial work: hand them to the next worker.

## Build

Per ticket, at most two at once:

1. Update the ledger (`gh issue comment <n> --edit-last --create-if-none`): the batch's start time, each ticket `todo`, `running <branch>`, `done <sha>` or `failed`, plus the next step.
2. `delegate_task` with `isolation: "worktree"` and the worker brief. Workers start from your last commit.
3. On `PASS`: `git merge --no-ff --no-commit <branch>`, then `scripts/factory/gate.sh`; commit the merge if it passes, else `git merge --abort`. On `FAIL` or a failed gate, send one fix worker the line and the branch to start from. Read reports, source or diffs only after a second failure.
4. `python3 scripts/factory/tokens.py <thread id> --since <batch start>`.

Budget is 40M total tokens a batch. At 28M start no new ticket. At 36M go to the demo with what is merged.

## Feedback, at any time

The batch in hand comes first. A bug or small tweak to it: fix it now. Anything else: file a stub issue labelled `needs-info` with the human's words quoted, tell them its number, and carry on. Stubs are grilled when a later batch is picked.

## Worker brief

> Implement #N. Read `docs/agents/codebase.md` first. Add or update tests. Check with `scripts/factory/gate.sh`, plus whatever "Checks" in `AGENTS.md` asks for the parts you changed (UI, rules, stores, Room client), each run under `flock /tmp/mitsein-heavy.lock`. Commit on your branch, never push. Write what changed, choices with alternatives, and anything unsure to `.factory/N.md`, and commit it. Reply with one line only: `N PASS <branch> <sha>` or `N FAIL <reason, under 20 words>`.

## Demo

1. One cross-model review (Codex Sol) of the batch's whole diff. Fix real findings.
2. `scripts/demo.sh` (`--phone` for the same Wi-Fi).
3. Tell the human: done, not done, playtest links, choices with alternatives, tokens used.
4. After they approve: merge to `main`, push, close tickets, remove worker worktrees, `lock.sh release <thread id>`. Deploy only if they ask.
