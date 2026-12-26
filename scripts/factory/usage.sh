#!/usr/bin/env bash
# Claude plan usage, so a batch leaves the human enough of the week. Prints one line.
# OK: carry on. WAIT: 5-hour window nearly spent. STOP: start no new ticket.
# DEMO: wrap up now. UNKNOWN: couldn't read it.
out=$(timeout 60 claude -p /usage 2>/dev/null)
session=$(grep -m1 '^Current session' <<<"$out")
five=$(grep -oP '\d+(?=% used)' <<<"$session")
week=$(grep '^Current week' <<<"$out" | grep -oP '\d+(?=% used)' | sort -n | tail -1)
[ -n "$five" ] && [ -n "$week" ] || { echo "UNKNOWN: check with 'claude -p /usage'"; exit 1; }
if ((week >= 85)); then word=DEMO
elif ((week >= 80)); then word=STOP
elif ((five >= 85)); then word=WAIT
else word=OK; fi
echo "$word 5-hour $five%, week $week% (5-hour ${session##*· })"
