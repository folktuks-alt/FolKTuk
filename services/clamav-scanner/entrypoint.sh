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
probe_log=/tmp/folktuk-clamd-ping.log
: > "$probe_log"
clamd --config-file=/etc/clamav/clamd.conf --foreground >"$clamd_log" 2>&1 &
clamd_pid=$!

ready=false
last_ping_status=1
last_ping_stderr=
for _ in $(seq 1 30); do
  if ! kill -0 "$clamd_pid" 2>/dev/null; then
    break
  fi
  set +e
  clamdscan --config-file=/etc/clamav/clamd.conf --ping=1 >/dev/null 2>"$probe_log"
  last_ping_status=$?
  set -e
  last_ping_stderr="$(sed 's/[[:cntrl:]]//g' "$probe_log")"
  if [ "$last_ping_status" -eq 0 ]; then
    ready=true
    break
  fi
  sleep 1
done

if [ "$ready" != true ]; then
  echo "ClamAV daemon did not become ready" >&2
  echo "daemon_pid=$clamd_pid" >&2
  if kill -0 "$clamd_pid" 2>/dev/null; then
    echo "daemon_process_state=running" >&2
  else
    echo "daemon_process_state=exited" >&2
  fi
  echo "probe_exit_status=$last_ping_status" >&2
  if [ -n "$last_ping_stderr" ]; then
    echo "probe_stderr=$last_ping_stderr" >&2
  fi
  if [ -S /run/clamav/clamd.ctl ]; then
    echo "socket_state=socket" >&2
    stat -c 'socket_owner=%U socket_group=%G socket_mode=%a' /run/clamav/clamd.ctl >&2 || true
  else
    echo "socket_state=missing-or-not-a-socket" >&2
  fi
  if [ -d /run/clamav ]; then
    stat -c 'run_dir_owner=%U run_dir_group=%G run_dir_mode=%a' /run/clamav >&2 || true
  fi
  getent passwd clamav >&2 || echo "runtime_user=missing" >&2
  getent group clamav >&2 || echo "runtime_group=missing" >&2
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
