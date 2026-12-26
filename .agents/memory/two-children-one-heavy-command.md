---
name: two-children-one-heavy-command
description: No fixed child limit; stay within ~60% CPU and ~8 GB RAM, ramp up slowly, one heavy command at a time, cheap models
metadata:
  type: feedback
---

Run as many subagents as fit within about 60% CPU and 8 GB RAM. Ramp up slowly, like TCP slow start: start one or two, check `free -h` and `uptime`, then add more. Use cheap models as much as possible.

**Why:** on 2026-12-25 three children in parallel filled RAM and swap. On 2026-12-26 the human replaced the old two-child limit with this resource cap.

**How to apply:**
- Every brief: wrap heavy commands in `flock /tmp/mitsein-heavy.lock <command>`, never edit the same files as a sibling.
- Stop only processes the children own, by process id. No pkill. Leave the user's Chrome alone.
