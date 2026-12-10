# Handoff: finish the Mitsein MVP

Written 2026-12-11 at the end of the session that built tickets #2–#7. You are picking up from there. Read `CLAUDE.md`, `GLOSSARY.md` and the spec (`gh issue view 1`) first.

## Where things stand

- All of #2–#7 are implemented, each in its own commit on `main`, plus `d26bd7e` (fixes from a two-axis code review). 52 emulator tests pass.
- **Nothing is pushed.** `main` has no upstream and `origin` has no branches yet.
- The human finished the production setup (#8): Firebase project `mitsein-71d62` (Realtime Database in `asia-southeast1`), a registered Web app, the five `VITE_FIREBASE_*` repository **variables** on GitHub, and Pages set to build from GitHub Actions. Whether the database rules were deployed and `sushantpadha.github.io` added to the authorized domains has not been verified.
- The Playwright MCP servers `pw-desktop` and `pw-mobile` are configured in `.mcp.json`. In the last session `pw-mobile` failed to connect. If it still does, tell the human instead of silently skipping mobile checks.

## Tasks, in order

### 0. Boot a local version for the human, before anything else

The human wants to test locally straight away, so do this first. Don't wait on any other task.

1. Free port 5173 if a stale Vite holds it: `ss -ltnp | grep 5173`, then kill that pid.
2. In the background, run the emulators and Vite with the demo project id given explicitly. Task 1 explains why it must be explicit.

   ```
   npx firebase emulators:exec --project demo-mitsein --only auth,database "vite --port 5173 --strictPort"
   ```

3. Wait for the `Local:` line.
4. Open `http://localhost:5173/?as=alice#/` once in `pw-desktop` to confirm the page loads with no console errors.
5. Tell the human:
   - It's running at `http://localhost:5173/`.
   - Add `?as=<any name>` to sign in as a fake person, with no Google popup.
   - To see two people at once, open the share link in a second browser or a private window with a different name, e.g. `?as=bob`.
   - Data lives only in the local emulators and is lost when they stop.
6. Leave it running while you work. Tests started with `npm test` launch their own emulators on the same ports (9000, 9099), so they will clash with this server. While it's up, run tests against it with `npx vitest run` instead.

### 1. Keep local runs off production

`npx firebase projects:list` reports `mitsein-71d62` as the **current** project, because the human ran `firebase use`. `.firebaserc` still says `demo-mitsein`, but the CLI's active project wins. Without a flag, `npm test` and `npm run dev:emu` start emulators under the real project id. The app and tests talk to the `demo-mitsein-default-rtdb` namespace, so the rules may not load for it.

- Add `--project demo-mitsein` to the `firebase emulators:exec` calls in the `test` and `dev:emu` scripts in `package.json`.
- Then run the tests. Expect 52 passing. While the task 0 server is up, use `npx vitest run`; `npm test` would clash on the emulator ports.
- Commit.
- Never point the app or tests at `mitsein-71d62`.

### 2. Check the local version by eye

Use the server from task 0. If you restart it after task 1, use `npm run dev:emu`.

1. Open the Room as two people, following CLAUDE.md:
   - `pw-desktop` at `http://localhost:5173/?as=alice#/`. Create a Room, copy the share link, enter the Room.
   - `pw-mobile` at `http://localhost:5173/?as=bob#/j/<joinKey>`.
   - Use names other than the human's, so you don't land in Rooms they are testing.
2. Exercise each ticket's acceptance criteria on both sides:
   - Presence chips; closing one side shows Offline on the other.
   - Mug Refill.
   - Send a hug, see it fly in, react from the bubble, see the Reaction come back.
   - Inbox card after being away.
   - Start a Break, join it from the other side, watch both Characters walk out and back.
   - Character editor, rename, reset link, leave.
   - Pop out (Chrome only).
3. Take a screenshot and read the console after each step.

Expected noise to ignore: when someone joins, Firebase logs `update at / failed: permission_denied` as a **warning**. A non-Member can't read which Desks are free, so `joinRoom` tries each Desk slot in turn (`src/room-client.ts`). Anything logged as an **error** is a failure.

Leave the dev server running for the human at the end.

### 3. Code review

Run the `code-review` skill against the empty tree:

```
git diff 4b825dc642cb6eb9a060e54bf8d69288fbee4904...HEAD -- . ':!package-lock.json'
```

The spec is issue #1, with tickets #2–#7. The previous review is already fixed in `d26bd7e`. These findings were left open on purpose. Raise them with the human; don't fix them unasked:

- **Focus into Break.** The Break is derived from the stored Focus end time (`src/timers.ts`) instead of being written by the owner's client. Every client agrees and nothing writes on a timer. The catch: an *Offline* Member's Focus still rolls into a Break and opens a joinable Break Invitation. The spec says "as seen by its owner's client". One option is to hide Invitations from Offline hosts.
- **ADR-0002 is out of date.** It says the Room is 192×108; the spec and code use 176×144 (11×9 tiles of 16px). The ADR needs updating, and the human decides.
- **Glossary collisions.** `seat` (`desk-layout.ts`), `Slot` (Accessory position, `assets.ts`) and the timer phase `"idle"` use words the glossary avoids. Renaming `"idle"` changes stored data and `database.rules.json`.
- **Standards smells, all judgement calls:**
  - `openRoom` in `src/room-screen.ts` is about 250 lines; Pop out and presence/activity could be pulled out.
  - `view.members.find((m) => m.isMe)` is repeated, and could be a helper on `RoomView`.
  - `startFocus` and `startBreak` in `room-client.ts` are near-duplicates.
  - `main.ts` uses `localStorage` without the try/catch that `room-screen.ts` has.

Fix anything new the review finds that is a correctness or security bug, and write a failing test at the seam below first.

### 4. Ship

Only once tasks 1–3 are green.

1. Make sure the deployed rules match `database.rules.json`: `npx firebase deploy --only database --project mitsein-71d62`. This publishes; confirm with the human unless they've already said to.
2. Push: `git push -u origin main`. Pushing is outward-facing, so confirm with the human first.
3. Watch the run: `gh run watch`. The workflow (`.github/workflows/deploy.yml`) runs `npm ci`, `npm test` (it needs Java, which the workflow sets up) and `npm run build`, then deploys to Pages.
4. Smoke-test `https://sushantpadha.github.io/mitsein/`: sign in with Google and create a Room. Google sign-in needs a real human, so ask them to do it.
   - If you get an `auth/unauthorized-domain` error, the authorized domain is missing.
   - If you get a "Can't determine Firebase Database URL" error, a variable is missing.
5. Close issues #2–#8 with a short comment each, only after the human confirms production works. `gh issue close <n> --comment "..."`.

## How the code is laid out

| File | Role |
|---|---|
| `src/room-client.ts` | The only module that talks to Firebase about Rooms. This is the main test seam. |
| `src/view-model.ts` | Pure: raw state + me + `now` gives what the UI shows: presence, Mug, timer, Inbox, Invitations, Desk spots. |
| `src/timers.ts` | Phase derivation. |
| `src/desk-layout.ts` | V, V plus a top bar, X; Break spots and walking routes. |
| `src/room-screen.ts` | Wires the shell: tabs, target selection, Inbox overlay, presence activity, Pop out. |
| `src/room-scene.ts`, `src/status-strip.ts` | Keyed DOM, updated in place every second. Don't rebuild them, or animations restart. |
| `src/panels.ts`, `src/inbox.ts`, `src/notifier.ts` | Tab panels, the Reaction popover and Inbox card, and unread cues. |
| `src/assets.ts` | The single asset manifest. Placeholder pixel art lives here. |
| `src/dev.ts` | Emulator config and the `?as=` sign-in. It is only reachable behind `import.meta.env.DEV`. |
| `database.rules.json` | All security. |
| `test/people.ts` | Signs fake people into the emulators. `person.see(roomId, pred, now?)` waits for a view of the Room that matches `pred`. |

### Testing conventions

- Test through the Room client and view model against the emulators only.
- Assert on what another Member observes. Pass `now` instead of using fake timers.
- Security tests write straight to the database as the attacker and expect `permission_denied`.
- The emulator database is never wiped, so assert on *this* Room, not on global lists.

## Traps the last session hit

- **Dev sign-in must stay out of production builds.** Use `import.meta.env.DEV` *literally*. Aliasing `import.meta.env` to a variable stops Vite from removing the dev sign-in path. Check with `grep -c "example.com\|9099" dist/assets/*.js`, which must print 0.
- **Realtime Database rules have no `numChildren()`.** The four-Member cap comes from the four fixed Desk slots.
- **Desk keys are numeric**, so a Room's `desks` can come back as an array. Treat it generically.
- **A CSS `transform` on `.character` breaks the idle animation.** The idle animation also animates `transform`, and interpolating the two collapsed the sprite to zero width. Mirroring is done on the inner `svg`s.
- **Match Playwright role names exactly.** `getByRole("tab", { name: "Me" })` also matches "Timer"; pass `exact: true`.
- **The service worker only serves offline from the second load.** It must control the page first, so reload once after it registers before testing offline.
- **Don't run `pkill` in a compound command.** It can kill the tool's own shell and silently skip whatever came next, including a commit. Run it on its own, then check.
