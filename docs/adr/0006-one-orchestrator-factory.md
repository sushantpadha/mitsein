# One orchestrator, one-line results, no message board

The human should steer what gets built, not how. So one orchestrator takes a batch from grilling to demo, and the run is defined in `docs/agents/factory.md`. Settled 2026-12-26 (tracking: #162).

## Decisions

- **One orchestrator at a time, in one reused worktree.** Two sharing a directory edited each other's work in a replay. A T3 thread has no process to hold a `flock`, so the lock is a lease.
- **Workers report to a file and return one line.** Against reporting back in full and a script-only driver, this kept the orchestrator small and left it able to grill and demo. The script used fewer tokens but can do neither.
- **Git is the truth, the issue ledger second.** A fresh agent finished a killed run from those two alone.
- **No separate message board.** Three workers' replies were about 600 tokens of 1.6M. A board adds tool definitions to every agent and a second record. Revisit if workers need to talk mid-ticket.
- **The human's defaults:** merge and push once a demo is approved, deploy only when asked, 40M tokens a batch, one Codex Sol review a batch, demos on the laptop and over Wi-Fi.
- **Keep the batch in hand first.** Feedback outside it becomes a stub issue.

## Changed after the first batch started (2026-12-26)

- **Laptop share replaces the two-worker cap.** The human asked for about 60% CPU and 8 GB RAM with a slow start.
- **The weekly plan limit gates a batch, beside the 40M budget.** A token count says nothing about what is left of the week. `claude -p /usage` does.
- **Sample picks are part of the grilling.** Sounds and layouts need a pick before building, a third visit the first design left out.

## Evidence and its limits

#163 is the audit of why agents pulled the human in: merge gates agents invented for each other, skills that quiz, permissions kept in gitignored memory, fragile demos, no end-of-run report. #165 holds the replay numbers: one run per method, on three small tickets.

Batch #172 missed the spend targets in #167. See `docs/research/2026-12-26-factory-batch-1.md` for the measurements.

## Not yet proven

- Restart without a human (a T3 scheduled task with a fresh session), and pausing on usage limits.
- The demo starts with no Room and loses data when it stops: `--export-on-exit` reads a running `dev:emu` of the same project ID.
- `~/.claude/settings.json` `autoMode.environment` describes another repo, which may be why auto mode blocks pushes here. The human's to change.
