ALTER TYPE "RecoveryReviewerRole" ADD VALUE 'LEGAL_PRIVACY_OFFICER';

CREATE TYPE "AccountLegalHoldReason" AS ENUM (
    'LEGAL_PROCESS',
    'REGULATORY_REQUIREMENT',
    'SAFETY_INVESTIGATION',
    'PRIVACY_OBLIGATION'
);

ALTER TABLE "User"
    ADD COLUMN "deactivatedAt" TIMESTAMP(3),
    ADD COLUMN "deletionRequestedAt" TIMESTAMP(3),
    ADD COLUMN "deletionScheduledAt" TIMESTAMP(3),
    ADD COLUMN "deletionCancelledAt" TIMESTAMP(3);

ALTER TABLE "Community" ALTER COLUMN "creatorId" DROP NOT NULL;
ALTER TABLE "Community" DROP CONSTRAINT "Community_creatorId_fkey";
ALTER TABLE "Community"
    ADD CONSTRAINT "Community_creatorId_fkey"
    FOREIGN KEY ("creatorId") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "AccountLegalHold" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reason" "AccountLegalHoldReason" NOT NULL,
    "appliedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "releasedAt" TIMESTAMP(3),
    "releasedByUserId" TEXT,
    CONSTRAINT "AccountLegalHold_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AccountLegalHold_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AccountLegalHold_appliedByUserId_fkey"
        FOREIGN KEY ("appliedByUserId") REFERENCES "User"("id")
        ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AccountLegalHold_releasedByUserId_fkey"
        FOREIGN KEY ("releasedByUserId") REFERENCES "User"("id")
        ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "AccountLifecycleAuditEvent" (
    "id" TEXT NOT NULL,
    "subjectUserId" TEXT,
    "actorUserId" TEXT,
    "eventType" VARCHAR(48) NOT NULL,
    "outcome" VARCHAR(24) NOT NULL,
    "reason" VARCHAR(64),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccountLifecycleAuditEvent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AccountLifecycleAuditEvent_subjectUserId_fkey"
        FOREIGN KEY ("subjectUserId") REFERENCES "User"("id")
        ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AccountLifecycleAuditEvent_actorUserId_fkey"
        FOREIGN KEY ("actorUserId") REFERENCES "User"("id")
        ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "AccountLegalHold_one_active_per_user_idx"
    ON "AccountLegalHold"("userId") WHERE "releasedAt" IS NULL;
CREATE INDEX "AccountLegalHold_userId_releasedAt_idx"
    ON "AccountLegalHold"("userId", "releasedAt");
CREATE INDEX "AccountLifecycleAuditEvent_createdAt_idx"
    ON "AccountLifecycleAuditEvent"("createdAt");
CREATE INDEX "AccountLifecycleAuditEvent_subjectUserId_createdAt_idx"
    ON "AccountLifecycleAuditEvent"("subjectUserId", "createdAt");
CREATE INDEX "AccountLifecycleAuditEvent_actorUserId_createdAt_idx"
    ON "AccountLifecycleAuditEvent"("actorUserId", "createdAt");
CREATE INDEX "User_status_deletionScheduledAt_idx"
    ON "User"("status", "deletionScheduledAt");
