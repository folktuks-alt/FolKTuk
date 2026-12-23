import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from '@jest/globals';

const sourceDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(sourceDirectory, '../../../..');

describe('Scanner container verification workflow', () => {
  it('defines a read-only GitHub-hosted real scanner container verification workflow', () => {
    const verification = readFileSync(
      resolve(
        repositoryRoot,
        '.github/workflows/scanner-container-verification.yml',
      ),
      'utf8',
    );
    const harness = readFileSync(
      resolve(repositoryRoot, 'scripts/verify-clamav-scanner.sh'),
      'utf8',
    );

    expect(verification).toContain('runs-on: ubuntu-latest');
    expect(verification).toContain('workflow_dispatch');
    expect(verification).toContain('permissions:');
    expect(verification).toContain('contents: read');
    expect(verification).toContain('services/clamav-scanner/Dockerfile');
    expect(verification).toContain('verify-clamav-scanner.sh');
    expect(verification).toContain('RUN_NEGATIVE_CHECKS');
    expect(verification).toContain('SKIP_DOCKER_BUILD');
    expect(verification).toContain('evidence.txt');
    expect(verification).toContain('if: always()');
    expect(verification).toContain('upload-artifact');

    expect(harness).toContain('container-state.json');
    expect(harness).toContain('container.log');
    expect(harness).toContain('health-on-failure.json');
    expect(harness).toContain('container-diagnostics.txt');
    expect(harness).toContain('verification-result.json');
    expect(harness).toContain('container_absent');
  });

  it('keeps account creation, daemon configuration and health probing consistent', () => {
    const scannerDirectory = resolve(repositoryRoot, 'services/clamav-scanner');
    const dockerfile = readFileSync(
      resolve(scannerDirectory, 'Dockerfile'),
      'utf8',
    );
    const entrypoint = readFileSync(
      resolve(scannerDirectory, 'entrypoint.sh'),
      'utf8',
    );
    const server = readFileSync(
      resolve(scannerDirectory, 'server.js'),
      'utf8',
    );

    expect(dockerfile.indexOf('groupadd --system clamav')).toBeGreaterThan(-1);
    expect(dockerfile.indexOf('useradd --system')).toBeGreaterThan(
      dockerfile.indexOf('groupadd --system clamav'),
    );
    expect(dockerfile.indexOf('clamdscan clamav-daemon clamav-freshclam')).toBeGreaterThan(
      dockerfile.indexOf('useradd --system'),
    );
    expect(entrypoint).toContain(
      'clamd --config-file=/etc/clamav/clamd.conf',
    );
    expect(entrypoint).toContain(
      'clamdscan --config-file=/etc/clamav/clamd.conf --ping=1',
    );
    expect(entrypoint).toContain('probe_exit_status');
    expect(entrypoint).toContain('socket_state');
    expect(server).toContain(
      "'--config-file=/etc/clamav/clamd.conf'",
    );
  });
});
