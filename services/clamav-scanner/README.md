# ClamAV scanner verification

This procedure is an evidence preparation for an authorized environment with
Docker or an equivalent container runtime. Docker availability is not inferred
from GitHub-hosted workflow execution.

## Build

From the repository root:

```sh
docker build -t folktuk-media-scanner-verification services/clamav-scanner
```

Record the Docker/Builder version, base-image digest, package versions,
Freshclam mirror/provenance observed, and the image digest.

## Run

```sh
docker run --rm -p 8080:8080 folktuk-media-scanner-verification
```

The container requires outbound access to `database.clamav.net`/the configured
Freshclam mirror for startup signature update. Do not claim an update succeeded
unless startup and `/health` evidence are captured.

## Minimum evidence

Run against `GET /health` and `POST /scan`:

1. Fresh-start readiness: daemon ready and signatures fresh.
2. Clean image content: fixed known-clean JPEG/PNG/WebP fixture; expected
   `APPROVED/CLAMAV_CLEAN` and `signatureFresh: true`.
3. EICAR: controlled standard harmless antivirus test pattern in a controlled
   test environment; expected `REJECTED/CLAMAV_INFECTED` and
   `signatureFresh: true`. Do not include the active test pattern in repository
   fixtures or logs.
4. Malformed request: expected no scan and fail-closed JSON/HTTP behavior.
5. Oversized and timeout/concurrency cases: expected bounded, fail-closed
   behavior.
6. Missing/stale signatures: make signature state unavailable only in an
   isolated test environment; startup must fail or `/health` must become
   unavailable and `/scan` must not approve.
7. Scanner/daemon unavailable: stop or isolate the daemon; no clean result may
   be accepted and media promotion must remain blocked.

The API promotion gate must be tested separately with the scanner unavailable,
timed out, stale or malformed; the API must not promote unapproved media.
The input limit is the approved 10 MiB decoded image; Base64 transport adds
encoding overhead. Do not substitute an arbitrary large payload.

## Live prerequisites

- Docker/container runtime in the authorized verification environment.
- Egress for Freshclam and controlled DNS/network policy.
- A signature source/provenance decision and package/base-image pinning decision.
- Runtime resource measurements.
- API-to-scanner OIDC/IAM and Cloud Run network/ingress verification.

Repository unit tests and GitHub workflow execution do not prove real ClamAV
detection or container runtime behavior.

## Repository verification harness

When Docker is available in an authorized environment, run:

```sh
bash scripts/verify-clamav-scanner.sh
```

The harness builds the scanner, waits for `/health`, submits a fixed clean PNG
fixture and the standard EICAR test pattern, and prints the image/health/scan
responses. It does not prove every required live condition.

The harness and manual procedure still require separate evidence for:

- Docker/builder/base/package/signature provenance and immutable image digest;
- malformed, oversized, timeout/interruption and unavailable daemon cases;
- stale/missing/corrupt signatures;
- API promotion gating under unavailable/timed-out/stale/malformed scanner
  responses;
- CPU/memory/concurrency/cold-start/overload measurements;
- live Cloud Run ingress/IAM/startup/readiness and cost.

## GitHub-hosted execution

The read-only
[ClamAV scanner container verification workflow](../../.github/workflows/scanner-container-verification.yml)
builds the actual repository Dockerfile on `ubuntu-latest`, runs the
repository harness, checks startup Freshclam failure fail-closed behavior and
preserves non-sensitive logs/results as an artifact.

Repository implementation and workflow syntax are not a real-container run.
After the workflow is present on the remote branch, dispatch it manually or
use the configured pull-request trigger. A run URL and artifact are required
before ST-06-D can be described as completed.
