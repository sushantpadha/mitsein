#!/usr/bin/env bash
# The playtest server, detached so it outlives the session that started it. Room data lasts until it stops. No --export-on-exit:
# with a dev:emu of the same project running, the export reads that one's data instead.
# demo.sh [--phone] | demo.sh stop     (--phone also serves the local Wi-Fi: anyone on it can reach the emulators)
cd "$(dirname "$0")/.." || exit 1
dir=.factory/demo
port=${DEMO_PORT:-5173}
mkdir -p "$dir"
stop() {
  [ -f "$dir/pid" ] || return 0
  pid=$(cat "$dir/pid")
  # Its own session, so the negative id reaches the emulators and Vite. INT shuts the emulators down cleanly.
  if kill -0 "$pid" 2>/dev/null && grep -qa firebase "/proc/$pid/cmdline"; then
    kill -INT -- "-$pid"
    for _ in $(seq 60); do kill -0 "$pid" 2>/dev/null || break; sleep 0.5; done
  fi
  rm -f "$dir/pid"
}
stop
[ "$1" = stop ] && exit 0
for p in "$port" 9299 9200; do
  (exec 3<>"/dev/tcp/127.0.0.1/$p") 2>/dev/null && { echo "FAIL  port $p is taken by another server"; exit 1; }
done
config=firebase.play.json vite="vite --port $port --strictPort"
if [ "$1" = --phone ]; then
  config=.demo.firebase.json
  node -e 'const c=require("./firebase.play.json");c.database.rules="database.rules.json";for(const k of ["auth","database"])c.emulators[k].host="0.0.0.0";console.log(JSON.stringify(c))' >"$config"
  vite="$vite --host"
fi
VITE_AUTH_PORT=9299 VITE_DB_PORT=9200 PATH="$PWD/node_modules/.bin:$PATH" setsid firebase --config "$config" emulators:exec \
  --project demo-mitsein --only auth,database "$vite" >"$dir/log" 2>&1 </dev/null &
echo $! >"$dir/pid"
for _ in $(seq 90); do curl -s -o /dev/null http://127.0.0.1:$port && break; sleep 1; done
curl -s -o /dev/null http://127.0.0.1:$port || { echo "FAIL  did not start, see $dir/log"; exit 1; }
hosts=(localhost)
[ "$1" = --phone ] && hosts+=("$(hostname -I | cut -d' ' -f1)")
for h in "${hosts[@]}"; do
  echo "http://$h:$port/?as=alice   http://$h:$port/?as=bob   http://$h:$port/?sandbox"
done
