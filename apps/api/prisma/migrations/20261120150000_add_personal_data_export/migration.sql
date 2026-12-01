CREATE TYPE "PersonalDataExportStatus" AS ENUM ('PENDING', 'READY', 'EXPIRED', 'FAILED');

CREATE TABLE "PersonalDataExport" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "PersonalDataExportStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "downloadedAt" TIMESTAMP(3),
    "failureReason" VARCHAR(64),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PersonalDataExport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PersonalDataExport_userId_createdAt_idx"
ON "PersonalDataExport"("userId", "createdAt");

CREATE INDEX "PersonalDataExport_status_expiresAt_idx"
ON "PersonalDataExport"("status", "expiresAt");

ALTER TABLE "PersonalDataExport"
ADD CONSTRAINT "PersonalDataExport_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
