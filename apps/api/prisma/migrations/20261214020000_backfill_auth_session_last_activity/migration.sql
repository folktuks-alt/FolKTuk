BEGIN;

UPDATE "AuthSession"
SET "lastActivityAt" = "lastRefreshedAt"
WHERE "lastActivityAt" < "lastRefreshedAt";

COMMIT;
