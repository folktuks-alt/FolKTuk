CREATE TYPE "RecoveryTokenPurpose" AS ENUM (
    'PASSWORD_RESET',
    'LOST_EMAIL_CONFIRMATION',
    'CASE_ACCESS'
);
CREATE TYPE "AccountRecoveryCaseType" AS ENUM ('LOST_EMAIL', 'COMPROMISED_ACCOUNT');
CREATE TYPE "AccountRecoveryCaseStatus" AS ENUM (
    'SUBMITTED',
    'UNDER_REVIEW',
    'RESTRICTED',
    'APPROVED',
    'DENIED',
    'RESTORED',
    'APPEALED',
    'CLOSED'
);
CREATE TYPE "RecoveryReviewerRole" AS ENUM (
    'INVESTIGATOR',
    'DECISION_MAKER',
    'EVIDENCE_REVIEWER',
    'APPEAL_REVIEWER'
);
CREATE TYPE "RecoveryAppealStatus" AS ENUM ('SUBMITTED', 'APPROVED', 'DENIED', 'CLOSED');
CREATE TYPE "RecoveryNotificationStatus" AS ENUM ('PENDING', 'SENDING', 'DELIVERED', 'FAILED');

ALTER TABLE "User"
    ADD COLUMN "recoveryRestrictedAt" TIMESTAMP(3),
    ADD COLUMN "recoveryRestrictionReason" VARCHAR(96);

CREATE TABLE "PasswordRecoveryRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "emailHash" VARCHAR(64) NOT NULL,
    "sourceHash" VARCHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PasswordRecoveryRequest_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PasswordRecoveryRequest_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "AccountRecoveryCase" (
    "id" TEXT NOT NULL,
    "type" "AccountRecoveryCaseType" NOT NULL,
    "status" "AccountRecoveryCaseStatus" NOT NULL DEFAULT 'SUBMITTED',
    "targetUserId" TEXT,
    "targetIdentifierHash" VARCHAR(64) NOT NULL,
    "contactEmailCiphertext" TEXT,
    "contactEmailNonce" VARCHAR(32),
    "contactEmailAuthTag" VARCHAR(32),
    "proposedEmailCiphertext" TEXT,
    "proposedEmailNonce" VARCHAR(32),
    "proposedEmailAuthTag" VARCHAR(32),
    "proposedEmailVerifiedAt" TIMESTAMP(3),
    "assignedReviewerId" TEXT,
    "decisionReviewerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),
    "sensitiveDataExpiresAt" TIMESTAMP(3),
    "recordExpiresAt" TIMESTAMP(3),
    "legalHold" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "AccountRecoveryCase_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AccountRecoveryCase_targetUserId_fkey"
        FOREIGN KEY ("targetUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AccountRecoveryCase_assignedReviewerId_fkey"
        FOREIGN KEY ("assignedReviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AccountRecoveryCase_decisionReviewerId_fkey"
        FOREIGN KEY ("decisionReviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AccountRecoveryCase_proposed_email_cipher_check"
        CHECK (
            ("proposedEmailCiphertext" IS NULL AND "proposedEmailNonce" IS NULL AND "proposedEmailAuthTag" IS NULL)
            OR
            ("proposedEmailCiphertext" IS NOT NULL AND "proposedEmailNonce" IS NOT NULL AND "proposedEmailAuthTag" IS NOT NULL)
        ),
        CONSTRAINT "AccountRecoveryCase_contact_email_cipher_check"
       CHECK (
           ("contactEmailCiphertext" IS NULL AND "contactEmailNonce" IS NULL AND "contactEmailAuthTag" IS NULL)
           OR
           ("contactEmailCiphertext" IS NOT NULL AND "contactEmailNonce" IS NOT NULL AND "contactEmailAuthTag" IS NOT NULL)
       )
);

CREATE TABLE "RecoveryToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "requestId" TEXT,
    "caseId" TEXT,
    "purpose" "RecoveryTokenPurpose" NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    CONSTRAINT "RecoveryToken_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RecoveryToken_tokenHash_key" UNIQUE ("tokenHash"),
    CONSTRAINT "RecoveryToken_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "RecoveryToken_requestId_fkey"
        FOREIGN KEY ("requestId") REFERENCES "PasswordRecoveryRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "RecoveryToken_caseId_fkey"
        FOREIGN KEY ("caseId") REFERENCES "AccountRecoveryCase"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "RecoveryToken_owner_check"
        CHECK (
            ("purpose" = 'PASSWORD_RESET' AND "userId" IS NOT NULL
             AND (("requestId" IS NOT NULL AND "caseId" IS NULL)
               OR ("requestId" IS NULL AND "caseId" IS NOT NULL)))
            OR
            ("purpose" <> 'PASSWORD_RESET' AND "requestId" IS NULL AND "caseId" IS NOT NULL)
        )
);

CREATE TABLE "AccountRecoveryEvidence" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "submittedByUserId" TEXT,
    "evidenceType" VARCHAR(48) NOT NULL,
    "ciphertext" TEXT NOT NULL,
    "nonce" VARCHAR(32) NOT NULL,
    "authTag" VARCHAR(32) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedByUserId" TEXT,
    "reviewOutcome" VARCHAR(48),
    "reviewNoteCiphertext" TEXT,
    "reviewNoteNonce" VARCHAR(32),
    "reviewNoteAuthTag" VARCHAR(32),
    CONSTRAINT "AccountRecoveryEvidence_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AccountRecoveryEvidence_caseId_fkey"
        FOREIGN KEY ("caseId") REFERENCES "AccountRecoveryCase"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AccountRecoveryEvidence_submittedByUserId_fkey"
        FOREIGN KEY ("submittedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AccountRecoveryEvidence_reviewedByUserId_fkey"
        FOREIGN KEY ("reviewedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AccountRecoveryEvidence_review_note_cipher_check"
        CHECK (
            ("reviewNoteCiphertext" IS NULL AND "reviewNoteNonce" IS NULL AND "reviewNoteAuthTag" IS NULL)
            OR
            ("reviewNoteCiphertext" IS NOT NULL AND "reviewNoteNonce" IS NOT NULL AND "reviewNoteAuthTag" IS NOT NULL)
        )
);

CREATE TABLE "RecoveryDecisionRecord" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "reviewerUserId" TEXT,
    "decision" VARCHAR(24) NOT NULL,
    "reasonCiphertext" TEXT NOT NULL,
    "reasonNonce" VARCHAR(32) NOT NULL,
    "reasonAuthTag" VARCHAR(32) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RecoveryDecisionRecord_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RecoveryDecisionRecord_caseId_fkey"
        FOREIGN KEY ("caseId") REFERENCES "AccountRecoveryCase"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "RecoveryDecisionRecord_reviewerUserId_fkey"
        FOREIGN KEY ("reviewerUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "RecoveryReviewerGrant" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "RecoveryReviewerRole" NOT NULL,
    "grantedById" TEXT,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    CONSTRAINT "RecoveryReviewerGrant_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RecoveryReviewerGrant_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "RecoveryReviewerGrant_grantedById_fkey"
        FOREIGN KEY ("grantedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "AccountRecoveryAppeal" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "submittedByUserId" TEXT,
    "status" "RecoveryAppealStatus" NOT NULL DEFAULT 'SUBMITTED',
    "ciphertext" TEXT NOT NULL,
    "nonce" VARCHAR(32) NOT NULL,
    "authTag" VARCHAR(32) NOT NULL,
    "reviewerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    CONSTRAINT "AccountRecoveryAppeal_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AccountRecoveryAppeal_caseId_fkey"
        FOREIGN KEY ("caseId") REFERENCES "AccountRecoveryCase"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AccountRecoveryAppeal_submittedByUserId_fkey"
        FOREIGN KEY ("submittedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AccountRecoveryAppeal_reviewerId_fkey"
        FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "RecoveryNotification" (
    "id" TEXT NOT NULL,
    "requestId" TEXT,
    "caseId" TEXT,
    "eventType" VARCHAR(48) NOT NULL,
    "recipientHash" VARCHAR(64) NOT NULL,
    "ciphertext" TEXT NOT NULL,
    "nonce" VARCHAR(32) NOT NULL,
    "authTag" VARCHAR(32) NOT NULL,
    "status" "RecoveryNotificationStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deliveredAt" TIMESTAMP(3),
    "lastFailureCode" VARCHAR(48),
    CONSTRAINT "RecoveryNotification_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RecoveryNotification_requestId_fkey"
        FOREIGN KEY ("requestId") REFERENCES "PasswordRecoveryRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "RecoveryNotification_caseId_fkey"
        FOREIGN KEY ("caseId") REFERENCES "AccountRecoveryCase"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "RecoveryAuditEvent" (
    "id" TEXT NOT NULL,
    "caseId" TEXT,
    "actorUserId" TEXT,
    "eventType" VARCHAR(48) NOT NULL,
    "outcome" VARCHAR(24) NOT NULL,
    "reason" VARCHAR(96),
    "sourceHash" VARCHAR(64),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RecoveryAuditEvent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RecoveryAuditEvent_caseId_fkey"
        FOREIGN KEY ("caseId") REFERENCES "AccountRecoveryCase"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "RecoveryAuditEvent_actorUserId_fkey"
        FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "PasswordRecoveryRequest_emailHash_createdAt_idx" ON "PasswordRecoveryRequest"("emailHash", "createdAt");
CREATE INDEX "PasswordRecoveryRequest_sourceHash_createdAt_idx" ON "PasswordRecoveryRequest"("sourceHash", "createdAt");
CREATE INDEX "PasswordRecoveryRequest_expiresAt_idx" ON "PasswordRecoveryRequest"("expiresAt");
CREATE INDEX "RecoveryToken_userId_purpose_expiresAt_idx" ON "RecoveryToken"("userId", "purpose", "expiresAt");
CREATE INDEX "RecoveryToken_requestId_idx" ON "RecoveryToken"("requestId");
CREATE INDEX "RecoveryToken_caseId_purpose_idx" ON "RecoveryToken"("caseId", "purpose");
CREATE INDEX "RecoveryToken_expiresAt_consumedAt_idx" ON "RecoveryToken"("expiresAt", "consumedAt");
CREATE INDEX "AccountRecoveryCase_type_status_createdAt_idx" ON "AccountRecoveryCase"("type", "status", "createdAt");
CREATE INDEX "AccountRecoveryCase_targetUserId_createdAt_idx" ON "AccountRecoveryCase"("targetUserId", "createdAt");
CREATE INDEX "AccountRecoveryCase_assignedReviewerId_status_idx" ON "AccountRecoveryCase"("assignedReviewerId", "status");
CREATE INDEX "AccountRecoveryCase_recordExpiresAt_legalHold_idx" ON "AccountRecoveryCase"("recordExpiresAt", "legalHold");
CREATE INDEX "AccountRecoveryEvidence_caseId_createdAt_idx" ON "AccountRecoveryEvidence"("caseId", "createdAt");
CREATE INDEX "RecoveryDecisionRecord_caseId_createdAt_idx" ON "RecoveryDecisionRecord"("caseId", "createdAt");
CREATE INDEX "RecoveryDecisionRecord_reviewerUserId_createdAt_idx" ON "RecoveryDecisionRecord"("reviewerUserId", "createdAt");
CREATE UNIQUE INDEX "RecoveryReviewerGrant_userId_role_key" ON "RecoveryReviewerGrant"("userId", "role");
CREATE INDEX "RecoveryReviewerGrant_role_revokedAt_idx" ON "RecoveryReviewerGrant"("role", "revokedAt");
CREATE INDEX "AccountRecoveryAppeal_caseId_status_createdAt_idx" ON "AccountRecoveryAppeal"("caseId", "status", "createdAt");
CREATE INDEX "RecoveryNotification_status_availableAt_idx" ON "RecoveryNotification"("status", "availableAt");
CREATE INDEX "RecoveryNotification_requestId_idx" ON "RecoveryNotification"("requestId");
CREATE INDEX "RecoveryNotification_caseId_idx" ON "RecoveryNotification"("caseId");
CREATE INDEX "RecoveryAuditEvent_caseId_createdAt_idx" ON "RecoveryAuditEvent"("caseId", "createdAt");
CREATE INDEX "RecoveryAuditEvent_actorUserId_createdAt_idx" ON "RecoveryAuditEvent"("actorUserId", "createdAt");
CREATE INDEX "RecoveryAuditEvent_sourceHash_createdAt_idx" ON "RecoveryAuditEvent"("sourceHash", "createdAt");
CREATE INDEX "RecoveryAuditEvent_createdAt_idx" ON "RecoveryAuditEvent"("createdAt");
