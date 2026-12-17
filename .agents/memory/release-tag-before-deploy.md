---
name: release-tag-before-deploy
description: Every production deploy of Mitsein ships under a new release tag; remind the human to tag and update CHANGELOG.md first
metadata:
  node_type: memory
  type: project
  originSessionId: 8bbbe6b8-0e1e-4944-b4c5-cf2c756a401a
  modified: 2026-12-16T11:27:55.165Z
---

The human wants each deploy tied to a new release tag. `v0.1.0` was cut and deployed on 2026-12-16; #43 tracks `v0.2.0`. Steps are in `docs/release.md`; changes accumulate in `CHANGELOG.md` under `[Unreleased]`.

**Why:** the human asked (2026-12-15) to be reminded at deploy time so releases stay traceable.

**How to apply:** when the human mentions deploying, or work wraps up and a deploy is next, remind them to cut the tag and move the changelog entries first. Add each user-visible change to `[Unreleased]` as it lands.
