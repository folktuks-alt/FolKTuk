export type AppEnvironment = 'development' | 'test' | 'production';

type Environment = Record<string, string | undefined>;

const SCHEMA_ONLY_DATABASE_URL =
  'postgresql://schema-only:schema-only@127.0.0.1:5432/folktuk_schema_only?schema=public';

export function getAppEnvironment(environment: Environment = process.env): AppEnvironment {
  const configured = environment.APP_ENV;
  const inferred = environment.NODE_ENV === 'test'
    ? 'test'
    : environment.NODE_ENV === 'production'
      ? 'production'
      : 'development';
  const appEnvironment = configured ?? inferred;

  if (!['development', 'test', 'production'].includes(appEnvironment)) {
    throw new Error('APP_ENV must be development, test, or production.');
  }
  if (environment.NODE_ENV === 'test' && appEnvironment !== 'test') {
    throw new Error('Tests must use APP_ENV=test.');
  }
  if (environment.NODE_ENV === 'production' && appEnvironment === 'test') {
    throw new Error('Production processes cannot use APP_ENV=test.');
  }

  return appEnvironment as AppEnvironment;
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
    !url.hostname.endsWith('.neon.tech')
  ) {
    throw new Error(`${variable} must target a Neon PostgreSQL endpoint.`);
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

  const databaseUrl = environment.DATABASE_URL;
  getPooledUrl(databaseUrl, 'DATABASE_URL');
  return databaseUrl!;
}

const DATABASE_ADMIN_COMMANDS = new Set(['migrate', 'db', 'studio', 'introspect']);

export function getPrismaDatasourceUrl(
  args: string[] = process.argv,
  environment: Environment = process.env,
): string {
  const appEnvironment = getAppEnvironment(environment);
  const isDatabaseAdminCommand = args.some((argument) =>
    DATABASE_ADMIN_COMMANDS.has(argument),
  );

  if (appEnvironment === 'production' && args.includes('migrate')) {
    throw new Error(
      'Production migrations are disabled until a protected deployment workflow with human approval is configured.',
    );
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
