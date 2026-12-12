## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues (`sushantpadha/mitsein`) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Model usage

- Use cheaper agents (e.g. `model: "haiku"` or `"sonnet"`) for subtasks and skill calls wherever possible.
- Use smart agents (Opus or better) only for really intense work.

## Visual testing

- How to debug, fix and polish the UI, including the dev Layout Editor (`?edit`) for placing Desk props, seeing the Football's invisible walls and leaving art notes: `docs/ui-polish.md`. When the human pastes a "Copy for Claude" block, apply it to `src/desk-layout.ts`.
- Run `npm run dev:emu` (Firebase emulators plus the Vite dev server). Never point automated browsers at production Firebase.
- Keep agent playtesting cheap. The human's own play and re-prompting is the main feedback loop, so don't spend many tokens driving the browser.
- After a UI change, do one quick check: load the page in `pw-desktop` and `pw-mobile` and read the console (console errors are failures). Take at most one screenshot, and only when the change is visual and you can't confirm it from code or the DOM. Skip long click-throughs, frame-by-frame captures and zoomed crops.
- Sign in with `?as=<name>` (dev-only fake Google account through the Auth emulator).
- Test multiplayer by opening the same Room in both browsers as different people, e.g. `pw-desktop` as `?as=alice` and `pw-mobile` as `?as=bob`, then confirm each side sees the other's changes.

## Scripts

- `scripts/doctor.sh`: checks the dev setup (emulators, stale emulator rules, dev sign-in leaking into `dist`, unpushed commits, attached phone). Run it first when something looks off.
- `scripts/deploy.sh [--rules-only|--site-only]`: deploys database rules, then the Pages site. Production, so only when the human asks. The Pages workflow no longer runs on push.
