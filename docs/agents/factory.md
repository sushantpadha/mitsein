# Factory: running a batch

One orchestrator at a time, in the `factory` worktree (`~/.t3/worktrees/mitsein/factory`, reused between batches). It writes no code. The human appears at the opening grilling and the final demo. Design: #166.

## Start or resume

1. `scripts/factory/lock.sh take <thread id>`. `HELD` means another orchestrator is alive: stop and say so.
2. Find the batch: the open tracking issue labelled `factory`, its sub-issues and its ledger comment. No such issue means a new batch: grill the human once, then file it.
3. Git beats the ledger. A ticket with no merge on the factory branch is not done. Uncommitted files in a worker's worktree are partial work: hand them to the next worker.

## Build

Per ticket, at most two at once:

1. Update the ledger (`gh issue comment <n> --edit-last --create-if-none`): each ticket `todo`, `running <branch>`, `done <sha>` or `failed`, plus the next step.
2. `delegate_task` with `isolation: "worktree"` and the worker brief. Workers start from your last commit.
3. On `PASS`, merge the branch and run `scripts/factory/gate.sh`. On `FAIL`, or a failed gate, send one fix worker the line. Read reports, source or diffs only after a second failure.
4. `scripts/factory/lock.sh take <thread id>` again (renews it), then `python3 scripts/factory/tokens.py <thread id>`.

Budget is 40M total tokens a batch. At 28M start no new ticket. At 36M go to the demo with what is merged.

## Worker brief

> Implement #N. Read `docs/agents/codebase.md` first. Add or update tests. Check with `scripts/factory/gate.sh`; for UI, follow "Checks" in `AGENTS.md`. Commit on your branch, never push. Write what changed, choices with alternatives, and anything unsure to `.factory/N.md`, and commit it. Reply with one line only: `N PASS <branch> <sha>` or `N FAIL <reason, under 20 words>`.

## Demo

1. One cross-model review (Codex Sol) of the batch's whole diff. Fix real findings.
2. `scripts/demo.sh` (`--phone` for the same Wi-Fi).
3. Tell the human: done, not done, playtest links, choices with alternatives, tokens used.
4. After they approve: merge to `main`, push, close tickets, remove worker worktrees, `lock.sh release <thread id>`. Deploy only if they ask.
