CREATE TYPE "ProfileRepresentationType" AS ENUM ('INDIVIDUAL', 'ORGANIZATION');

ALTER TABLE "Profile"
ADD COLUMN "representationType" "ProfileRepresentationType" NOT NULL DEFAULT 'INDIVIDUAL',
ADD COLUMN "organizationName" VARCHAR(200);

-- Safe backfill behavior: existing Profile rows receive INDIVIDUAL
-- through the NOT NULL default, with no organizationName assigned.
