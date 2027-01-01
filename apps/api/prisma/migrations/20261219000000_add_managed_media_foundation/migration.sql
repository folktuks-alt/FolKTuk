ALTER TYPE "CommunityMemberRole" ADD VALUE 'MODERATOR';

CREATE TYPE "MediaCategory" AS ENUM (
  'PROFILE_PICTURE',
  'PROFILE_BANNER',
  'POST_IMAGE',
  'COMMUNITY_IMAGE'
);

CREATE TYPE "MediaState" AS ENUM (
  'INITIATED',
  'UPLOAD_PENDING',
  'QUARANTINED',
  'PROCESSING',
  'SCANNING',
  'APPROVED',
  'REJECTED',
  'FAILED',
  'DELETION_PENDING',
  'DELETED'
);

CREATE TYPE "MediaScanStatus" AS ENUM (
  'PENDING',
  'APPROVED',
  'REJECTED',
  'FAILED',
  'STALE'
);

CREATE TABLE "MediaAsset" (
  "id" TEXT NOT NULL,
  "category" "MediaCategory" NOT NULL,
  "ownerId" TEXT NOT NULL,
  "profileId" TEXT,
  "postId" TEXT,
  "communityId" TEXT,
  "objectKey" VARCHAR(1024) NOT NULL,
  "declaredMimeType" VARCHAR(128) NOT NULL,
  "detectedMimeType" VARCHAR(128),
  "sizeBytes" INTEGER,
  "width" INTEGER,
  "height" INTEGER,
  "sha256" VARCHAR(64),
  "state" "MediaState" NOT NULL DEFAULT 'INITIATED',
  "scanStatus" "MediaScanStatus" NOT NULL DEFAULT 'PENDING',
  "scanReference" VARCHAR(128),
  "processingEventId" TEXT,
  "sourceBucket" VARCHAR(128),
  "sourceGeneration" VARCHAR(128),
  "processingAttemptCount" INTEGER NOT NULL DEFAULT 0,
  "lastProcessingAt" TIMESTAMP(3),
  "uploadExpiresAt" TIMESTAMP(3),
  "approvedAt" TIMESTAMP(3),
  "rejectedAt" TIMESTAMP(3),
  "deletedAt" TIMESTAMP(3),
  "deletionScheduledAt" TIMESTAMP(3),
  "replacedById" TEXT,
  "lastErrorCode" VARCHAR(64),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Profile"
ADD COLUMN "avatarMediaId" TEXT,
ADD COLUMN "bannerMediaId" TEXT;

CREATE UNIQUE INDEX "Profile_avatarMediaId_key" ON "Profile"("avatarMediaId");
CREATE UNIQUE INDEX "Profile_bannerMediaId_key" ON "Profile"("bannerMediaId");
CREATE INDEX "MediaAsset_ownerId_state_createdAt_idx"
ON "MediaAsset"("ownerId", "state", "createdAt");
CREATE INDEX "MediaAsset_category_state_idx"
ON "MediaAsset"("category", "state");
CREATE INDEX "MediaAsset_profileId_idx" ON "MediaAsset"("profileId");
CREATE INDEX "MediaAsset_postId_idx" ON "MediaAsset"("postId");
CREATE INDEX "MediaAsset_communityId_idx" ON "MediaAsset"("communityId");
CREATE INDEX "MediaAsset_deletionScheduledAt_idx"
ON "MediaAsset"("deletionScheduledAt");
CREATE INDEX "MediaAsset_uploadExpiresAt_idx" ON "MediaAsset"("uploadExpiresAt");
CREATE UNIQUE INDEX "MediaAsset_processingEventId_key"
ON "MediaAsset"("processingEventId");
CREATE INDEX "MediaAsset_lastProcessingAt_idx"
ON "MediaAsset"("lastProcessingAt");

ALTER TABLE "MediaAsset"
ADD CONSTRAINT "MediaAsset_ownerId_fkey"
FOREIGN KEY ("ownerId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "MediaAsset_profileId_fkey"
FOREIGN KEY ("profileId") REFERENCES "Profile"("id")
ON DELETE SET NULL ON UPDATE CASCADE,
ADD CONSTRAINT "MediaAsset_postId_fkey"
FOREIGN KEY ("postId") REFERENCES "Post"("id")
ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "MediaAsset_communityId_fkey"
FOREIGN KEY ("communityId") REFERENCES "Community"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Profile"
ADD CONSTRAINT "Profile_avatarMediaId_fkey"
FOREIGN KEY ("avatarMediaId") REFERENCES "MediaAsset"("id")
ON DELETE SET NULL ON UPDATE CASCADE,
ADD CONSTRAINT "Profile_bannerMediaId_fkey"
FOREIGN KEY ("bannerMediaId") REFERENCES "MediaAsset"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
