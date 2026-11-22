require('./database-test-setup.cjs');
const { PINNED_NEON_PROJECT_ID } = require('./database-test-guard.cjs');

if (process.env.APP_ENV !== 'test' || process.env.NODE_ENV !== 'test') {
  throw new Error('Integration tests require both APP_ENV=test and NODE_ENV=test.');
}

if (process.env.TEST_NEON_PROJECT_ID !== PINNED_NEON_PROJECT_ID) {
  throw new Error(
    `Integration tests require TEST_NEON_PROJECT_ID=${PINNED_NEON_PROJECT_ID}.`,
  );
}

const forbiddenVariables = [
  'DATABASE_URL',
  'DIRECT_URL',
  'PRODUCTION_DATABASE_URL',
  'PRODUCTION_DIRECT_URL',
  'TEST_NEON_API_KEY',
  'NEON_API_KEY',
];

for (const name of forbiddenVariables) {
  if (Object.hasOwn(process.env, name) && process.env[name] !== undefined) {
    throw new Error(
      `Integration test process must not expose ${name} in process.env.`,
    );
  }
}
