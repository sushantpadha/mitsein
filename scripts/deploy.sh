#!/usr/bin/env bash
# Deploy to production: database rules first, then the Pages site.
# Rules go first because the new site writes data the old rules refuse.
# Usage: scripts/deploy.sh [--rules-only|--site-only]
set -euo pipefail
cd "$(dirname "$0")/.."

mode="${1:-all}"
project=$(gh variable get VITE_FIREBASE_PROJECT_ID)

[ "$(git branch --show-current)" = main ] || { echo "not on main"; exit 1; }
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "uncommitted changes"; exit 1; }
git fetch -q origin main
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || { echo "main differs from origin/main: push (or pull) first"; exit 1; }

npm run -s typecheck

read -rp "Deploy $(git rev-parse --short HEAD) to $project ($mode)? [y/N] " ok
[ "$ok" = y ] || exit 1

if [ "$mode" != --site-only ]; then
  npx firebase deploy --only database --project "$project"
fi
if [ "$mode" != --rules-only ]; then
  gh workflow run deploy.yml --ref main
  sleep 5
  gh run watch "$(gh run list --workflow deploy.yml --limit 1 --json databaseId -q '.[0].databaseId')" --exit-status
fi
