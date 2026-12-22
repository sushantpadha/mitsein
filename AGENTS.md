## Hard rules

- Run `npm run dev:emu` (Firebase emulators plus the Vite dev server). Never point automated browsers at production Firebase.
- Keep agent playtesting cheap. The human's own play and re-prompting is the main feedback loop, so don't spend many tokens driving the browser.
- After a UI change, do one quick check: load the page in `pw-desktop` and `pw-mobile` and read the console (console errors are failures). Take at most one screenshot, and only when the change is visual and you can't confirm it from code or the DOM. Skip long click-throughs, frame-by-frame captures and zoomed crops.
- `scripts/deploy.sh [--rules-only|--site-only]`: deploys database rules, then the Pages site. Production, so only when the human asks. The Pages workflow no longer runs on push.
- **Dev sign-in must stay out of production builds.** Use `import.meta.env.DEV` *literally*. Check with `grep -c "example.com\|9099" dist/assets/*.js`, which must print 0.
- **Don't run `pkill` in a compound command.** It can kill the tool's own shell and silently skip whatever came next. Run it on its own, then check.

## Working with the human

- Never remove or reword a hard rule above. Propose the change instead.
- Small edits: just make them, fast. Don't plan or ask questions for a one-line tweak.
- After a change the human will look at, restart the dev server so they see it. Stop stale servers first.
- When the human hand-tunes values (Layout Editor output, walls, `SIT_IN`, walk paths), keep them when you merge. Say so if your change would move them.
- Before reporting done, check every item in the human's notes against the code. Unapplied notes have been reported as done before.
- Keep docs short and plain.
- For several small unrelated tickets, suggest doing them in parallel worktrees. Merge them, give a demo, and once it's settled, delete every worktree and branch.

## Checks

For a code change, run these and nothing more unless asked:

1. `npx tsc --noEmit`
2. `npm run test:fast` (unit and in-memory tests, no emulators). If you changed the rules, a store or the Room client, also run everything: `npx vitest run` while `dev:emu` is up, else `npm test` (which clashes with it)
3. For a UI change, `npm run check:sandbox` (no emulators needed), and the one-load console check in the hard rules. Sign in with `?as=<name>`. Open a second person (e.g. `pw-mobile` as `?as=bob`) only when the change touches what other Members see.
4. Before a deploy, `npm run build` and the dev sign-in grep above.

`scripts/doctor.sh` checks the dev setup (emulators, stale emulator rules, dev sign-in in `dist`, unpushed commits, attached phone). Run it first when something looks off.

## UI layout and art

The human tunes layout with the dev Layout Editor (`?edit`) and leaves art notes there. When they paste a "Copy for Claude" block, apply it to `src/desk-layout.ts`. See `docs/ui-polish.md`.

## Docs

- `docs/agents/codebase.md`: code layout, testing conventions and traps.
- `GLOSSARY.md` and `docs/adr/`: see `docs/agents/domain.md`.
- `docs/goals.md`: ideas not yet ticketed.
- `CHANGELOG.md` and `docs/release.md`: add each user-visible change to `[Unreleased]`. Every deploy ships under a new release tag, so read `docs/release.md` before deploying.
- Issues: GitHub (`sushantpadha/mitsein`) via `gh`. See `docs/agents/issue-tracker.md`. Triage labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`): `docs/agents/triage-labels.md`.

## Model usage

- Use cheaper agents (Claude: `model: "haiku"` or `"sonnet"`; Codex: GPT-6.2 Sol low) for subtasks and skill calls wherever possible.
- Use smart agents (Claude: Opus or better; Codex: GPT-6.3 Astra medium-high or better) only for really intense work.
