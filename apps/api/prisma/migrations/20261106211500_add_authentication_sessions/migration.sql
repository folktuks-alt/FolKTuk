CREATE TABLE "AuthSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastRefreshedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "idleExpiresAt" TIMESTAMP(3) NOT NULL,
    "absoluteExpiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "revokedReason" VARCHAR(64),
    "deviceLabel" VARCHAR(80),

    CONSTRAINT "AuthSession_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AuthSession_expiry_ordering_check" CHECK (
        "absoluteExpiresAt" > "createdAt"
        AND "idleExpiresAt" > "createdAt"
        AND "idleExpiresAt" <= "absoluteExpiresAt"
    ),
    CONSTRAINT "AuthSession_revoked_reason_check" CHECK (
        "revokedReason" IS NULL OR "revokedAt" IS NOT NULL
    )
);

CREATE TABLE "AuthRefreshToken" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "consumedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "idempotencyKeyHash" VARCHAR(64),
    "retryUntil" TIMESTAMP(3),
    "successorCiphertext" VARCHAR(256),
    "successorNonce" VARCHAR(32),
    "successorAuthTag" VARCHAR(32),
    "successorKeyVersion" VARCHAR(32),

    CONSTRAINT "AuthRefreshToken_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AuthRefreshToken_expiry_check" CHECK ("expiresAt" > "createdAt"),
    CONSTRAINT "AuthRefreshToken_rotation_retry_state_check" CHECK (
        (
            "consumedAt" IS NULL
            AND "idempotencyKeyHash" IS NULL
            AND "retryUntil" IS NULL
            AND "successorCiphertext" IS NULL
            AND "successorNonce" IS NULL
            AND "successorAuthTag" IS NULL
            AND "successorKeyVersion" IS NULL
        )
        OR
        (
            "consumedAt" IS NOT NULL
            AND "idempotencyKeyHash" IS NOT NULL
            AND "retryUntil" IS NOT NULL
            AND "retryUntil" >= "consumedAt"
            AND "retryUntil" <= "consumedAt" + INTERVAL '60 seconds'
        )
    ),
    CONSTRAINT "AuthRefreshToken_successor_encryption_fields_check" CHECK (
        (
            "successorCiphertext" IS NULL
            AND "successorNonce" IS NULL
            AND "successorAuthTag" IS NULL
            AND "successorKeyVersion" IS NULL
        )
        OR
        (
            "successorCiphertext" IS NOT NULL
            AND "successorNonce" IS NOT NULL
            AND "successorAuthTag" IS NOT NULL
            AND "successorKeyVersion" IS NOT NULL
        )
    )
);

CREATE TABLE "AuthAuditEvent" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT,
    "sessionId" TEXT,
    "eventType" VARCHAR(48) NOT NULL,
    "outcome" VARCHAR(24) NOT NULL,
    "reason" VARCHAR(64),
    "ipHash" VARCHAR(64),
    "identifierHash" VARCHAR(64),

    CONSTRAINT "AuthAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AuthRefreshToken_tokenHash_key"
    ON "AuthRefreshToken"("tokenHash");
CREATE UNIQUE INDEX "AuthRefreshToken_sessionId_idempotencyKeyHash_key"
    ON "AuthRefreshToken"("sessionId", "idempotencyKeyHash");

CREATE INDEX "AuthSession_userId_revokedAt_lastRefreshedAt_idx"
    ON "AuthSession"("userId", "revokedAt", "lastRefreshedAt");
CREATE INDEX "AuthSession_idleExpiresAt_idx"
    ON "AuthSession"("idleExpiresAt");
CREATE INDEX "AuthSession_absoluteExpiresAt_idx"
    ON "AuthSession"("absoluteExpiresAt");

CREATE INDEX "AuthRefreshToken_sessionId_expiresAt_idx"
    ON "AuthRefreshToken"("sessionId", "expiresAt");
CREATE INDEX "AuthRefreshToken_sessionId_consumedAt_revokedAt_idx"
    ON "AuthRefreshToken"("sessionId", "consumedAt", "revokedAt");
CREATE INDEX "AuthRefreshToken_retryUntil_idx"
    ON "AuthRefreshToken"("retryUntil");

CREATE INDEX "AuthAuditEvent_createdAt_idx"
    ON "AuthAuditEvent"("createdAt");
CREATE INDEX "AuthAuditEvent_userId_createdAt_idx"
    ON "AuthAuditEvent"("userId", "createdAt");
CREATE INDEX "AuthAuditEvent_sessionId_createdAt_idx"
    ON "AuthAuditEvent"("sessionId", "createdAt");
CREATE INDEX "AuthAuditEvent_eventType_createdAt_idx"
    ON "AuthAuditEvent"("eventType", "createdAt");

ALTER TABLE "AuthSession"
    ADD CONSTRAINT "AuthSession_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AuthRefreshToken"
    ADD CONSTRAINT "AuthRefreshToken_sessionId_fkey"
    FOREIGN KEY ("sessionId") REFERENCES "AuthSession"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AuthAuditEvent"
    ADD CONSTRAINT "AuthAuditEvent_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AuthAuditEvent"
    ADD CONSTRAINT "AuthAuditEvent_sessionId_fkey"
    FOREIGN KEY ("sessionId") REFERENCES "AuthSession"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
