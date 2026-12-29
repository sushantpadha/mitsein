---
name: release-tag-before-deploy
description: Every production deploy of Mitsein ships under a new release tag; remind the human to tag and update CHANGELOG.md first
metadata:
  node_type: memory
  type: project
  originSessionId: 8bbbe6b8-0e1e-4944-b4c5-cf2c756a401a
  modified: 2026-12-16T11:27:55.165Z
---

The human wants each deploy tied to a new release tag. See `docs/release.md` for the steps. Add changes to `[Unreleased]` in `CHANGELOG.md`.

**Why:** the human asked (2026-12-15) to be reminded at deploy time so releases stay traceable.

**How to apply:** when the human mentions deploying, or work wraps up and a deploy is next, remind them to cut the tag and move the changelog entries first. Add each user-visible change to `[Unreleased]` as it lands.

2026-12-29: v0.8.0 is released and deployed (it also carried v0.7.0, which never shipped alone). Release tests can fail if a test crosses midnight by the real clock; pin the clock rather than retry.
2026-12-30: v0.8.1 is released and deployed.
