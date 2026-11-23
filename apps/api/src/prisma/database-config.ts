export type AppEnvironment = 'development' | 'test' | 'staging' | 'production';

type Environment = Record<string, string | undefined>;

const SCHEMA_ONLY_DATABASE_URL =
  'postgresql://schema-only:schema-only@127.0.0.1:5432/folktuk_schema_only?schema=public';

const STAGING_DATABASE_IDENTITY = {
  branchId: 'br-gentle-heart-zaxgxkkr',
  databaseName: 'neondb',
  directHostname: 'ep-autumn-dew-zat0182t.c-2.eu-west-2.aws.neon.tech',
  pooledHostname: 'ep-autumn-dew-zat0182t-pooler.c-2.eu-west-2.aws.neon.tech',
};

const NON_STAGING_DATABASE_URLS = [
  'DATABASE_URL',
  'DIRECT_URL',
  'TEST_DATABASE_URL',
  'TEST_DIRECT_URL',
  'PRODUCTION_DATABASE_URL',
  'PRODUCTION_DIRECT_URL',
] as const;

const VALID_ENVIRONMENTS = new Set<AppEnvironment>([
  'development',
  'test',
  'staging',
  'production',
]);
const VALID_NODE_ENVIRONMENTS = new Set(['development', 'test', 'production']);

function assertNoNonStagingDatabaseUrls(environment: Environment) {
  const configuredVariables = NON_STAGING_DATABASE_URLS.filter((variable) => {
    const value = environment[variable];
    return typeof value === 'string' && value.trim() !== '';
  });

  if (configuredVariables.length > 0) {
    throw new Error(
      `Staging must not receive non-Staging database configuration (${configuredVariables.join(', ')}).`,
    );
  }
}

export function getAppEnvironment(environment: Environment = process.env): AppEnvironment {
  const configured = environment.APP_ENV?.trim();
  const nodeEnv = environment.NODE_ENV?.trim();
  const hasStagingConfiguration = [
    environment.STAGING_DATABASE_URL,
    environment.STAGING_DIRECT_URL,
  ].some((value) => typeof value === 'string' && value.trim() !== '');

  if (configured !== undefined && !VALID_ENVIRONMENTS.has(configured as AppEnvironment)) {
    throw new Error('APP_ENV must be development, test, staging, or production.');
  }
  if (hasStagingConfiguration && configured !== 'staging') {
    throw new Error('Staging-specific configuration requires APP_ENV=staging.');
  }
  if (configured === 'staging') {
    assertNoNonStagingDatabaseUrls(environment);
  }

  if (nodeEnv !== undefined && nodeEnv !== '') {
    if (!VALID_NODE_ENVIRONMENTS.has(nodeEnv)) {
      throw new Error('NODE_ENV must be development, test, or production.');
    }
    if (configured === 'staging' && nodeEnv === 'production') {
      return 'staging';
    }
    if (configured !== undefined && configured !== nodeEnv) {
      throw new Error(
        `APP_ENV (${configured}) must match NODE_ENV (${nodeEnv}).`,
      );
    }
    return nodeEnv as AppEnvironment;
  }

  return (configured as AppEnvironment) ?? 'development';
}

export function getEnvironmentFileName(
  environment: Environment = process.env,
): string {
  return `.env.${getAppEnvironment(environment)}`;
}

function parseNeonUrl(value: string | undefined, variable: string): URL {
  if (!value) {
    throw new Error(`${variable} must be configured for this environment.`);
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${variable} must be a valid PostgreSQL connection URL.`);
  }

  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !url.hostname.toLowerCase().endsWith('.neon.tech')
  ) {
    throw new Error(`${variable} must target a Neon PostgreSQL endpoint.`);
  }

  const sslMode = url.searchParams.get('sslmode');
  if (sslMode !== 'require' && sslMode !== 'verify-full') {
    throw new Error(`${variable} must enforce sslmode=require or sslmode=verify-full.`);
  }

  return url;
}

function getPooledUrl(value: string | undefined, variable: string): URL {
  const url = parseNeonUrl(value, variable);
  if (!url.hostname.includes('-pooler.')) {
    throw new Error(`${variable} must use a Neon pooled endpoint.`);
  }
  return url;
}

function getDirectUrl(value: string | undefined, variable: string): URL {
  const url = parseNeonUrl(value, variable);
  if (url.hostname.includes('-pooler.')) {
    throw new Error(`${variable} must use a Neon direct endpoint, not a pooled endpoint.`);
  }
  return url;
}

function directEndpoint(hostname: string) {
  return hostname.replace('-pooler.', '.');
}

function assertStagingDatabaseIdentity(
  url: URL,
  variable: string,
  expectedHostname: string,
) {
  if (url.hostname !== expectedHostname) {
    throw new Error(
      `${variable} must target the approved Staging branch ${STAGING_DATABASE_IDENTITY.branchId}.`,
    );
  }
  if (url.port !== '' && url.port !== '5432') {
    throw new Error(`${variable} must use the approved Neon PostgreSQL port.`);
  }
  if (url.searchParams.has('host') || url.searchParams.has('port')) {
    throw new Error(`${variable} must not override its approved endpoint in query parameters.`);
  }
  if (url.pathname !== `/${STAGING_DATABASE_IDENTITY.databaseName}`) {
    throw new Error(
      `${variable} must target the approved Staging database ${STAGING_DATABASE_IDENTITY.databaseName}.`,
    );
  }
}

function assertSeparateTestBranch(testUrl: URL, environment: Environment) {
  const otherDatabaseUrls = [
    environment.DATABASE_URL,
    environment.DIRECT_URL,
    environment.PRODUCTION_DATABASE_URL,
    environment.PRODUCTION_DIRECT_URL,
  ].filter((value): value is string => Boolean(value));

  for (const otherUrl of otherDatabaseUrls) {
    const otherEndpoint = parseNeonUrl(otherUrl, 'configured database URL').hostname;
    if (directEndpoint(otherEndpoint) === directEndpoint(testUrl.hostname)) {
      throw new Error('The testing database must use a separate Neon branch.');
    }
  }
}

export function getRuntimeDatabaseUrl(environment: Environment = process.env): string {
  const appEnvironment = getAppEnvironment(environment);
  if (appEnvironment === 'test') {
    const testUrl = getPooledUrl(environment.TEST_DATABASE_URL, 'TEST_DATABASE_URL');
    assertSeparateTestBranch(testUrl, environment);
    return environment.TEST_DATABASE_URL!;
  }

  if (appEnvironment === 'staging') {
    if (environment.STAGING_DIRECT_URL?.trim()) {
      throw new Error('STAGING_DIRECT_URL must not be provided to the Staging runtime.');
    }
    const stagingUrl = getPooledUrl(
      environment.STAGING_DATABASE_URL,
      'STAGING_DATABASE_URL',
    );
    assertStagingDatabaseIdentity(
      stagingUrl,
      'STAGING_DATABASE_URL',
      STAGING_DATABASE_IDENTITY.pooledHostname,
    );
    return environment.STAGING_DATABASE_URL!;
  }

  const databaseUrl = environment.DATABASE_URL;
  getPooledUrl(databaseUrl, 'DATABASE_URL');
  return databaseUrl!;
}

const DATABASE_ADMIN_COMMANDS = new Set(['migrate', 'db', 'studio', 'introspect']);

function isMigrateDeployCommand(args: string[]): boolean {
  const adminCommands = args.filter((argument) =>
    DATABASE_ADMIN_COMMANDS.has(argument),
  );
  const migrateIndex = args.indexOf('migrate');
  return (
    adminCommands.length === 1 &&
    adminCommands[0] === 'migrate' &&
    migrateIndex >= 0 &&
    args[migrateIndex + 1] === 'deploy'
  );
}

export function getPrismaDatasourceUrl(
  args: string[] = process.argv,
  environment: Environment = process.env,
): string {
  const appEnvironment = getAppEnvironment(environment);
  const isDatabaseAdminCommand = args.some((argument) =>
    DATABASE_ADMIN_COMMANDS.has(argument),
  );

  if (appEnvironment === 'production') {
    if (isDatabaseAdminCommand) {
      throw new Error(
        'Production database administration commands are disabled until a protected deployment workflow with human approval is configured.',
      );
    }
    return SCHEMA_ONLY_DATABASE_URL;
  }

  if (appEnvironment === 'staging') {
    if (!isDatabaseAdminCommand) {
      return SCHEMA_ONLY_DATABASE_URL;
    }
    if (!isMigrateDeployCommand(args)) {
      throw new Error(
        'Staging database administration is disabled except for migrate deploy.',
      );
    }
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

    const stagingPooledUrl = getPooledUrl(
      environment.STAGING_DATABASE_URL,
      'STAGING_DATABASE_URL',
    );
    assertStagingDatabaseIdentity(
      stagingPooledUrl,
      'STAGING_DATABASE_URL',
      STAGING_DATABASE_IDENTITY.pooledHostname,
    );
    const stagingDirectUrl = getDirectUrl(
      environment.STAGING_DIRECT_URL,
      'STAGING_DIRECT_URL',
    );
    assertStagingDatabaseIdentity(
      stagingDirectUrl,
      'STAGING_DIRECT_URL',
      STAGING_DATABASE_IDENTITY.directHostname,
    );
    if (directEndpoint(stagingDirectUrl.hostname) !== directEndpoint(stagingPooledUrl.hostname)) {
      throw new Error(
        'Staging direct and pooled URLs must target the same Neon branch.',
      );
    }
    return environment.STAGING_DIRECT_URL!;
  }

  if (isDatabaseAdminCommand) {
    const directVariable = appEnvironment === 'test' ? 'TEST_DIRECT_URL' : 'DIRECT_URL';
    const directUrl = environment[directVariable];
    const directEndpointUrl = getDirectUrl(directUrl, directVariable);

    if (appEnvironment === 'test') {
      const pooledUrl = getPooledUrl(environment.TEST_DATABASE_URL, 'TEST_DATABASE_URL');
      assertSeparateTestBranch(pooledUrl, environment);
      if (directEndpoint(directEndpointUrl.hostname) !== directEndpoint(pooledUrl.hostname)) {
        throw new Error('Testing direct and pooled URLs must target the same Neon branch.');
      }
    }
    return directUrl!;
  }

  if (appEnvironment === 'test') {
    if (environment.TEST_DIRECT_URL) {
      getDirectUrl(environment.TEST_DIRECT_URL, 'TEST_DIRECT_URL');
      return environment.TEST_DIRECT_URL;
    }
    if (environment.TEST_DATABASE_URL) {
      getPooledUrl(environment.TEST_DATABASE_URL, 'TEST_DATABASE_URL');
      return environment.TEST_DATABASE_URL;
    }
    return SCHEMA_ONLY_DATABASE_URL;
  }

  if (environment.DIRECT_URL) {
    getDirectUrl(environment.DIRECT_URL, 'DIRECT_URL');
    return environment.DIRECT_URL;
  }
  if (environment.DATABASE_URL) {
    getPooledUrl(environment.DATABASE_URL, 'DATABASE_URL');
    return environment.DATABASE_URL;
  }
  return SCHEMA_ONLY_DATABASE_URL;
}
