---
name: software-factory
description: Where the factory design and interruption audit live, and the human's requirements for it
metadata:
  type: project
---

First batch #172 built 2026-12-26 and released as v0.7.0, not yet deployed; leftovers in #179. Design: `docs/adr/0006-one-orchestrator-factory.md`; protocol: `docs/agents/factory.md`; analysis: `docs/research/2026-12-26-factory-batch-1.md`. Open work: #174 (factory), #173 (spend), #177 (large reads), #178 (refactoring; `openRoom` split next, in a fresh thread). Parts are listed at the end of factory.md. #162-#168 are closed, numbers are on #167. Deploy still only when asked.

The human's requirements (2026-12-26): one orchestrator at a time in one reused worktree, subagents branch off it, the demo is merged there; they appear for the opening grilling and final demo, and may drop feedback at any time. Stay on the batch in hand and park the rest as stubs.
