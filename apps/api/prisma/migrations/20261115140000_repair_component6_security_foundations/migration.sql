ALTER TABLE "AuthSession"
    ADD COLUMN IF NOT EXISTS "browserDescription" VARCHAR(96),
    ADD COLUMN IF NOT EXISTS "operatingSystemDescription" VARCHAR(96),
    ADD COLUMN IF NOT EXISTS "clientIpHash" VARCHAR(64);

CREATE TABLE IF NOT EXISTS "MfaFactor" (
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
    CONSTRAINT "MfaFactor_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "MfaBackupCode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" VARCHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "consumedAt" TIMESTAMP(3),
    "invalidatedAt" TIMESTAMP(3),
    CONSTRAINT "MfaBackupCode_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "MfaLoginChallenge" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "challengeHash" VARCHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    CONSTRAINT "MfaLoginChallenge_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "StepUpAssertionUse" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "tokenIdHash" VARCHAR(64) NOT NULL,
    "action" VARCHAR(64) NOT NULL,
    "resourceHash" VARCHAR(64),
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    CONSTRAINT "StepUpAssertionUse_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "MfaFactor_userId_key"
    ON "MfaFactor"("userId");
CREATE INDEX IF NOT EXISTS "MfaFactor_status_enrollmentExpiresAt_idx"
    ON "MfaFactor"("status", "enrollmentExpiresAt");
CREATE UNIQUE INDEX IF NOT EXISTS "MfaBackupCode_userId_codeHash_key"
    ON "MfaBackupCode"("userId", "codeHash");
CREATE INDEX IF NOT EXISTS "MfaBackupCode_userId_consumedAt_invalidatedAt_idx"
    ON "MfaBackupCode"("userId", "consumedAt", "invalidatedAt");
CREATE UNIQUE INDEX IF NOT EXISTS "MfaLoginChallenge_challengeHash_key"
    ON "MfaLoginChallenge"("challengeHash");
CREATE INDEX IF NOT EXISTS "MfaLoginChallenge_userId_expiresAt_idx"
    ON "MfaLoginChallenge"("userId", "expiresAt");
CREATE INDEX IF NOT EXISTS "MfaLoginChallenge_expiresAt_consumedAt_idx"
    ON "MfaLoginChallenge"("expiresAt", "consumedAt");
CREATE UNIQUE INDEX IF NOT EXISTS "StepUpAssertionUse_tokenIdHash_key"
    ON "StepUpAssertionUse"("tokenIdHash");
CREATE INDEX IF NOT EXISTS "StepUpAssertionUse_userId_expiresAt_idx"
    ON "StepUpAssertionUse"("userId", "expiresAt");
CREATE INDEX IF NOT EXISTS "StepUpAssertionUse_sessionId_expiresAt_idx"
    ON "StepUpAssertionUse"("sessionId", "expiresAt");
CREATE INDEX IF NOT EXISTS "StepUpAssertionUse_expiresAt_consumedAt_idx"
    ON "StepUpAssertionUse"("expiresAt", "consumedAt");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'MfaFactor_userId_fkey'
          AND conrelid = '"MfaFactor"'::regclass
    ) THEN
        ALTER TABLE "MfaFactor"
            ADD CONSTRAINT "MfaFactor_userId_fkey"
            FOREIGN KEY ("userId") REFERENCES "User"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'MfaBackupCode_userId_fkey'
          AND conrelid = '"MfaBackupCode"'::regclass
    ) THEN
        ALTER TABLE "MfaBackupCode"
            ADD CONSTRAINT "MfaBackupCode_userId_fkey"
            FOREIGN KEY ("userId") REFERENCES "User"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'MfaLoginChallenge_userId_fkey'
          AND conrelid = '"MfaLoginChallenge"'::regclass
    ) THEN
        ALTER TABLE "MfaLoginChallenge"
            ADD CONSTRAINT "MfaLoginChallenge_userId_fkey"
            FOREIGN KEY ("userId") REFERENCES "User"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'StepUpAssertionUse_userId_fkey'
          AND conrelid = '"StepUpAssertionUse"'::regclass
    ) THEN
        ALTER TABLE "StepUpAssertionUse"
            ADD CONSTRAINT "StepUpAssertionUse_userId_fkey"
            FOREIGN KEY ("userId") REFERENCES "User"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'StepUpAssertionUse_sessionId_fkey'
          AND conrelid = '"StepUpAssertionUse"'::regclass
    ) THEN
        ALTER TABLE "StepUpAssertionUse"
            ADD CONSTRAINT "StepUpAssertionUse_sessionId_fkey"
            FOREIGN KEY ("sessionId") REFERENCES "AuthSession"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END
$$;
