const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function getMfaRateLimitEscalationPolicy(maxAttempts: number) {
  return [
    { failureThreshold: maxAttempts * 4, blockedForMs: ONE_DAY_MS },
    { failureThreshold: maxAttempts * 2, blockedForMs: ONE_HOUR_MS },
    { failureThreshold: maxAttempts, blockedForMs: FIFTEEN_MINUTES_MS },
  ] as const;
}

export function getMfaRateLimitBlockDuration(
  failureStreak: number,
  maxAttempts: number,
) {
  return getMfaRateLimitEscalationPolicy(maxAttempts)
    .find(({ failureThreshold }) => failureStreak >= failureThreshold)
    ?.blockedForMs ?? null;
}
