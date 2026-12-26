---
name: keep-plan-headroom
description: The human must not run out of Claude weekly or 5-hour usage because of this project; check with claude -p /usage
metadata:
  node_type: memory
  type: feedback
  originSessionId: 0f07fd5d-8ec3-46a6-9be5-313aa83ad9ce
  modified: 2026-12-26T13:30:04.414Z
---

"I dont wanna run out due to this project" (2026-12-26). Count the weekly limit as well as the 5-hour one before heavy or parallel work. `claude -p /usage` prints both.

**Why:** the plan is shared with their other work.

**How to apply:** factory batches follow `docs/agents/factory.md` "Limits" and `scripts/factory/usage.sh`. Outside the factory, check before spawning several agents.
