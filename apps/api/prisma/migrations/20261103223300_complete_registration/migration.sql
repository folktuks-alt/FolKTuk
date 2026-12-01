CREATE TYPE "AccountStatus_new" AS ENUM ('ACTIVE', 'PENDING_VERIFICATION', 'DEACTIVATED', 'PENDING_DELETION', 'DELETED');
ALTER TABLE "User" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "User" ALTER COLUMN "status" TYPE "AccountStatus_new" USING ("status"::text::"AccountStatus_new");
DROP TYPE "AccountStatus";
ALTER TYPE "AccountStatus_new" RENAME TO "AccountStatus";
ALTER TABLE "User" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';

CREATE TABLE "PolicyAcceptance" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "policyId" TEXT NOT NULL,
  "version" TEXT NOT NULL,
  "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PolicyAcceptance_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "MarketingConsentRecord" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "granted" BOOLEAN NOT NULL,
  "version" TEXT,
  "grantedAt" TIMESTAMP(3),
  "withdrawnAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MarketingConsentRecord_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "EmailVerificationToken" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmailVerificationToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "EmailVerificationToken_tokenHash_key" ON "EmailVerificationToken"("tokenHash");
CREATE INDEX "PolicyAcceptance_userId_policyId_version_idx" ON "PolicyAcceptance"("userId", "policyId", "version");
CREATE INDEX "MarketingConsentRecord_userId_createdAt_idx" ON "MarketingConsentRecord"("userId", "createdAt");
CREATE INDEX "EmailVerificationToken_userId_expiresAt_idx" ON "EmailVerificationToken"("userId", "expiresAt");
ALTER TABLE "PolicyAcceptance" ADD CONSTRAINT "PolicyAcceptance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MarketingConsentRecord" ADD CONSTRAINT "MarketingConsentRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmailVerificationToken" ADD CONSTRAINT "EmailVerificationToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "VerificationRateLimit" (
  "id" TEXT NOT NULL,
  "operation" TEXT NOT NULL,
  "keyHash" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "windowStartedAt" TIMESTAMP(3) NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VerificationRateLimit_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "VerificationRateLimit_operation_keyHash_key" ON "VerificationRateLimit"("operation", "keyHash");
CREATE INDEX "VerificationRateLimit_operation_windowStartedAt_idx" ON "VerificationRateLimit"("operation", "windowStartedAt");
