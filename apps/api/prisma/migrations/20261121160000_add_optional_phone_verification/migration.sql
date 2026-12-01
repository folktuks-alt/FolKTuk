ALTER TABLE "Profile"
ADD COLUMN "phoneNumber" VARCHAR(32),
ADD COLUMN "phoneVerifiedAt" TIMESTAMP(3),
ADD COLUMN "phoneVerificationPhoneNumber" VARCHAR(32),
ADD COLUMN "phoneVerificationCodeHash" VARCHAR(64),
ADD COLUMN "phoneVerificationExpiresAt" TIMESTAMP(3),
ADD COLUMN "phoneVerificationAttempts" INTEGER NOT NULL DEFAULT 0;
