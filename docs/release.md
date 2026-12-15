# Releasing

Every production deploy ships under a new release tag. Tags are `vMAJOR.MINOR.PATCH`. There are no tags yet; the next one is **`v0.1.0`**.

## Before you deploy

Remind the human to do this first. Do not deploy without a tag.

1. Move the `[Unreleased]` entries in `CHANGELOG.md` under a new `## [vX.Y.Z] - YYYY-MM-DD` heading. Leave an empty `[Unreleased]` section above it. Keep entries short and in plain, professional language, grouped as Added, Changed, Fixed or Removed.
2. Pick the version. Bump the minor for new features or visible UI changes, the patch for fixes only. Stay on `0.x` until the human calls the app stable.
3. Run `npx tsc --noEmit`, `npx vitest run` and `npm run build`. The dev sign-in check in `CLAUDE.md` must print 0.
4. Commit the changelog: `Release vX.Y.Z`.
5. Tag it: `git tag -a vX.Y.Z -m "vX.Y.Z"`.
6. Push when the human says so: `git push origin main --follow-tags`.
7. Deploy: `scripts/deploy.sh`. It deploys the database rules, then the Pages site.
8. Optionally publish the release notes: `gh release create vX.Y.Z --notes-file <the changelog section>`.

## For agents

When the human asks to deploy, or an end-of-work summary mentions deploying, check `git describe --tags --abbrev=0` first. If `HEAD` has no tag newer than the last deployed one, say so and offer to run the steps above.
