ALTER TABLE "VerificationRateLimit"
    ADD COLUMN "blockedUntil" TIMESTAMP(3),
    ADD COLUMN "failureStreak" INTEGER NOT NULL DEFAULT 0;
