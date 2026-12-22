#!/bin/sh
set -eu

chown -R clamav:clamav /var/lib/clamav /run/clamav /tmp/folktuk-scanner
chmod 0750 /run/clamav /tmp/folktuk-scanner

if ! timeout 120s runuser -u clamav -- freshclam --stdout >/dev/null 2>&1; then
  echo "ClamAV signature update failed" >&2
  exit 1
fi

if ! node -e '
  const fs = require("node:fs");
  const mainFiles = ["/var/lib/clamav/main.cvd", "/var/lib/clamav/main.cld"];
  const dailyFiles = ["/var/lib/clamav/daily.cvd", "/var/lib/clamav/daily.cld"];
  const mainFresh = mainFiles.some((file) => {
    try {
      const age = Date.now() - fs.statSync(file).mtimeMs;
      return fs.statSync(file).size > 0 && age >= 0 && age <= 24 * 60 * 60 * 1000;
    } catch {
      return false;
    }
  });
  const dailyFresh = dailyFiles.some((file) => {
    try {
      const age = Date.now() - fs.statSync(file).mtimeMs;
      return age >= 0 && age <= 24 * 60 * 60 * 1000;
    } catch {
      return false;
    }
  });
  if (!mainFresh || !dailyFresh) process.exit(1);
'; then
  echo "ClamAV signatures are missing or stale" >&2
  exit 1
fi

clamd_log=/tmp/folktuk-clamd-start.log
: > "$clamd_log"
clamd --foreground >"$clamd_log" 2>&1 &
clamd_pid=$!

ready=false
for _ in $(seq 1 30); do
  if ! kill -0 "$clamd_pid" 2>/dev/null; then
    break
  fi
  if clamdscan --ping=1 >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 1
done

if [ "$ready" != true ]; then
  echo "ClamAV daemon did not become ready" >&2
  if [ -s "$clamd_log" ]; then
    sed 's/[[:cntrl:]]//g' "$clamd_log" >&2
  fi
  kill -TERM "$clamd_pid" 2>/dev/null || true
  wait "$clamd_pid" 2>/dev/null || true
  exit 1
fi

runuser -u clamav -- node /app/server.js &
node_pid=$!

shutdown() {
  trap - TERM INT
  kill -TERM "$node_pid" "$clamd_pid" 2>/dev/null || true
  wait "$node_pid" 2>/dev/null || true
  wait "$clamd_pid" 2>/dev/null || true
}
trap shutdown TERM INT

set +e
wait "$node_pid"
status=$?
set -e
shutdown
exit "$status"
