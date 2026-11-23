ALTER TYPE "RecoveryReviewerRole" ADD VALUE 'REVIEWER_ADMINISTRATOR';

CREATE TYPE "ReviewerAdministratorChangeAction" AS ENUM ('GRANT', 'REVOKE');
CREATE TYPE "ReviewerAdministratorChangeStatus" AS ENUM ('PENDING', 'APPROVED', 'EXPIRED', 'CANCELLED');

ALTER TABLE "RecoveryReviewerGrant"
    ADD COLUMN "revokedById" TEXT,
    ADD COLUMN "revokedReason" VARCHAR(96);

ALTER TABLE "RecoveryReviewerGrant"
    ADD CONSTRAINT "RecoveryReviewerGrant_revokedById_fkey"
        FOREIGN KEY ("revokedById") REFERENCES "User"("id")
        ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "RecoveryAuditEvent"
    ADD COLUMN "recipientUserId" TEXT,
    ADD COLUMN "role" VARCHAR(48),
    ADD COLUMN "action" VARCHAR(24);

ALTER TABLE "RecoveryAuditEvent"
    ADD CONSTRAINT "RecoveryAuditEvent_recipientUserId_fkey"
        FOREIGN KEY ("recipientUserId") REFERENCES "User"("id")
        ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "ReviewerAdministratorChangeRequest" (
    "id" TEXT NOT NULL,
    "recipientUserId" TEXT NOT NULL,
    "requesterUserId" TEXT NOT NULL,
    "approverUserId" TEXT,
    "action" "ReviewerAdministratorChangeAction" NOT NULL,
    "reason" VARCHAR(96) NOT NULL,
    "status" "ReviewerAdministratorChangeStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),
    CONSTRAINT "ReviewerAdministratorChangeRequest_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ReviewerAdministratorChangeRequest_recipientUserId_fkey"
        FOREIGN KEY ("recipientUserId") REFERENCES "User"("id")
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReviewerAdministratorChangeRequest_requesterUserId_fkey"
        FOREIGN KEY ("requesterUserId") REFERENCES "User"("id")
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReviewerAdministratorChangeRequest_approverUserId_fkey"
        FOREIGN KEY ("approverUserId") REFERENCES "User"("id")
        ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "ReviewerAdministratorChangeRequest_status_expiresAt_idx"
    ON "ReviewerAdministratorChangeRequest"("status", "expiresAt");
CREATE INDEX "ReviewerAdministratorChangeRequest_recipientUserId_status_idx"
    ON "ReviewerAdministratorChangeRequest"("recipientUserId", "status");
CREATE INDEX "ReviewerAdministratorChangeRequest_requesterUserId_status_idx"
    ON "ReviewerAdministratorChangeRequest"("requesterUserId", "status");
CREATE UNIQUE INDEX "ReviewerAdminChange_one_pending_recipient_action_key"
    ON "ReviewerAdministratorChangeRequest"("recipientUserId", "action")
    WHERE "status" = 'PENDING';
CREATE INDEX "RecoveryAuditEvent_recipientUserId_createdAt_idx"
    ON "RecoveryAuditEvent"("recipientUserId", "createdAt");
