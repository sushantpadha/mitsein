# Releasing

Every production deploy ships under a new release tag, `vMAJOR.MINOR.PATCH`. There are no tags yet. The first is **`v0.1.0`**, and its changelog section is already written.

## Run a release

1. Start `npm run dev:emu` (the tests need it).
2. Make sure `CHANGELOG.md` has a `## [vX.Y.Z] - TBD` section. For a later release, move the `[Unreleased]` entries into it and leave `[Unreleased]` empty. Keep entries short, in plain language, under Added, Changed, Fixed or Removed.
3. Push your commits: `git push origin main`.
4. Tag and publish:

   ```sh
   scripts/release.sh v0.1.0
   ```

   It checks that you are on a clean, pushed `main`, runs `tsc`, the tests and the build, and fails if the dev sign-in is in `dist`. After you confirm, it dates the changelog, commits `Release vX.Y.Z`, tags, pushes the tag and creates the GitHub release from the changelog section.
5. Deploy: `scripts/deploy.sh`. It deploys the database rules, then the Pages site.

Pick the version: bump the minor for new features or visible UI changes, the patch for fixes only. Stay on `0.x` until the human calls the app stable.

## For agents

When the human asks to deploy, or work wraps up and a deploy is next, run `git describe --tags --abbrev=0`. If `HEAD` has no tag newer than the last deploy, say so and offer `scripts/release.sh`. Never run `release.sh` or `deploy.sh` unasked.
