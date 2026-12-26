---
name: headless-pass-fail-checks
description: Agents check behaviour headlessly with PASS/FAIL and text, not screenshots or recordings
metadata:
  type: feedback
---

For agent playtesting, use headless functional checks that report PASS/FAIL and describe failures as text. Screenshots and video are only for the human to look at.

**Why:** the human found batch 1's mockup, orchestration and playthrough spend too high (2026-12-26) and asked for checks without screenshots.

**How to apply:** `npm run play` does this by default. Related: [[keep-plan-headroom]], [[software-factory]].
