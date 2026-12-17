ALTER TABLE "Profile"
ADD COLUMN "folkIdChangedAt" TIMESTAMP(3);

UPDATE "Profile"
SET "folkIdChangedAt" = "createdAt"
WHERE "folkIdChangedAt" IS NULL;

ALTER TABLE "Profile"
ALTER COLUMN "folkIdChangedAt" SET DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "folkIdChangedAt" SET NOT NULL;
