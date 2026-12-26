---
name: two-children-one-heavy-command
description: Run at most two delegated children at a time, and one heavy command at a time across them, because the laptop runs out of memory
metadata:
  type: feedback
---

Run at most two delegated children at a time, never editing the same file, and one heavy command at a time across both (npm ci, check:sandbox, build, full tests, dev:emu).

**Why:** on 2026-12-25 three children in parallel took the laptop to load 50 and filled RAM and swap (14 GB + 8 GB). The human then asked for at most two.

**How to apply:**
- Before starting a child, check `free -h` and `uptime`, and wait if less than about 4 GB is available.
- Have children wrap every heavy command in `flock /tmp/mitsein-heavy.lock <command>`, so they queue for each other.
- Say in each brief: no parallel checks, `check:sandbox -- <name>` while working, one full run before the PR.
- Stop only processes the children own, by process id. No pkill. Leave the user's Chrome alone.
