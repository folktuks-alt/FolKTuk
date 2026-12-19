import { isIP } from 'node:net';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const placeholderLabels = new Set([
  'example',
  'invalid',
  'localhost',
  'placeholder',
  'test',
  'your',
]);

const approvedStagingOrigins = {
  webOrigin: 'https://staging.folktuk.com',
  apiOrigin: 'https://api-staging.folktuk.com',
  cookieSite: 'folktuk.com',
};

function validateHostname(hostname, name) {
  const labels = hostname.split('.');
  if (
    isIP(hostname.replace(/^\[|\]$/g, '')) ||
    labels.length < 2 ||
    labels.some(
      (label) =>
        !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label) ||
        placeholderLabels.has(label) ||
        label.startsWith('your-') ||
        label.startsWith('replace-'),
    ) ||
    hostname === 'run.app' ||
    hostname.endsWith('.run.app')
  ) {
    throw new Error(`${name} must use a configured public load-balancer hostname.`);
  }
}

function parsePublicOrigin(value, name) {
  if (typeof value !== 'string' || value.trim() === '' || /[<>]/.test(value)) {
    throw new Error(`${name} must be configured as a public HTTPS origin.`);
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be configured as a public HTTPS origin.`);
  }

  validateHostname(url.hostname.toLowerCase(), name);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw new Error(`${name} must be an HTTPS origin without a path or credentials.`);
  }

  return url;
}

function validateCookieSite(value) {
  if (
    typeof value !== 'string' ||
    value.trim() === '' ||
    value !== value.trim() ||
    value.includes('://') ||
    value.includes('/') ||
    value.includes(':')
  ) {
    throw new Error('STAGING_COOKIE_SITE must be a configured shared site domain.');
  }

  const hostname = value.toLowerCase();
  validateHostname(hostname, 'STAGING_COOKIE_SITE');
  if (hostname.split('.').length < 2) {
    throw new Error('STAGING_COOKIE_SITE must be a configured shared site domain.');
  }
  return hostname;
}

export function validateStagingOrigins({
  webAppUrl,
  apiUrl,
  cookieSite,
}) {
  const webUrl = parsePublicOrigin(webAppUrl, 'WEB_APP_URL');
  const apiOrigin = parsePublicOrigin(apiUrl, 'NEXT_PUBLIC_API_URL');
  const site = validateCookieSite(cookieSite);

  if (
    webUrl.origin !== approvedStagingOrigins.webOrigin ||
    apiOrigin.origin !== approvedStagingOrigins.apiOrigin ||
    site !== approvedStagingOrigins.cookieSite
  ) {
    throw new Error(
      'Staging origins and cookie site must match the approved FolkTuk hostnames.',
    );
  }

  if (webUrl.hostname === apiOrigin.hostname) {
    throw new Error('WEB_APP_URL and NEXT_PUBLIC_API_URL must use separate hostnames.');
  }

  for (const [name, url] of [
    ['WEB_APP_URL', webUrl],
    ['NEXT_PUBLIC_API_URL', apiOrigin],
  ]) {
    if (url.hostname !== site && !url.hostname.endsWith(`.${site}`)) {
      throw new Error(`${name} must use the configured Staging cookie site.`);
    }
  }

  return { webOrigin: webUrl.origin, apiOrigin: apiOrigin.origin };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    validateStagingOrigins({
      webAppUrl: process.env.WEB_APP_URL,
      apiUrl: process.env.NEXT_PUBLIC_API_URL,
      cookieSite: process.env.STAGING_COOKIE_SITE,
    });
    process.stdout.write('Staging web and API origins passed validation.\n');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid Staging origins.';
    process.stderr.write(`::error::${message}\n`);
    process.exitCode = 1;
  }
}
