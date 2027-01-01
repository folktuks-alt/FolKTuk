BEGIN;

UPDATE "AuthSession"
SET "lastActivityAt" = "lastRefreshedAt";

COMMIT;
