#!/usr/bin/env bash
set -euo pipefail

repository_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
image_name="${1:-folktuk-media-scanner-verification}"
container_name="${2:-folktuk-media-scanner-verification}"
artifact_dir="${ARTIFACT_DIR:-${repository_root}/scanner-verification-artifacts}"
mkdir -p "$artifact_dir"
verification_stage="initialization"

cleanup() {
  exit_status=$?
  set +e
  if [[ "$exit_status" -ne 0 ]]; then
    printf '{"stage":"%s","exitStatus":%d}\n' \
      "$verification_stage" "$exit_status" \
      >"$artifact_dir/verification-result.json"
  fi
  if docker inspect "$container_name" >/dev/null 2>&1; then
    docker inspect --format '{{json .State}}' "$container_name" >"$artifact_dir/container-state.json" 2>&1 || true
    docker logs "$container_name" >"$artifact_dir/container.log" 2>&1 || true
    health_code="$(curl --silent --output "$artifact_dir/health-on-failure.json" --write-out '%{http_code}' "http://127.0.0.1:8080/health" || true)"
    printf '%s\n' "$health_code" >"$artifact_dir/health-on-failure.status"
    if docker inspect -f '{{.State.Running}}' "$container_name" 2>/dev/null | grep -q '^true$'; then
      docker exec "$container_name" sh -c '
        {
          echo "processes:"
          ps -eo pid,user,group,stat,comm,args | grep -E "[c]lamd|[f]reshclam|[n]ode" || true
          echo "runtime_identity:"
          getent passwd clamav || true
          getent group clamav || true
          echo "run_dir:"
          ls -ldn /run/clamav 2>&1 || true
          echo "socket:"
          if [ -e /run/clamav/clamd.ctl ] || [ -S /run/clamav/clamd.ctl ]; then
            stat /run/clamav/clamd.ctl 2>&1 || true
          else
            echo "missing"
          fi
          echo "signature_files:"
          ls -l /var/lib/clamav/main.cvd /var/lib/clamav/main.cld /var/lib/clamav/daily.cvd /var/lib/clamav/daily.cld 2>&1 || true
          echo "ping:"
          clamdscan --config-file=/etc/clamav/clamd.conf --ping=1 2>&1
          echo "ping_status=$?"
        }' >"$artifact_dir/container-diagnostics.txt" 2>&1 || true
    fi
  else
    printf 'container_absent\n' >"$artifact_dir/container-state.txt"
  fi
  docker rm -f "$container_name" >/dev/null 2>&1 || true
  return 0
}
trap cleanup EXIT

if [[ "${SKIP_DOCKER_BUILD:-false}" != "true" ]]; then
  verification_stage="docker-build"
  docker build -t "$image_name" "$repository_root/services/clamav-scanner"
fi
verification_stage="container-start"
docker rm -f "$container_name" >/dev/null 2>&1 || true
docker run --detach --name "$container_name" -p 8080:8080 "$image_name" >/dev/null

verification_stage="readiness"
ready=false
for _ in $(seq 1 60); do
  health_code="$(curl --silent --output "$artifact_dir/health.json" --write-out '%{http_code}' "http://127.0.0.1:8080/health" || true)"
  if [[ "$health_code" == "200" ]]; then
    ready=true
    break
  fi
  sleep 2
done
if [[ "$ready" != "true" ]]; then
  echo "Scanner did not become ready" >&2
  exit 1
fi

verification_stage="health-validation"
health="$(cat "$artifact_dir/health.json")"
python3 - "$health" <<'PY'
import json, re, sys
body = json.loads(sys.argv[1])
assert body.get("status") == "APPROVED"
assert body.get("signatureFresh") is True
assert body.get("daemonReady") is True
digest = body.get("signatureDatabaseDigest")
assert isinstance(digest, str) and re.fullmatch(r"[0-9a-f]{64}", digest)
PY

verification_stage="clean-file"
clean_png_base64="$(printf 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=' | tr -d '\n')"
curl --fail --silent --show-error \
  -H 'Content-Type: application/json' \
  -d "{\"bytesBase64\":\"$clean_png_base64\"}" \
  "http://127.0.0.1:8080/scan" >"$artifact_dir/clean.json"

python3 - "$artifact_dir/clean.json" <<'PY'
import json, re, sys
body = json.load(open(sys.argv[1]))
assert body.get("status") == "APPROVED"
assert body.get("reference") == "CLAMAV_CLEAN"
assert body.get("signatureFresh") is True
assert isinstance(body.get("signatureDatabaseDigest"), str)
assert re.fullmatch(r"[0-9a-f]{64}", body["signatureDatabaseDigest"])
PY

verification_stage="eicar"
# Standard harmless EICAR antivirus test pattern.
eicar='X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'
eicar_base64="$(printf '%s' "$eicar" | base64 | tr -d '\n')"
curl --fail --silent --show-error \
  -H 'Content-Type: application/json' \
  -d "{\"bytesBase64\":\"$eicar_base64\"}" \
  "http://127.0.0.1:8080/scan" >"$artifact_dir/eicar.json"

python3 - "$artifact_dir/eicar.json" <<'PY'
import json, re, sys
body = json.load(open(sys.argv[1]))
assert body.get("status") == "REJECTED"
assert body.get("reference") == "CLAMAV_INFECTED"
assert body.get("signatureFresh") is True
assert isinstance(body.get("signatureDatabaseDigest"), str)
assert re.fullmatch(r"[0-9a-f]{64}", body["signatureDatabaseDigest"])
PY

verification_stage="malformed-input"
malformed_code="$(curl --silent --output "$artifact_dir/malformed.json" --write-out '%{http_code}' \
  -H 'Content-Type: application/json' \
  -d '{"bytesBase64":"%%%="}' \
  "http://127.0.0.1:8080/scan")"
[[ "$malformed_code" == "400" ]]

negative_checks_checked=false
if [[ "${RUN_NEGATIVE_CHECKS:-false}" == "true" ]]; then
  verification_stage="negative-stale-signature"
  docker exec "$container_name" sh -c 'find /var/lib/clamav -maxdepth 1 -type f \( -name "main.cvd" -o -name "main.cld" -o -name "daily.cvd" -o -name "daily.cld" \) -exec touch -d "3 days ago" {} +'
  stale_code="$(curl --silent --output "$artifact_dir/stale-signatures-health.json" --write-out '%{http_code}' "http://127.0.0.1:8080/health" || true)"
  [[ "$stale_code" == "503" ]]

  verification_stage="negative-daemon-unavailable"
  docker exec "$container_name" sh -c 'pkill -TERM clamd 2>/dev/null || true'
  sleep 2
  unavailable_code="$(curl --silent --output "$artifact_dir/unavailable-daemon-health.json" --write-out '%{http_code}' "http://127.0.0.1:8080/health" || true)"
  [[ "$unavailable_code" == "503" ]]

  verification_stage="negative-missing-signature"
  docker exec "$container_name" sh -c 'find /var/lib/clamav -maxdepth 1 -type f \( -name "main.cvd" -o -name "main.cld" -o -name "daily.cvd" -o -name "daily.cld" \) -delete'
  docker exec "$container_name" sh -c 'rm -f /var/lib/clamav/main.cvd /var/lib/clamav/main.cld /var/lib/clamav/daily.cvd /var/lib/clamav/daily.cld'
  missing_code="$(curl --silent --output "$artifact_dir/missing-signatures-health.json" --write-out '%{http_code}' "http://127.0.0.1:8080/health" || true)"
  [[ "$missing_code" == "503" ]]
  negative_checks_checked=true
fi

verification_stage="result-summary"
python3 - "$artifact_dir" "$negative_checks_checked" <<'PY'
import json, pathlib, sys
directory = pathlib.Path(sys.argv[1])
negative_checks_checked = sys.argv[2] == "true"
health = json.loads((directory/"health.json").read_text())
clean = json.loads((directory/"clean.json").read_text())
eicar = json.loads((directory/"eicar.json").read_text())
result = {
    "health": {"ready": True, "signatureDatabaseDigest": health["signatureDatabaseDigest"]},
    "clean": {"status": clean["status"], "reference": clean["reference"]},
    "eicar": {"status": eicar["status"], "reference": eicar["reference"]},
    "negativeChecksChecked": negative_checks_checked,
}
(directory/"verification-results.json").write_text(json.dumps(result, indent=2))
PY

docker inspect --format '{{.Image}}' "$container_name" >"$artifact_dir/image.txt"
printf 'health=%s\nclean=%s\neicar=%s\n' "$health" "$(cat "$artifact_dir/clean.json")" "$(cat "$artifact_dir/eicar.json")"
