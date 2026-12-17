import { createHash } from 'node:crypto';

export function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

export function validateRehearsalDatabaseUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('REHEARSAL_DATABASE_URL must be a valid PostgreSQL URL.');
  }

  const loopbackHosts = new Set(['127.0.0.1', 'localhost', '[::1]']);
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !loopbackHosts.has(url.hostname) ||
    url.port !== '5432' ||
    url.search !== '' ||
    url.hash !== '' ||
    decodeURIComponent(url.pathname.slice(1)) !== 'folktuk_rehearsal' ||
    decodeURIComponent(url.username) !== 'folktuk_rehearsal'
  ) {
    throw new Error(
      'REHEARSAL_DATABASE_URL must target the local folktuk_rehearsal database.',
    );
  }
  return url.toString();
}
