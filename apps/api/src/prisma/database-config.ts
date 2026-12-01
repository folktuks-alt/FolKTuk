export type AppEnvironment = 'development' | 'test' | 'staging' | 'production';

type Environment = Record<string, string | undefined>;
type NodeEnvironment = Exclude<AppEnvironment, 'staging'>;

const SCHEMA_ONLY_DATABASE_URL =
  'postgresql://schema-only:schema-only@127.0.0.1:5432/folktuk_schema_only?schema=public';
const STAGING_DATABASE_NAME = 'neondb';
const STAGING_BRANCH_ID = 'br-gentle-heart-zaxgxkkr';
const STAGING_POOLED_HOST =
  'ep-autumn-dew-zat0182t-pooler.c-2.eu-west-2.aws.neon.tech';
const STAGING_DIRECT_HOST =
  'ep-autumn-dew-zat0182t.c-2.eu-west-2.aws.neon.tech';
const NON_STAGING_DATABASE_URLS = [
  'DATABASE_URL',
  'DIRECT_URL',
  'TEST_DATABASE_URL',
  'TEST_DIRECT_URL',
  'PRODUCTION_DATABASE_URL',
  'PRODUCTION_DIRECT_URL',
] as const;
const DATABASE_ADMIN_COMMANDS = new Set(['migrate', 'db', 'studio', 'introspect']);
const SCHEMA_ONLY_PRISMA_COMMANDS = new Set(['generate', 'validate']);

function isAppEnvironment(value: string): value is AppEnvironment {
  return ['development', 'test', 'staging', 'production'].includes(value);
}

function isNodeEnvironment(value: string): value is NodeEnvironment {
  return ['development', 'test', 'production'].includes(value);
}

export function getAppEnvironment(
  environment: Environment = process.env,
): AppEnvironment {
  const configuredValue = environment.APP_ENV?.trim();
  const configured =
    configuredValue && isAppEnvironment(configuredValue)
      ? configuredValue
      : undefined;
  const nodeEnvironmentValue = environment.NODE_ENV?.trim();
  const nodeEnvironment =
    nodeEnvironmentValue && isNodeEnvironment(nodeEnvironmentValue)
      ? nodeEnvironmentValue
      : undefined;
  const hasStagingConfiguration = Boolean(
    environment.STAGING_DATABASE_URL?.trim() ||
      environment.STAGING_DIRECT_URL?.trim(),
  );

  if (configuredValue && !configured) {
    throw new Error('APP_ENV must be development, test, staging, or production.');
  }
  if (nodeEnvironmentValue && !nodeEnvironment) {
    throw new Error('NODE_ENV must be development, test, or production.');
  }
  if (hasStagingConfiguration && configured !== 'staging') {
    throw new Error('Staging database configuration requires APP_ENV=staging.');
  }
  if (configured === 'staging') {
    const conflictingVariables = NON_STAGING_DATABASE_URLS.filter((name) =>
      environment[name]?.trim(),
    );
    if (conflictingVariables.length > 0) {
      throw new Error(
        `Staging must not receive non-Staging database configuration (${conflictingVariables.join(', ')}).`,
      );
    }
    if (nodeEnvironment && nodeEnvironment !== 'production') {
      throw new Error('Staging requires NODE_ENV=production when NODE_ENV is set.');
    }
    return 'staging';
  }
  if (
    configured &&
    nodeEnvironment &&
    configured !== nodeEnvironment
  ) {
    throw new Error(`APP_ENV (${configured}) must match NODE_ENV (${nodeEnvironment}).`);
  }

  return configured ?? nodeEnvironment ?? 'development';
}

export function getEnvironmentFileName(
  environment: Environment = process.env,
): string {
  return `.env.${getAppEnvironment(environment)}`;
}

function requirePostgresUrl(value: string | undefined, variable: string): URL {
  if (!value?.trim()) {
    throw new Error(`${variable} must be configured for this environment.`);
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${variable} must be a valid PostgreSQL connection URL.`);
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error(`${variable} must be a PostgreSQL connection URL.`);
  }
  return url;
}

function getNeonUrl(value: string | undefined, variable: string): URL {
  const url = requirePostgresUrl(value, variable);
  if (!url.hostname.toLowerCase().endsWith('.neon.tech')) {
    throw new Error(`${variable} must target a Neon PostgreSQL endpoint.`);
  }
  if (
    url.searchParams.get('sslmode') !== 'require' &&
    url.searchParams.get('sslmode') !== 'verify-full'
  ) {
    throw new Error(`${variable} must require TLS.`);
  }
  return url;
}

function getPooledUrl(value: string | undefined, variable: string): URL {
  const url = getNeonUrl(value, variable);
  if (!url.hostname.includes('-pooler.')) {
    throw new Error(`${variable} must use a Neon pooled endpoint.`);
  }
  return url;
}

function getDirectUrl(value: string | undefined, variable: string): URL {
  const url = getNeonUrl(value, variable);
  if (url.hostname.includes('-pooler.')) {
    throw new Error(`${variable} must use a Neon direct endpoint.`);
  }
  return url;
}

function assertEnvironmentDatabaseIsolation(
  appEnvironment: AppEnvironment,
  environment: Environment,
): void {
  const forbiddenByEnvironment: Partial<Record<AppEnvironment, string[]>> = {
    development: [
      'TEST_DATABASE_URL',
      'TEST_DIRECT_URL',
      'STAGING_DATABASE_URL',
      'STAGING_DIRECT_URL',
      'PRODUCTION_DATABASE_URL',
      'PRODUCTION_DIRECT_URL',
    ],
    test: [
      'DATABASE_URL',
      'DIRECT_URL',
      'STAGING_DATABASE_URL',
      'STAGING_DIRECT_URL',
      'PRODUCTION_DATABASE_URL',
      'PRODUCTION_DIRECT_URL',
    ],
    production: [
      'TEST_DATABASE_URL',
      'TEST_DIRECT_URL',
      'STAGING_DATABASE_URL',
      'STAGING_DIRECT_URL',
    ],
  };
  const conflicts = (forbiddenByEnvironment[appEnvironment] ?? []).filter(
    (name) => environment[name]?.trim(),
  );
  if (conflicts.length > 0) {
    throw new Error(
      `${appEnvironment} must not receive database configuration for other environments (${conflicts.join(', ')}).`,
    );
  }
}

function validateStagingUrl(
  value: string | undefined,
  variable: string,
  expectedHost: string,
  pooled: boolean,
): URL {
  const url = getNeonUrl(value, variable);
  if (url.hostname !== expectedHost) {
    throw new Error(
      `${variable} must target the approved Staging branch ${STAGING_BRANCH_ID}.`,
    );
  }
  if (
    url.pathname !== `/${STAGING_DATABASE_NAME}` ||
    (url.port !== '' && url.port !== '5432') ||
    !url.username ||
    !url.password
  ) {
    throw new Error(
      `${variable} must target the approved Staging database with PostgreSQL credentials.`,
    );
  }
  if (url.searchParams.has('host') || url.searchParams.has('port')) {
    throw new Error(`${variable} must not override its endpoint in query parameters.`);
  }
  if (url.hostname.includes('-pooler.') !== pooled) {
    throw new Error(
      `${variable} must use a Neon ${pooled ? 'pooled' : 'direct'} endpoint.`,
    );
  }
  return url;
}

export function getRuntimeDatabaseUrl(
  environment: Environment = process.env,
): string {
  const appEnvironment = getAppEnvironment(environment);
  if (appEnvironment === 'staging') {
    if (environment.STAGING_DIRECT_URL?.trim()) {
      throw new Error('STAGING_DIRECT_URL must not be provided to the Staging runtime.');
    }
    validateStagingUrl(
      environment.STAGING_DATABASE_URL,
      'STAGING_DATABASE_URL',
      STAGING_POOLED_HOST,
      true,
    );
    return environment.STAGING_DATABASE_URL!;
  }

  assertEnvironmentDatabaseIsolation(appEnvironment, environment);
  const variable = appEnvironment === 'test' ? 'TEST_DATABASE_URL' : 'DATABASE_URL';
  const value = environment[variable];
  if (!value?.trim()) {
    throw new Error(`${variable} must be configured for the ${appEnvironment} runtime.`);
  }
  getPooledUrl(value, variable);
  return value;
}

function isMigrateDeployCommand(args: string[]): boolean {
  const adminCommands = args.filter((argument) =>
    DATABASE_ADMIN_COMMANDS.has(argument),
  );
  const migrateIndex = args.indexOf('migrate');
  return (
    adminCommands.length === 1 &&
    adminCommands[0] === 'migrate' &&
    args[migrateIndex + 1] === 'deploy'
  );
}

function isSchemaOnlyPrismaCommand(args: string[]): boolean {
  const schemaOnlyCommands = args.filter((argument) =>
    SCHEMA_ONLY_PRISMA_COMMANDS.has(argument),
  );
  const adminCommands = args.filter((argument) =>
    DATABASE_ADMIN_COMMANDS.has(argument),
  );
  return schemaOnlyCommands.length === 1 && adminCommands.length === 0;
}

function assertStagingMigrationWorkflow(environment: Environment): void {
  if (
    environment.GITHUB_ACTIONS !== 'true' ||
    environment.GITHUB_WORKFLOW !== 'Staging database migration' ||
    environment.GITHUB_JOB !== 'staging-migrate' ||
    environment.GITHUB_REF !== 'refs/heads/main'
  ) {
    throw new Error(
      'Staging migrations are restricted to the designated GitHub staging workflow context.',
    );
  }
}

export function getPrismaDatasourceUrl(
  args: string[] = process.argv,
  environment: Environment = process.env,
): string {
  const appEnvironment = getAppEnvironment(environment);
  if (isSchemaOnlyPrismaCommand(args)) {
    if (
      appEnvironment === 'staging' &&
      environment.STAGING_DIRECT_URL?.trim()
    ) {
      throw new Error('STAGING_DIRECT_URL is restricted to the migration workflow.');
    }
    return SCHEMA_ONLY_DATABASE_URL;
  }

  const isDatabaseAdminCommand = args.some((argument) =>
    DATABASE_ADMIN_COMMANDS.has(argument),
  );

  if (appEnvironment === 'production') {
    if (isDatabaseAdminCommand) {
      throw new Error(
        'Production database administration commands are disabled until an approved protected workflow is configured.',
      );
    }
    return SCHEMA_ONLY_DATABASE_URL;
  }

  if (appEnvironment === 'staging') {
    if (!isDatabaseAdminCommand) {
      if (environment.STAGING_DIRECT_URL?.trim()) {
        throw new Error('STAGING_DIRECT_URL is restricted to the migration workflow.');
      }
      return SCHEMA_ONLY_DATABASE_URL;
    }
    if (!isMigrateDeployCommand(args)) {
      throw new Error(
        'Staging database administration is disabled except for migrate deploy.',
      );
    }
    assertStagingMigrationWorkflow(environment);
    const pooledUrl = validateStagingUrl(
      environment.STAGING_DATABASE_URL,
      'STAGING_DATABASE_URL',
      STAGING_POOLED_HOST,
      true,
    );
    const directUrl = validateStagingUrl(
      environment.STAGING_DIRECT_URL,
      'STAGING_DIRECT_URL',
      STAGING_DIRECT_HOST,
      false,
    );
    if (pooledUrl.hostname.replace('-pooler.', '.') !== directUrl.hostname) {
      throw new Error(
        'Staging direct and pooled URLs must target the same Neon branch.',
      );
    }
    return environment.STAGING_DIRECT_URL!;
  }

  assertEnvironmentDatabaseIsolation(appEnvironment, environment);
  if (isDatabaseAdminCommand) {
    const directVariable =
      appEnvironment === 'test' ? 'TEST_DIRECT_URL' : 'DIRECT_URL';
    const directUrl = getDirectUrl(
      environment[directVariable],
      directVariable,
    );
    if (appEnvironment === 'test') {
      const pooledUrl = getPooledUrl(
        environment.TEST_DATABASE_URL,
        'TEST_DATABASE_URL',
      );
      if (pooledUrl.hostname.replace('-pooler.', '.') !== directUrl.hostname) {
        throw new Error(
          'Testing direct and pooled URLs must target the same Neon branch.',
        );
      }
    }
    return environment[directVariable]!;
  }

  if (appEnvironment === 'test') {
    if (environment.TEST_DATABASE_URL) {
      getPooledUrl(environment.TEST_DATABASE_URL, 'TEST_DATABASE_URL');
      return environment.TEST_DATABASE_URL;
    }
    return SCHEMA_ONLY_DATABASE_URL;
  }
  if (environment.DATABASE_URL) {
    getPooledUrl(environment.DATABASE_URL, 'DATABASE_URL');
    return environment.DATABASE_URL;
  }
  return SCHEMA_ONLY_DATABASE_URL;
}
