#!/usr/bin/env bash
# Checks the things that have bitten us. Prints OK/WARN/FAIL; exits 1 on FAIL.
cd "$(dirname "$0")/.."
bad=0
ok()   { echo "OK    $*"; }
warn() { echo "WARN  $*"; }
fail() { echo "FAIL  $*"; bad=1; }

[ -x node_modules/.bin/firebase ] && ok "deps installed" || fail "run npm ci"
gh auth status >/dev/null 2>&1 && ok "gh logged in" || warn "gh not logged in (deploy needs it)"

# Dev servers
if curl -s -o /dev/null http://127.0.0.1:5173; then ok "vite on 5173"; else warn "dev:emu not running"; fi

# The emulator keeps old rules until pushed; that once failed 63 tests.
if live=$(curl -sf -H "Authorization: Bearer owner" "http://127.0.0.1:9000/.settings/rules.json?ns=demo-mitsein-default-rtdb"); then
  want=$(node -e 'console.log(JSON.stringify(require("./database.rules.json")))')
  have=$(printf '%s' "$live" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.stringify(JSON.parse(s)))}catch{console.log(JSON.stringify(eval("("+s+")")))}})' 2>/dev/null)
  [ "$want" = "$have" ] && ok "emulator rules match database.rules.json" \
    || fail "emulator rules are stale: curl -X PUT -H 'Authorization: Bearer owner' 'http://127.0.0.1:9000/.settings/rules.json?ns=demo-mitsein-default-rtdb' --data-binary @database.rules.json"
else
  warn "emulator database not reachable on 9000"
fi

# Dev sign-in and dev tools must not reach production builds.
if ls dist/assets/*.js >/dev/null 2>&1; then
  n=$(cat dist/assets/*.js | grep -c "example.com\|9099")
  [ "$n" = 0 ] && ok "dist has no dev sign-in" || fail "dist leaks dev sign-in ($n lines): rebuild"
  # Nor the sandbox, the in-memory store or the Layout Editor.
  n=$(cat dist/assets/*.js | grep -c "mitsein-sandbox\|in-memory store does not evaluate\|mitsein.layoutEditor")
  [ "$n" = 0 ] && ok "dist has no sandbox code" || fail "dist leaks sandbox or editor code ($n lines): rebuild"
fi

# Git
[ "$(git branch --show-current)" = main ] && ok "on main" || warn "on $(git branch --show-current)"
git fetch -q origin 2>/dev/null
ahead=$(git rev-list --count origin/main..HEAD 2>/dev/null)
[ "${ahead:-0}" = 0 ] && ok "main pushed" || warn "$ahead commit(s) not pushed"

# Android phone (optional)
if command -v adb >/dev/null; then
  st=$(adb devices | awk 'NR>1 && $1{print $2; exit}')
  [ -z "$st" ] && echo "--    no phone attached" || { [ "$st" = device ] && ok "phone attached" || warn "phone is $st: accept the USB debugging prompt"; }
fi

exit $bad
