import assert from 'node:assert/strict';
import test from 'node:test';
import { validateStagingOrigins } from './validate-staging-origins.mjs';

const validOrigins = {
  webAppUrl: 'https://staging.folktuk.com',
  apiUrl: 'https://api-staging.folktuk.com',
  cookieSite: 'folktuk.com',
};

test('accepts distinct HTTPS origins on the configured cookie site', () => {
  assert.deepEqual(validateStagingOrigins(validOrigins), {
    webOrigin: validOrigins.webAppUrl,
    apiOrigin: validOrigins.apiUrl,
  });
});

test('rejects missing origins, non-HTTPS URLs, and local or placeholder hosts', () => {
  for (const invalid of [
    { ...validOrigins, webAppUrl: '' },
    { ...validOrigins, apiUrl: 'http://api.staging.folktuk.org' },
    { ...validOrigins, apiUrl: 'https://localhost:3000' },
    { ...validOrigins, apiUrl: 'https://api.example.test' },
    { ...validOrigins, apiUrl: 'https://api.your-domain.org' },
    { ...validOrigins, apiUrl: 'https://api.staging.folktuk.org:8443' },
    { ...validOrigins, apiUrl: 'https://service-123.a.run.app' },
    { ...validOrigins, apiUrl: 'https://api.staging.folktuk.org/v1' },
  ]) {
    assert.throws(() => validateStagingOrigins(invalid));
  }
});

test('rejects identical hostnames and origins outside the configured cookie site', () => {
  assert.throws(() =>
    validateStagingOrigins({
      ...validOrigins,
      apiUrl: validOrigins.webAppUrl,
    }),
  );
  assert.throws(() =>
    validateStagingOrigins({
      ...validOrigins,
      cookieSite: 'other.example.org',
    }),
  );
});

test('rejects non-canonical Staging hostnames and cookie site values', () => {
  for (const invalid of [
    { ...validOrigins, webAppUrl: 'https://other.folktuk.com' },
    { ...validOrigins, apiUrl: 'https://other-api.folktuk.com' },
    { ...validOrigins, cookieSite: 'staging.folktuk.com' },
  ]) {
    assert.throws(
      () => validateStagingOrigins(invalid),
      /approved FolkTuk hostnames/,
    );
  }
});
