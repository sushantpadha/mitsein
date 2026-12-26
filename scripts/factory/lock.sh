#!/usr/bin/env bash
# One orchestrator at a time, across all worktrees. A lease, because a T3 thread has no process to hold a flock.
# Exit 0 and OK only when the lease was written or removed.
# lock.sh take|release <owner>   (take again to renew; a lease older than FACTORY_LEASE seconds is dead)
set -euo pipefail
[ $# = 2 ] && [[ "$2" =~ ^[^[:space:]]+$ ]] && { [ "$1" = take ] || [ "$1" = release ]; } || { echo "usage: lock.sh take|release <owner>" >&2; exit 2; }
f=$(git rev-parse --path-format=absolute --git-common-dir)/factory.lease
exec 9>"$f.guard"
flock 9
now=$(date +%s)
holder='' at=0
[ -f "$f" ] && read -r holder at <"$f"
if [ -n "$holder" ] && [ "$holder" != "$2" ] && ((now - at < ${FACTORY_LEASE:-7200})); then
  echo "HELD by $holder, renewed $(((now - at) / 60))m ago"; exit 1
fi
if [ "$1" = take ]; then
  echo "$2 $now" >"$f.tmp"
  mv "$f.tmp" "$f"
else
  rm -f "$f"
fi
echo OK
