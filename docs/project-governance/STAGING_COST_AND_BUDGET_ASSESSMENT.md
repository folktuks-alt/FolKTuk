# FolkTuk Staging Cost and Budget Assessment

**Planning ceiling:** USD $20/month combined
**Region:** `europe-west2`
**Status:** LIVE ST-01 BILLING ASSOCIATION AND USD $20 BUDGET VERIFIED; USAGE AND NOTIFICATION DELIVERY NOT VERIFIED
**Pricing evidence date:** 2026-12-20

## Authoritative pricing references

- [Cloud Storage pricing](https://cloud.google.com/storage/pricing)
- [Cloud Run pricing](https://cloud.google.com/run/pricing)
- [Pub/Sub pricing](https://cloud.google.com/pubsub/pricing)
- [Google Cloud network pricing](https://cloud.google.com/vpc/network-pricing)

These are public official references. They do not replace a billing-account
and project-specific calculator export.

## Current evidence

The repository has authoritative official public pricing references:

- GCS Standard storage: approximately USD $0.020/GB-month in the London region.
- This is an official public reference estimate, not a project/billing-account
  calculator export.
- GCS Class A operations: approximately USD $0.005/1,000 for Standard storage.
- GCS Class B operations: approximately USD $0.0004/1,000.
- Pub/Sub: first 10 GiB throughput free, then approximately USD $40/TiB.
- Cloud Run request-based CPU/memory and request pricing includes regional
  free tier and Tier 2 London rates; exact billing-account SKU may differ.
- Pub/Sub storage, network transfer, scanner runtime and logging are uncertain
  or usage-dependent.

## Scenarios

| Scenario | Upload assumptions | Storage | Delivery | Scanner/runtime | Estimated media-only cost |
|---|---|---|---|---|---|
| Low | 100/month, 2 MiB | 0.2 GB | 1 GB/month | 100 seconds/month | Under USD $1 |
| Expected | 1,000/month, 2 MiB | 2 GB | 10 GB/month | 1,000 seconds/month | USD $1-3 |
| High | 10,000/month, 5 MiB | 50 GB | 100 GB/month | 10,000 seconds/month | USD $13-20 before London network/Tier 2/logging uncertainty |

## Cost risks

- Scanner minimum instances can dominate Cloud Run cost; scale-to-zero is
  preferred for Staging.
- The Scanner's owner-approved follow-up is 1 vCPU/2 GiB, max 2, concurrency 2
  and scale-to-zero. Cloud Run startup exceeded the prior 1 GiB limit at
  1,065 MiB used. The revised memory setting is pending PR review and live
  verification; its cost impact has not been recalculated from project SKU
  data. The USD $20/month ceiling remains unchanged and budget alerts are not
  a hard spending cap.
- Cold starts, signature downloads/egress, logs and update-frequency cost are
  unmeasured.
- The 30-second request timeout and 15-second API timeout are separate
  application boundaries; they can affect retries, billable duration and
  fail/retry volume and must be measured rather than inferred from planning
  upload counts.
- ST-06-F repository monitoring/cost/rollback proposals remain provisional.
  Live scanner CPU/memory duration, cold starts, signature/other network
  egress, logs, retries and London billing-account SKU evidence are required
  before claiming the approved $20 ceiling is achievable.
- 10 MiB uploads and retries can create storage/network amplification.
- Duplicate Pub/Sub deliveries or stuck records can increase throughput.
- Signed URL traffic can create repeated transfer and CDN-like costs.
- Cloud logging volume and retention may be hidden outside media SKU estimates.
- Artifact Registry image storage and operation costs are excluded from the
  $20 media estimate unless explicitly included.
- Development/Staging billing-account free-tier eligibility can change.
- Egress and cross-region transfer need exact network pricing verification.

## Cost-control requirements

- Scale-to-zero scanner and API instances where appropriate.
- No minimum instance until a reliability decision is separately approved.
- Keep quarantine lifecycle bounded to the approved grace period.
- Use 300-second signed URL expiry unless security requires less.
- Bound retry count and dead-letter retention.
- Use short-lived URLs and private cache headers.
- Do not store duplicate variants without measured delivery need.
- Quotas and upload limits must prevent oversized or automated bulk use.
- Alerts at 50%, 80% and 100% of USD $20 are notifications only.
- Do not treat alerts as a hard spending cap.

## Ceilings conclusion

The ceiling is credible for the low and expected scenarios. It is not
validated for high usage and may be exceeded by scanner uptime, network egress,
logging or duplicate/retry volume. Reliable approval requires an exact GCP
project/billing-account calculator export and approved usage assumptions.
