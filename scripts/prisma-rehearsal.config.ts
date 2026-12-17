import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

const cwd = resolve(process.cwd());
const apiSchema = resolve(cwd, 'apps/api/prisma/schema.prisma');
const nestedApiSchema = resolve(cwd, '../apps/api/prisma/schema.prisma');
const repositoryRoot = existsSync(apiSchema)
  ? cwd
  : existsSync(nestedApiSchema)
    ? resolve(cwd, '..')
    : cwd;
const datasourceUrl =
  process.env.REHEARSAL_DATABASE_URL ??
  'postgresql://folktuk_rehearsal:folktuk_rehearsal@127.0.0.1:5432/folktuk_rehearsal';

let parsedDatasourceUrl: URL;
try {
  parsedDatasourceUrl = new URL(datasourceUrl);
} catch {
  throw new Error('REHEARSAL_DATABASE_URL must be a valid PostgreSQL URL.');
}

if (
  !['postgres:', 'postgresql:'].includes(parsedDatasourceUrl.protocol) ||
  !['127.0.0.1', 'localhost', '[::1]'].includes(
    parsedDatasourceUrl.hostname,
  ) ||
  parsedDatasourceUrl.port !== '5432' ||
  parsedDatasourceUrl.search !== '' ||
  parsedDatasourceUrl.hash !== '' ||
  decodeURIComponent(parsedDatasourceUrl.pathname.slice(1)) !==
    'folktuk_rehearsal' ||
  decodeURIComponent(parsedDatasourceUrl.username) !== 'folktuk_rehearsal'
) {
  throw new Error(
    'REHEARSAL_DATABASE_URL must target the local folktuk_rehearsal database.',
  );
}

export default defineConfig({
  schema: resolve(repositoryRoot, 'apps/api/prisma/schema.prisma'),
  migrations: {
    path:
      process.env.REHEARSAL_MIGRATIONS_PATH ??
      resolve(process.cwd(), 'apps/api/prisma/migrations'),
  },
  datasource: {
    url: parsedDatasourceUrl.toString(),
  },
});
