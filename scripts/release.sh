#!/usr/bin/env bash
# Cut a release: check, date the changelog, commit, tag and push the tag, then publish GitHub release notes.
# Does not deploy. Run scripts/deploy.sh afterwards.
# Usage: scripts/release.sh vX.Y.Z
set -euo pipefail
cd "$(dirname "$0")/.."

tag="${1:-}"
[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "usage: scripts/release.sh vX.Y.Z"; exit 1; }
git rev-parse -q --verify "refs/tags/$tag" >/dev/null && { echo "$tag already exists"; exit 1; }

[ "$(git branch --show-current)" = main ] || { echo "not on main"; exit 1; }
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "uncommitted changes"; exit 1; }
git fetch -q origin main
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || { echo "main differs from origin/main: push (or pull) first"; exit 1; }

grep -q "^## \[$tag\] - TBD$" CHANGELOG.md || { echo "CHANGELOG.md needs a '## [$tag] - TBD' section"; exit 1; }

npx tsc --noEmit
npx vitest run
npm run -s build
if grep -l "example.com\|9099" dist/assets/*.js; then echo "dev sign-in leaked into dist"; exit 1; fi

read -rp "Release $tag from $(git rev-parse --short HEAD)? [y/N] " ok
[ "$ok" = y ] || exit 1

sed -i "s/^## \[$tag\] - TBD$/## [$tag] - $(date +%F)/" CHANGELOG.md
git commit -qam "Release $tag"
git tag -a "$tag" -m "$tag"
git push origin main "$tag"

notes=$(mktemp)
awk -v t="## [$tag]" 'index($0, t) == 1 {on=1; next} /^## \[/ {on=0} on' CHANGELOG.md > "$notes"
gh release create "$tag" --title "$tag" --notes-file "$notes"
rm -f "$notes"

echo "Released $tag. Deploy with: scripts/deploy.sh"
