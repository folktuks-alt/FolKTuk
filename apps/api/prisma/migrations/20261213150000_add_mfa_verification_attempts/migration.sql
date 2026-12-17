BEGIN;

CREATE TABLE "MfaVerificationAttempt" (
    "id" TEXT NOT NULL,
    "operation" VARCHAR(32) NOT NULL,
    "keyHash" VARCHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MfaVerificationAttempt_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MfaVerificationAttempt_operation_keyHash_createdAt_idx"
    ON "MfaVerificationAttempt"("operation", "keyHash", "createdAt");
CREATE INDEX "MfaVerificationAttempt_createdAt_idx"
    ON "MfaVerificationAttempt"("createdAt");

COMMIT;
