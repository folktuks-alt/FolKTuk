DO $$
BEGIN
    CREATE TYPE "MfaFactorStatus" AS ENUM ('PENDING', 'ACTIVE');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END
$$;

ALTER TABLE "AuthSession"
    ADD COLUMN IF NOT EXISTS "browserDescription" VARCHAR(96),
    ADD COLUMN IF NOT EXISTS "operatingSystemDescription" VARCHAR(96),
    ADD COLUMN IF NOT EXISTS "clientIpHash" VARCHAR(64);

CREATE TABLE "MfaFactor" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "MfaFactorStatus" NOT NULL DEFAULT 'PENDING',
    "secretCiphertext" TEXT NOT NULL,
    "secretNonce" VARCHAR(32) NOT NULL,
    "secretAuthTag" VARCHAR(32) NOT NULL,
    "secretKeyVersion" VARCHAR(32) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "enrollmentExpiresAt" TIMESTAMP(3),
    "activatedAt" TIMESTAMP(3),
    "lastAcceptedCounter" BIGINT,
    CONSTRAINT "MfaFactor_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MfaFactor_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "MfaBackupCode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" VARCHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "consumedAt" TIMESTAMP(3),
    "invalidatedAt" TIMESTAMP(3),
    CONSTRAINT "MfaBackupCode_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MfaBackupCode_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "MfaLoginChallenge" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "challengeHash" VARCHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    CONSTRAINT "MfaLoginChallenge_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MfaLoginChallenge_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "StepUpAssertionUse" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "tokenIdHash" VARCHAR(64) NOT NULL,
    "action" VARCHAR(64) NOT NULL,
    "resourceHash" VARCHAR(64),
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    CONSTRAINT "StepUpAssertionUse_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StepUpAssertionUse_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id")
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StepUpAssertionUse_sessionId_fkey"
        FOREIGN KEY ("sessionId") REFERENCES "AuthSession"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "MfaFactor_userId_key"
    ON "MfaFactor"("userId");
CREATE INDEX "MfaFactor_status_enrollmentExpiresAt_idx"
    ON "MfaFactor"("status", "enrollmentExpiresAt");
CREATE UNIQUE INDEX "MfaBackupCode_userId_codeHash_key"
    ON "MfaBackupCode"("userId", "codeHash");
CREATE INDEX "MfaBackupCode_userId_consumedAt_invalidatedAt_idx"
    ON "MfaBackupCode"("userId", "consumedAt", "invalidatedAt");
CREATE UNIQUE INDEX "MfaLoginChallenge_challengeHash_key"
    ON "MfaLoginChallenge"("challengeHash");
CREATE INDEX "MfaLoginChallenge_userId_expiresAt_idx"
    ON "MfaLoginChallenge"("userId", "expiresAt");
CREATE INDEX "MfaLoginChallenge_expiresAt_consumedAt_idx"
    ON "MfaLoginChallenge"("expiresAt", "consumedAt");
CREATE UNIQUE INDEX "StepUpAssertionUse_tokenIdHash_key"
    ON "StepUpAssertionUse"("tokenIdHash");
CREATE INDEX "StepUpAssertionUse_userId_expiresAt_idx"
    ON "StepUpAssertionUse"("userId", "expiresAt");
CREATE INDEX "StepUpAssertionUse_sessionId_expiresAt_idx"
    ON "StepUpAssertionUse"("sessionId", "expiresAt");
CREATE INDEX "StepUpAssertionUse_expiresAt_consumedAt_idx"
    ON "StepUpAssertionUse"("expiresAt", "consumedAt");
