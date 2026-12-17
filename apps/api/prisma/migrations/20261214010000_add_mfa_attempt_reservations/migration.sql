BEGIN;

CREATE TYPE "MfaVerificationAttemptStatus" AS ENUM (
    'PENDING',
    'FAILED',
    'SUCCEEDED'
);

ALTER TABLE "MfaVerificationAttempt"
    ADD COLUMN "status" "MfaVerificationAttemptStatus" NOT NULL DEFAULT 'FAILED',
    ADD COLUMN "completedAt" TIMESTAMP(3),
    ADD COLUMN "reservationExpiresAt" TIMESTAMP(3);

UPDATE "MfaVerificationAttempt"
SET "completedAt" = "createdAt"
WHERE "status" = 'FAILED' AND "completedAt" IS NULL;

ALTER TABLE "MfaVerificationAttempt"
    ALTER COLUMN "status" SET DEFAULT 'PENDING';

ALTER TABLE "VerificationRateLimit"
    ADD COLUMN "lastSuccessAt" TIMESTAMP(3);

CREATE INDEX "MfaVerificationAttempt_scope_status_completed_idx"
    ON "MfaVerificationAttempt"(
        "operation",
        "keyHash",
        "status",
        "completedAt"
    );
CREATE INDEX "MfaVerificationAttempt_scope_status_reservation_idx"
    ON "MfaVerificationAttempt"(
        "operation",
        "keyHash",
        "status",
        "reservationExpiresAt"
    );

COMMIT;
