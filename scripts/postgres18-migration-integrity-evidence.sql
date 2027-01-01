-- Read-only evidence pack for the Component 6 historical migration.
--
-- Neon SQL Editor instructions:
-- 1. Open a new query against exactly one independently verified environment.
-- 2. Replace the environment placeholder in every result query with
--    Development, Staging, Test, or Production. Do not combine environments.
-- 3. Run the preflight query first. It safely reports whether the migration
--    ledger and each expected table exist.
-- 4. Run the ledger detail query only if the preflight reports that
--    public."_prisma_migrations" exists.
-- 5. Run a table's ID-data query only if the preflight reports that table
--    exists. Never run a data query for a missing table.
-- 6. The primary-key, column, enum, index, foreign-key, and constraint queries
--    read PostgreSQL catalogs and remain safe when expected objects are absent.
-- 7. Run the queries separately or as a selection in Neon SQL Editor. All
--    statements are SELECTs; this file contains no DDL, DML, or migration SQL.
--
-- Historical source reference:
--   committed original SHA-256:
--   4081c428cf7b94d69fd23d3dbbd7fd117959c893395978b2ca99ee7e6a0353e8
--   previously observed modified-worktree raw CRLF SHA-256:
--   3f6fe4c08dffde2c3cdf95e9439074b32c56f11b8e81df0bb16fbc6eedb4c797
--   previously observed modified-worktree LF SHA-256:
--   9146c8cc0c4699c804353c56a2d68e00e66c9ddb22eeef47e5dea0601ef020c6

-- 1. Environment identity and object-existence preflight.
WITH expected_objects(object_name, object_kind) AS (
  VALUES
    ('_prisma_migrations', 'migration ledger'),
    ('MfaFactor', 'table'),
    ('MfaBackupCode', 'table'),
    ('MfaLoginChallenge', 'table'),
    ('StepUpAssertionUse', 'table')
)
SELECT
  'ENVIRONMENT_LABEL'::text AS evidence_environment,
  current_database() AS database_name,
  current_user AS database_role,
  current_setting('server_version') AS postgres_version,
  expected_objects.object_kind,
  expected_objects.object_name,
  object_class.relkind AS catalog_relkind,
  CASE
    WHEN object_class.oid IS NULL THEN false
    WHEN expected_objects.object_kind = 'table'
      THEN object_class.relkind IN ('r', 'p')
    ELSE object_class.relkind IN ('r', 'p')
  END AS expected_object_exists
FROM expected_objects
LEFT JOIN pg_namespace AS object_namespace
  ON object_namespace.nspname = 'public'
LEFT JOIN pg_class AS object_class
  ON object_class.relnamespace = object_namespace.oid
 AND object_class.relname = expected_objects.object_name
ORDER BY expected_objects.object_kind, expected_objects.object_name;

-- 2. Target migration ledger evidence.
-- Run this query only after preflight confirms the ledger exists. The result
-- always contains one row; target_records is [] when the migration is absent.
WITH target_rows AS (
  SELECT
    migration_name,
    checksum,
    started_at,
    finished_at,
    rolled_back_at,
    applied_steps_count,
    CASE
      WHEN rolled_back_at IS NOT NULL THEN 'ROLLED_BACK'
      WHEN finished_at IS NOT NULL THEN 'FINISHED'
      ELSE 'INCOMPLETE'
    END AS migration_status
  FROM public."_prisma_migrations"
  WHERE migration_name =
    '20261115140000_repair_component6_security_foundations'
)
SELECT
  'ENVIRONMENT_LABEL'::text AS evidence_environment,
  '20261115140000_repair_component6_security_foundations' AS expected_migration_name,
  EXISTS (SELECT 1 FROM target_rows) AS target_migration_record_exists,
  coalesce(
    jsonb_agg(
      jsonb_build_object(
        'migration_name', migration_name,
        'checksum', checksum,
        'started_at', started_at,
        'finished_at', finished_at,
        'rolled_back_at', rolled_back_at,
        'applied_steps_count', applied_steps_count,
        'migration_status', migration_status
      )
      ORDER BY started_at
    ),
    '[]'::jsonb
  ) AS target_records
FROM target_rows;

-- 3. Component 6 tables and primary-key constraints.
-- Catalog-only query: missing tables and primary keys are reported as rows.
WITH expected_tables(table_name) AS (
  VALUES
    ('MfaFactor'),
    ('MfaBackupCode'),
    ('MfaLoginChallenge'),
    ('StepUpAssertionUse')
)
SELECT
  'ENVIRONMENT_LABEL'::text AS evidence_environment,
  expected_tables.table_name,
  (table_class.oid IS NOT NULL AND table_class.relkind IN ('r', 'p'))
    AS table_exists,
  primary_key.conname AS primary_key_name,
  primary_key.convalidated AS primary_key_validated,
  pg_get_constraintdef(primary_key.oid, true) AS primary_key_definition,
  CASE
    WHEN table_class.oid IS NULL OR table_class.relkind NOT IN ('r', 'p')
      THEN 'TABLE_MISSING'
    WHEN primary_key.oid IS NULL THEN 'PRIMARY_KEY_MISSING'
    WHEN primary_key.conname <> (expected_tables.table_name || '_pkey')
      OR NOT primary_key.convalidated
      OR lower(pg_get_constraintdef(primary_key.oid, true))
        <> 'primary key (id)'
      THEN 'PRIMARY_KEY_MISMATCH'
    ELSE 'MATCH'
  END AS result
FROM expected_tables
LEFT JOIN pg_class AS table_class
  ON table_class.relname = expected_tables.table_name
 AND table_class.relnamespace = 'public'::regnamespace
LEFT JOIN pg_constraint AS primary_key
  ON primary_key.conrelid = table_class.oid
 AND primary_key.contype = 'p'
ORDER BY expected_tables.table_name;

-- 4a. ID null/duplicate checks for MfaFactor.
-- Run only when preflight confirms public."MfaFactor" exists as a table.
SELECT
  'ENVIRONMENT_LABEL'::text AS evidence_environment,
  'MfaFactor' AS table_name,
  count(*) AS row_count,
  count(*) FILTER (WHERE id IS NULL) AS null_id_count,
  (
    SELECT count(*)
    FROM (
      SELECT id
      FROM public."MfaFactor"
      WHERE id IS NOT NULL
      GROUP BY id
      HAVING count(*) > 1
    ) AS duplicate_ids
  ) AS duplicate_id_groups
FROM public."MfaFactor";

-- 4b. ID null/duplicate checks for MfaBackupCode.
-- Run only when preflight confirms public."MfaBackupCode" exists as a table.
SELECT
  'ENVIRONMENT_LABEL'::text AS evidence_environment,
  'MfaBackupCode' AS table_name,
  count(*) AS row_count,
  count(*) FILTER (WHERE id IS NULL) AS null_id_count,
  (
    SELECT count(*)
    FROM (
      SELECT id
      FROM public."MfaBackupCode"
      WHERE id IS NOT NULL
      GROUP BY id
      HAVING count(*) > 1
    ) AS duplicate_ids
  ) AS duplicate_id_groups
FROM public."MfaBackupCode";

-- 4c. ID null/duplicate checks for MfaLoginChallenge.
-- Run only when preflight confirms public."MfaLoginChallenge" exists as a table.
SELECT
  'ENVIRONMENT_LABEL'::text AS evidence_environment,
  'MfaLoginChallenge' AS table_name,
  count(*) AS row_count,
  count(*) FILTER (WHERE id IS NULL) AS null_id_count,
  (
    SELECT count(*)
    FROM (
      SELECT id
      FROM public."MfaLoginChallenge"
      WHERE id IS NOT NULL
      GROUP BY id
      HAVING count(*) > 1
    ) AS duplicate_ids
  ) AS duplicate_id_groups
FROM public."MfaLoginChallenge";

-- 4d. ID null/duplicate checks for StepUpAssertionUse.
-- Run only when preflight confirms public."StepUpAssertionUse" exists as a table.
SELECT
  'ENVIRONMENT_LABEL'::text AS evidence_environment,
  'StepUpAssertionUse' AS table_name,
  count(*) AS row_count,
  count(*) FILTER (WHERE id IS NULL) AS null_id_count,
  (
    SELECT count(*)
    FROM (
      SELECT id
      FROM public."StepUpAssertionUse"
      WHERE id IS NOT NULL
      GROUP BY id
      HAVING count(*) > 1
    ) AS duplicate_ids
  ) AS duplicate_id_groups
FROM public."StepUpAssertionUse";

-- 5. Expected Prisma columns compared with actual public-schema columns.
-- Expected values follow the four Prisma models and the committed
-- 20261114080500_add_component6_security_foundations migration.
WITH expected_columns(
  table_name, column_name, udt_name, character_maximum_length,
  datetime_precision, is_nullable, default_kind
) AS (
  VALUES
    ('MfaFactor', 'id', 'text', NULL::integer, NULL::integer, 'NO', 'none'),
    ('MfaFactor', 'userId', 'text', NULL::integer, NULL::integer, 'NO', 'none'),
    ('MfaFactor', 'status', 'MfaFactorStatus', NULL::integer, NULL::integer, 'NO', 'pending_enum'),
    ('MfaFactor', 'secretCiphertext', 'text', NULL::integer, NULL::integer, 'NO', 'none'),
    ('MfaFactor', 'secretNonce', 'varchar', 32, NULL::integer, 'NO', 'none'),
    ('MfaFactor', 'secretAuthTag', 'varchar', 32, NULL::integer, 'NO', 'none'),
    ('MfaFactor', 'secretKeyVersion', 'varchar', 32, NULL::integer, 'NO', 'none'),
    ('MfaFactor', 'createdAt', 'timestamp', NULL::integer, 3, 'NO', 'current_timestamp'),
    ('MfaFactor', 'updatedAt', 'timestamp', NULL::integer, 3, 'NO', 'none'),
    ('MfaFactor', 'enrollmentExpiresAt', 'timestamp', NULL::integer, 3, 'YES', 'none'),
    ('MfaFactor', 'activatedAt', 'timestamp', NULL::integer, 3, 'YES', 'none'),
    ('MfaFactor', 'lastAcceptedCounter', 'int8', NULL::integer, NULL::integer, 'YES', 'none'),
    ('MfaBackupCode', 'id', 'text', NULL::integer, NULL::integer, 'NO', 'none'),
    ('MfaBackupCode', 'userId', 'text', NULL::integer, NULL::integer, 'NO', 'none'),
    ('MfaBackupCode', 'codeHash', 'varchar', 64, NULL::integer, 'NO', 'none'),
    ('MfaBackupCode', 'createdAt', 'timestamp', NULL::integer, 3, 'NO', 'current_timestamp'),
    ('MfaBackupCode', 'consumedAt', 'timestamp', NULL::integer, 3, 'YES', 'none'),
    ('MfaBackupCode', 'invalidatedAt', 'timestamp', NULL::integer, 3, 'YES', 'none'),
    ('MfaLoginChallenge', 'id', 'text', NULL::integer, NULL::integer, 'NO', 'none'),
    ('MfaLoginChallenge', 'userId', 'text', NULL::integer, NULL::integer, 'NO', 'none'),
    ('MfaLoginChallenge', 'challengeHash', 'varchar', 64, NULL::integer, 'NO', 'none'),
    ('MfaLoginChallenge', 'createdAt', 'timestamp', NULL::integer, 3, 'NO', 'current_timestamp'),
    ('MfaLoginChallenge', 'expiresAt', 'timestamp', NULL::integer, 3, 'NO', 'none'),
    ('MfaLoginChallenge', 'consumedAt', 'timestamp', NULL::integer, 3, 'YES', 'none'),
    ('StepUpAssertionUse', 'id', 'text', NULL::integer, NULL::integer, 'NO', 'none'),
    ('StepUpAssertionUse', 'userId', 'text', NULL::integer, NULL::integer, 'NO', 'none'),
    ('StepUpAssertionUse', 'sessionId', 'text', NULL::integer, NULL::integer, 'NO', 'none'),
    ('StepUpAssertionUse', 'tokenIdHash', 'varchar', 64, NULL::integer, 'NO', 'none'),
    ('StepUpAssertionUse', 'action', 'varchar', 64, NULL::integer, 'NO', 'none'),
    ('StepUpAssertionUse', 'resourceHash', 'varchar', 64, NULL::integer, 'YES', 'none'),
    ('StepUpAssertionUse', 'issuedAt', 'timestamp', NULL::integer, 3, 'NO', 'current_timestamp'),
    ('StepUpAssertionUse', 'expiresAt', 'timestamp', NULL::integer, 3, 'NO', 'none'),
    ('StepUpAssertionUse', 'consumedAt', 'timestamp', NULL::integer, 3, 'YES', 'none')
),
actual_columns AS (
  SELECT
    table_name,
    column_name,
    udt_name,
    character_maximum_length,
    datetime_precision,
    is_nullable,
    column_default
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name IN (
      'MfaFactor', 'MfaBackupCode', 'MfaLoginChallenge', 'StepUpAssertionUse'
    )
)
SELECT
  'ENVIRONMENT_LABEL'::text AS evidence_environment,
  coalesce(expected_columns.table_name, actual_columns.table_name) AS table_name,
  coalesce(expected_columns.column_name, actual_columns.column_name) AS column_name,
  expected_columns.udt_name AS expected_udt,
  actual_columns.udt_name AS actual_udt,
  expected_columns.character_maximum_length AS expected_character_length,
  actual_columns.character_maximum_length AS actual_character_length,
  expected_columns.datetime_precision AS expected_datetime_precision,
  actual_columns.datetime_precision AS actual_datetime_precision,
  expected_columns.is_nullable AS expected_nullable,
  actual_columns.is_nullable AS actual_nullable,
  expected_columns.default_kind AS expected_default_kind,
  actual_columns.column_default AS actual_default,
  CASE
    WHEN expected_columns.column_name IS NULL THEN 'UNEXPECTED_COLUMN'
    WHEN actual_columns.column_name IS NULL THEN 'MISSING_COLUMN'
    WHEN expected_columns.udt_name IS DISTINCT FROM actual_columns.udt_name
      OR expected_columns.character_maximum_length
        IS DISTINCT FROM actual_columns.character_maximum_length
      OR expected_columns.datetime_precision
        IS DISTINCT FROM actual_columns.datetime_precision
      OR expected_columns.is_nullable IS DISTINCT FROM actual_columns.is_nullable
      OR CASE expected_columns.default_kind
        WHEN 'none' THEN actual_columns.column_default IS NOT NULL
        WHEN 'current_timestamp'
          THEN coalesce(actual_columns.column_default, '') NOT ILIKE '%CURRENT_TIMESTAMP%'
        WHEN 'pending_enum'
          THEN coalesce(actual_columns.column_default, '') NOT ILIKE '%PENDING%'
        ELSE true
      END
      THEN 'MISMATCH'
    ELSE 'MATCH'
  END AS result
FROM expected_columns
FULL OUTER JOIN actual_columns
  ON actual_columns.table_name = expected_columns.table_name
 AND actual_columns.column_name = expected_columns.column_name
ORDER BY table_name, column_name;

-- 6. MfaFactorStatus labels and sort order.
WITH expected_labels(label, ordinal) AS (
  VALUES ('PENDING', 1), ('ACTIVE', 2)
),
actual_labels AS (
  SELECT
    enum_value.enumlabel AS label,
    row_number() OVER (ORDER BY enum_value.enumsortorder)::integer AS ordinal
  FROM pg_type AS enum_type
  JOIN pg_namespace AS enum_namespace
    ON enum_namespace.oid = enum_type.typnamespace
  JOIN pg_enum AS enum_value
    ON enum_value.enumtypid = enum_type.oid
  WHERE enum_namespace.nspname = 'public'
    AND enum_type.typname = 'MfaFactorStatus'
),
differences AS (
  (SELECT label, ordinal FROM expected_labels
   EXCEPT
   SELECT label, ordinal FROM actual_labels)
  UNION ALL
  (SELECT label, ordinal FROM actual_labels
   EXCEPT
   SELECT label, ordinal FROM expected_labels)
)
SELECT
  'ENVIRONMENT_LABEL'::text AS evidence_environment,
  (SELECT jsonb_agg(label ORDER BY ordinal) FROM expected_labels) AS expected_labels,
  coalesce(
    (SELECT jsonb_agg(label ORDER BY ordinal) FROM actual_labels),
    '[]'::jsonb
  ) AS actual_labels,
  NOT EXISTS (SELECT 1 FROM differences) AS enum_matches;

-- 7. Expected indexes compared with actual definitions.
-- Expected names/keys follow the Prisma models and committed Component 6
-- migrations. Full PostgreSQL index definitions are included in the output.
WITH expected_indexes(table_name, index_name, is_unique, columns) AS (
  VALUES
    ('MfaFactor', 'MfaFactor_userId_key', true, ARRAY['userId']::text[]),
    ('MfaFactor', 'MfaFactor_status_enrollmentExpiresAt_idx', false, ARRAY['status', 'enrollmentExpiresAt']::text[]),
    ('MfaBackupCode', 'MfaBackupCode_userId_codeHash_key', true, ARRAY['userId', 'codeHash']::text[]),
    ('MfaBackupCode', 'MfaBackupCode_userId_consumedAt_invalidatedAt_idx', false, ARRAY['userId', 'consumedAt', 'invalidatedAt']::text[]),
    ('MfaLoginChallenge', 'MfaLoginChallenge_challengeHash_key', true, ARRAY['challengeHash']::text[]),
    ('MfaLoginChallenge', 'MfaLoginChallenge_userId_expiresAt_idx', false, ARRAY['userId', 'expiresAt']::text[]),
    ('MfaLoginChallenge', 'MfaLoginChallenge_expiresAt_consumedAt_idx', false, ARRAY['expiresAt', 'consumedAt']::text[]),
    ('StepUpAssertionUse', 'StepUpAssertionUse_tokenIdHash_key', true, ARRAY['tokenIdHash']::text[]),
    ('StepUpAssertionUse', 'StepUpAssertionUse_userId_expiresAt_idx', false, ARRAY['userId', 'expiresAt']::text[]),
    ('StepUpAssertionUse', 'StepUpAssertionUse_sessionId_expiresAt_idx', false, ARRAY['sessionId', 'expiresAt']::text[]),
    ('StepUpAssertionUse', 'StepUpAssertionUse_expiresAt_consumedAt_idx', false, ARRAY['expiresAt', 'consumedAt']::text[])
),
actual_indexes AS (
  SELECT
    table_class.relname AS table_name,
    index_class.relname AS index_name,
    index_info.indisunique AS is_unique,
    index_info.indisvalid AS is_valid,
    index_info.indnullsnotdistinct AS nulls_not_distinct,
    access_method.amname AS access_method,
    (
      SELECT array_agg(attribute.attname ORDER BY key_column.ordinality)::text[]
      FROM unnest(index_info.indkey) WITH ORDINALITY
        AS key_column(attnum, ordinality)
      LEFT JOIN pg_attribute AS attribute
        ON attribute.attrelid = table_class.oid
       AND attribute.attnum = key_column.attnum
      WHERE key_column.ordinality <= index_info.indnkeyatts
    ) AS columns,
    pg_get_expr(index_info.indpred, index_info.indrelid, true) AS predicate,
    index_info.indexprs IS NOT NULL AS has_expressions,
    pg_get_indexdef(index_info.indexrelid) AS definition
  FROM pg_index AS index_info
  JOIN pg_class AS table_class ON table_class.oid = index_info.indrelid
  JOIN pg_namespace AS table_namespace
    ON table_namespace.oid = table_class.relnamespace
  JOIN pg_class AS index_class ON index_class.oid = index_info.indexrelid
  JOIN pg_am AS access_method ON access_method.oid = index_class.relam
  WHERE table_namespace.nspname = 'public'
    AND table_class.relname IN (
      'MfaFactor', 'MfaBackupCode', 'MfaLoginChallenge', 'StepUpAssertionUse'
    )
    AND NOT index_info.indisprimary
)
SELECT
  'ENVIRONMENT_LABEL'::text AS evidence_environment,
  coalesce(expected_indexes.table_name, actual_indexes.table_name) AS table_name,
  coalesce(expected_indexes.index_name, actual_indexes.index_name) AS index_name,
  expected_indexes.is_unique AS expected_unique,
  actual_indexes.is_unique AS actual_unique,
  expected_indexes.columns AS expected_columns,
  actual_indexes.columns AS actual_columns,
  actual_indexes.is_valid,
  actual_indexes.nulls_not_distinct,
  actual_indexes.access_method,
  actual_indexes.predicate,
  actual_indexes.has_expressions,
  actual_indexes.definition,
  CASE
    WHEN expected_indexes.index_name IS NULL THEN 'UNEXPECTED_INDEX'
    WHEN actual_indexes.index_name IS NULL THEN 'MISSING_INDEX'
    WHEN expected_indexes.is_unique IS DISTINCT FROM actual_indexes.is_unique
      OR expected_indexes.columns IS DISTINCT FROM actual_indexes.columns
      OR NOT actual_indexes.is_valid
      OR actual_indexes.nulls_not_distinct
      OR actual_indexes.access_method <> 'btree'
      OR actual_indexes.predicate IS NOT NULL
      OR actual_indexes.has_expressions
      THEN 'MISMATCH'
    ELSE 'MATCH'
  END AS core_shape_result
FROM expected_indexes
FULL OUTER JOIN actual_indexes
  ON actual_indexes.table_name = expected_indexes.table_name
 AND actual_indexes.index_name = expected_indexes.index_name
ORDER BY table_name, index_name;

-- 8. Expected foreign keys compared with actual definitions and actions.
WITH expected_foreign_keys(
  table_name, constraint_name, column_name, referenced_table,
  referenced_column, delete_action, update_action
) AS (
  VALUES
    ('MfaFactor', 'MfaFactor_userId_fkey', 'userId', 'User', 'id', 'c', 'c'),
    ('MfaBackupCode', 'MfaBackupCode_userId_fkey', 'userId', 'User', 'id', 'c', 'c'),
    ('MfaLoginChallenge', 'MfaLoginChallenge_userId_fkey', 'userId', 'User', 'id', 'c', 'c'),
    ('StepUpAssertionUse', 'StepUpAssertionUse_userId_fkey', 'userId', 'User', 'id', 'c', 'c'),
    ('StepUpAssertionUse', 'StepUpAssertionUse_sessionId_fkey', 'sessionId', 'AuthSession', 'id', 'c', 'c')
),
actual_foreign_keys AS (
  SELECT
    source_table.relname AS table_name,
    constraint_info.conname AS constraint_name,
    source_column.attname AS column_name,
    target_namespace.nspname AS referenced_schema,
    target_table.relname AS referenced_table,
    target_column.attname AS referenced_column,
    constraint_info.confdeltype AS delete_action,
    constraint_info.confupdtype AS update_action,
    constraint_info.confmatchtype AS match_type,
    constraint_info.convalidated,
    constraint_info.condeferrable,
    constraint_info.condeferred,
    pg_get_constraintdef(constraint_info.oid, true) AS definition
  FROM pg_constraint AS constraint_info
  JOIN pg_class AS source_table
    ON source_table.oid = constraint_info.conrelid
  JOIN pg_namespace AS source_namespace
    ON source_namespace.oid = source_table.relnamespace
  JOIN pg_class AS target_table
    ON target_table.oid = constraint_info.confrelid
  JOIN pg_namespace AS target_namespace
    ON target_namespace.oid = target_table.relnamespace
  JOIN LATERAL unnest(constraint_info.conkey) WITH ORDINALITY
    AS source_key(attnum, ordinality) ON true
  JOIN LATERAL unnest(constraint_info.confkey) WITH ORDINALITY
    AS target_key(attnum, ordinality)
    ON target_key.ordinality = source_key.ordinality
  JOIN pg_attribute AS source_column
    ON source_column.attrelid = source_table.oid
   AND source_column.attnum = source_key.attnum
  JOIN pg_attribute AS target_column
    ON target_column.attrelid = target_table.oid
   AND target_column.attnum = target_key.attnum
  WHERE constraint_info.contype = 'f'
    AND source_namespace.nspname = 'public'
    AND source_table.relname IN (
      'MfaFactor', 'MfaBackupCode', 'MfaLoginChallenge', 'StepUpAssertionUse'
    )
    AND cardinality(constraint_info.conkey) = 1
    AND cardinality(constraint_info.confkey) = 1
)
SELECT
  'ENVIRONMENT_LABEL'::text AS evidence_environment,
  coalesce(expected_foreign_keys.table_name, actual_foreign_keys.table_name) AS table_name,
  coalesce(expected_foreign_keys.constraint_name, actual_foreign_keys.constraint_name) AS constraint_name,
  expected_foreign_keys.column_name AS expected_column,
  actual_foreign_keys.column_name AS actual_column,
  'public'::text AS expected_referenced_schema,
  actual_foreign_keys.referenced_schema AS actual_referenced_schema,
  expected_foreign_keys.referenced_table AS expected_referenced_table,
  actual_foreign_keys.referenced_table AS actual_referenced_table,
  expected_foreign_keys.referenced_column AS expected_referenced_column,
  actual_foreign_keys.referenced_column AS actual_referenced_column,
  expected_foreign_keys.delete_action AS expected_delete_action_code,
  actual_foreign_keys.delete_action AS actual_delete_action_code,
  expected_foreign_keys.update_action AS expected_update_action_code,
  actual_foreign_keys.update_action AS actual_update_action_code,
  actual_foreign_keys.match_type,
  actual_foreign_keys.convalidated,
  actual_foreign_keys.condeferrable,
  actual_foreign_keys.condeferred,
  actual_foreign_keys.definition,
  CASE
    WHEN expected_foreign_keys.constraint_name IS NULL THEN 'UNEXPECTED_FOREIGN_KEY'
    WHEN actual_foreign_keys.constraint_name IS NULL THEN 'MISSING_FOREIGN_KEY'
    WHEN expected_foreign_keys.column_name IS DISTINCT FROM actual_foreign_keys.column_name
      OR actual_foreign_keys.referenced_schema <> 'public'
      OR expected_foreign_keys.referenced_table
        IS DISTINCT FROM actual_foreign_keys.referenced_table
      OR expected_foreign_keys.referenced_column
        IS DISTINCT FROM actual_foreign_keys.referenced_column
      OR expected_foreign_keys.delete_action
        IS DISTINCT FROM actual_foreign_keys.delete_action
      OR expected_foreign_keys.update_action
        IS DISTINCT FROM actual_foreign_keys.update_action
      OR actual_foreign_keys.match_type <> 's'
      OR NOT actual_foreign_keys.convalidated
      OR actual_foreign_keys.condeferrable
      OR actual_foreign_keys.condeferred
      THEN 'MISMATCH'
    ELSE 'MATCH'
  END AS result
FROM expected_foreign_keys
FULL OUTER JOIN actual_foreign_keys
  ON actual_foreign_keys.table_name = expected_foreign_keys.table_name
 AND actual_foreign_keys.constraint_name = expected_foreign_keys.constraint_name
ORDER BY table_name, constraint_name;

-- 9. All actual constraints on the four target tables, including definitions
-- and validation/deferrability status. Missing expected PK/FK constraints are
-- reported by sections 3 and 8; this catalog query itself is safe when absent.
SELECT
  'ENVIRONMENT_LABEL'::text AS evidence_environment,
  source_table.relname AS table_name,
  constraint_info.conname AS constraint_name,
  constraint_info.contype AS constraint_type,
  constraint_info.convalidated AS is_validated,
  constraint_info.condeferrable AS is_deferrable,
  constraint_info.condeferred AS initially_deferred,
  pg_get_constraintdef(constraint_info.oid, true) AS definition
FROM pg_constraint AS constraint_info
JOIN pg_class AS source_table
  ON source_table.oid = constraint_info.conrelid
JOIN pg_namespace AS source_namespace
  ON source_namespace.oid = source_table.relnamespace
WHERE source_namespace.nspname = 'public'
  AND source_table.relname IN (
    'MfaFactor', 'MfaBackupCode', 'MfaLoginChallenge', 'StepUpAssertionUse'
  )
ORDER BY source_table.relname, constraint_info.conname;
