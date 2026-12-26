#!/usr/bin/env bash
# Typecheck and fast tests. Prints one line: PASS, or FAIL with the first errors.
cd "$(dirname "$0")/../.." || exit 1
exec 9>/tmp/mitsein-heavy.lock || exit 1
flock 9 || exit 1
log=$(mktemp) || exit 1
if ! npx tsc --noEmit >"$log" 2>&1; then
  echo "FAIL tsc: $(grep -m3 error "$log" | tr '\n' ' ' | cut -c1-300) (log: $log)"; exit 1
fi
if ! npm run -s test:fast >"$log" 2>&1; then
  echo "FAIL tests: $(grep -m5 -E 'FAIL|✗|×|AssertionError' "$log" | tr '\n' ' ' | cut -c1-400) (log: $log)"; exit 1
fi
rm -f "$log"
echo PASS
