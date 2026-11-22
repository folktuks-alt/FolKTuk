CREATE TYPE "VerificationPurpose" AS ENUM ('ACTIVATION', 'EMAIL_CHANGE');
CREATE TYPE "EmailChangeSide" AS ENUM ('CURRENT', 'PROPOSED');
CREATE TYPE "EmailChangeStatus" AS ENUM (
    'PENDING',
    'COMPLETED',
    'CANCELLED',
    'EXPIRED',
    'REPLACED',
    'REJECTED'
);

ALTER TABLE "EmailVerificationToken"
    ADD COLUMN "purpose" "VerificationPurpose" NOT NULL DEFAULT 'ACTIVATION',
    ADD COLUMN "emailChangeRequestId" TEXT,
    ADD COLUMN "emailChangeSide" "EmailChangeSide";

CREATE TABLE "EmailChangeRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "proposedEmail" TEXT,
    "status" "EmailChangeStatus" NOT NULL DEFAULT 'PENDING',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "currentConfirmedAt" TIMESTAMP(3),
    "proposedConfirmedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "EmailChangeRequest_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "EmailChangeRequest_expiry_check"
        CHECK ("expiresAt" > "requestedAt"),
    CONSTRAINT "EmailChangeRequest_pending_email_check"
        CHECK (
            ("status" = 'PENDING' AND "proposedEmail" IS NOT NULL)
            OR ("status" <> 'PENDING' AND "proposedEmail" IS NULL)
        ),
    CONSTRAINT "EmailChangeRequest_completion_check"
        CHECK (
            ("status" = 'COMPLETED' AND "completedAt" IS NOT NULL)
            OR ("status" <> 'COMPLETED' AND "completedAt" IS NULL)
        ),
    CONSTRAINT "EmailChangeRequest_cancellation_check"
        CHECK (
            ("status" = 'CANCELLED' AND "cancelledAt" IS NOT NULL)
            OR ("status" <> 'CANCELLED' AND "cancelledAt" IS NULL)
        )
);

CREATE TABLE "VerificationAuditEvent" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT,
    "requestId" TEXT,
    "eventType" VARCHAR(48) NOT NULL,
    "outcome" VARCHAR(24) NOT NULL,
    "reason" VARCHAR(64),
    "sourceHash" VARCHAR(64),

    CONSTRAINT "VerificationAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "User_email_lower_key" ON "User"(lower("email"));
CREATE UNIQUE INDEX "EmailChangeRequest_one_pending_per_user_key"
    ON "EmailChangeRequest"("userId")
    WHERE "status" = 'PENDING';
CREATE INDEX "EmailVerificationToken_purpose_expiresAt_idx"
    ON "EmailVerificationToken"("purpose", "expiresAt");
CREATE INDEX "EmailVerificationToken_emailChangeRequestId_emailChangeSide_idx"
    ON "EmailVerificationToken"("emailChangeRequestId", "emailChangeSide");
CREATE INDEX "EmailChangeRequest_userId_status_idx"
    ON "EmailChangeRequest"("userId", "status");
CREATE INDEX "EmailChangeRequest_expiresAt_status_idx"
    ON "EmailChangeRequest"("expiresAt", "status");
CREATE INDEX "VerificationAuditEvent_createdAt_idx"
    ON "VerificationAuditEvent"("createdAt");
CREATE INDEX "VerificationAuditEvent_userId_createdAt_idx"
    ON "VerificationAuditEvent"("userId", "createdAt");
CREATE INDEX "VerificationAuditEvent_requestId_createdAt_idx"
    ON "VerificationAuditEvent"("requestId", "createdAt");
CREATE INDEX "VerificationAuditEvent_eventType_createdAt_idx"
    ON "VerificationAuditEvent"("eventType", "createdAt");

ALTER TABLE "EmailChangeRequest"
    ADD CONSTRAINT "EmailChangeRequest_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmailVerificationToken"
    ADD CONSTRAINT "EmailVerificationToken_emailChangeRequestId_fkey"
    FOREIGN KEY ("emailChangeRequestId") REFERENCES "EmailChangeRequest"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VerificationAuditEvent"
    ADD CONSTRAINT "VerificationAuditEvent_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "VerificationAuditEvent"
    ADD CONSTRAINT "VerificationAuditEvent_requestId_fkey"
    FOREIGN KEY ("requestId") REFERENCES "EmailChangeRequest"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "EmailVerificationToken"
    ADD CONSTRAINT "EmailVerificationToken_purpose_fields_check"
    CHECK (
        ("purpose" = 'ACTIVATION'
            AND "emailChangeRequestId" IS NULL
            AND "emailChangeSide" IS NULL)
        OR
        ("purpose" = 'EMAIL_CHANGE'
            AND "emailChangeRequestId" IS NOT NULL
            AND "emailChangeSide" IS NOT NULL)
    );
