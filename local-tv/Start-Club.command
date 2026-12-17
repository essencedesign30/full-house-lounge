#!/bin/zsh
set -e
cd "${0:A:h}/.."
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! curl -fsS http://127.0.0.1:8789/state >/dev/null 2>&1; then
  node local-tv/server.cjs &
  tvpid=$!
  trap 'kill "$tvpid" 2>/dev/null || true' EXIT
fi
node local-tv/start.ts &
clubpid=$!
for i in {1..50}; do
  if curl -fsS http://127.0.0.1:8787/admin >/dev/null 2>&1; then
    open -a "Google Chrome" http://127.0.0.1:8787/ http://127.0.0.1:8787/admin
    break
  fi
  sleep .2
done
wait "$clubpid"
