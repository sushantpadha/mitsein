## Hard rules

- Run `npm run dev:emu` (Firebase emulators plus the Vite dev server). Never point automated browsers at production Firebase.
- Keep agent playtesting cheap. The human's own play and re-prompting is the main feedback loop, so don't spend many tokens driving the browser.
- After a UI change, do one quick check: load the page in `pw-desktop` and `pw-mobile` and read the console (console errors are failures). Take at most one screenshot, and only when the change is visual and you can't confirm it from code or the DOM. Skip long click-throughs, frame-by-frame captures and zoomed crops.
- `scripts/deploy.sh [--rules-only|--site-only]`: deploys database rules, then the Pages site. Production, so only when the human asks. The Pages workflow no longer runs on push.
- **Dev sign-in must stay out of production builds.** Use `import.meta.env.DEV` *literally*. Check with `grep -c "example.com\|9099" dist/assets/*.js`, which must print 0.
- **Don't run `pkill` in a compound command.** It can kill the tool's own shell and silently skip whatever came next. Run it on its own, then check.

## Working with the human

This project is vibe coded: you own issues, design choices and implementation. Decide and carry on.

- Never remove or reword a hard rule above. Propose the change instead.
- Ask the human for playtesting, UI and layout calls, performance review, and now and then a retro or maintenance pass.
- **Placement, game difficulty, intuitive UI and good-looking UI** are your weak spots. Grill before building, show it early, and have the human playtest or tune it. A one-line tweak they asked for needs no questions.
- **Art assets** are a strength given some direction. Ask for the direction, offer 2 or 3 sprites, and finish the rest yourself.
- When the human hand-tunes values (Layout Editor output, walls, `SIT_IN`, walk paths), keep them when you merge. Say so if your change would move them.
- Before reporting done, check every item in the human's notes against the code. Unapplied notes have been reported as done before.
- After a change the human will look at, restart the dev server so they see it. Stop stale servers first.
- Run several small unrelated tickets in parallel worktrees. Merge them, give a demo, and once it's settled, remove every worktree and branch.

## Checks

For a code change, run these and nothing more unless asked:

1. `npx tsc --noEmit`
2. `npm run test:fast` (unit and in-memory tests, no emulators). If you changed the rules, a store or the Room client, also run everything: `npx vitest run` while `dev:emu` is up, else `npm test` (which clashes with it)
3. For a UI change, `npm run check:sandbox` (no emulators needed), and the one-load console check in the hard rules. Sign in with `?as=<name>`. Open a second person (e.g. `pw-mobile` as `?as=bob`) only when the change touches what other Members see.
4. Before a deploy, `npm run build` and the dev sign-in grep above.

Before a release, `npm run check:together` (two-player checks against a running `dev:emu`; `-- <check>` for one).

`scripts/doctor.sh` checks the dev setup (emulators, stale emulator rules, dev sign-in in `dist`, unpushed commits, attached phone). Run it first when something looks off.

## Docs

- `docs/agents/codebase.md`: code layout, testing conventions and traps. Read before changing code.
- Read `docs/ui-polish.md` to set up browser checks or apply a Layout Editor "Copy for Agent" block, which names each file to change.
- `docs/agents/player-text.md`: voice, length and demos for any text players read. Read before writing or changing app text, a guide section or a new activity.
- `docs/agents/domain.md`: how to use `GLOSSARY.md` and `docs/adr/`.
- `docs/agents/keep.md`: read before deleting stale files or branches.
- `docs/release.md`: read before deploying, since every deploy ships under a new release tag. Add each user-visible change to `[Unreleased]` in `CHANGELOG.md`.
- `docs/agents/issue-tracker.md` and `docs/agents/triage-labels.md`: GitHub issues (`sushantpadha/mitsein`) via `gh`.
