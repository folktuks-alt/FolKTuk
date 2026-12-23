import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from '@jest/globals';

const sourceDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(sourceDirectory, '../../../..');
const workflowPath = resolve(
  repositoryRoot,
  '.github/workflows/staging-runtime.yml',
);
const composePath = resolve(repositoryRoot, 'docker-compose.staging.yml');
const migrationWorkflowPath = resolve(
  repositoryRoot,
  '.github/workflows/staging-migrate.yml',
);
const publisherWorkflowPath = resolve(
  repositoryRoot,
  '.github/workflows/staging-publisher.yml',
);
const deployerWorkflowPath = resolve(
  repositoryRoot,
  '.github/workflows/staging-deployer.yml',
);

describe('Staging media workflow configuration', () => {
  it('passes every required media variable to validation and build steps', () => {
    const workflow = readFileSync(
      workflowPath,
      'utf8',
    );
    for (const name of [
      'GCP_PROJECT_ID',
      'GCS_QUARANTINE_BUCKET',
      'GCS_APPROVED_BUCKET',
      'PUBSUB_MEDIA_SUBSCRIPTION',
      'MEDIA_SCANNER_URL',
      'MEDIA_SCANNER_AUDIENCE',
    ]) {
      expect(workflow).toContain(name);
      expect(workflow).toContain(`require_value ${name}`);
      expect(workflow.match(new RegExp(name, 'g'))?.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('passes optional bounded values through Compose configuration and build', () => {
    const workflow = readFileSync(
      workflowPath,
      'utf8',
    );
    for (const name of [
      'GCS_SIGNED_URL_EXPIRY_SECONDS',
      'MEDIA_SCANNER_TIMEOUT_MS',
    ]) {
      expect(workflow).toContain(name);
    }
  });

  it('keeps migration workflow separate from runtime media variables', () => {
    const migration = readFileSync(
      migrationWorkflowPath,
      'utf8',
    );
    expect(migration).toContain('STAGING_DATABASE_URL');
    expect(migration).toContain('STAGING_DIRECT_URL');
    expect(migration).not.toContain('GCS_QUARANTINE_BUCKET');
  });

  it('defines media variables in Staging Compose', () => {
    const compose = readFileSync(
      composePath,
      'utf8',
    );
    for (const name of [
      'GCP_PROJECT_ID',
      'GCS_QUARANTINE_BUCKET',
      'GCS_APPROVED_BUCKET',
      'GCS_SIGNED_URL_EXPIRY_SECONDS',
      'PUBSUB_MEDIA_SUBSCRIPTION',
      'MEDIA_SCANNER_URL',
      'MEDIA_SCANNER_AUDIENCE',
      'MEDIA_SCANNER_TIMEOUT_MS',
    ]) {
      expect(compose).toContain(name);
    }
  });

  it('deploys API, Web and scanner through the Staging deployer', () => {
    const runtime = readFileSync(workflowPath, 'utf8');
    const deployer = readFileSync(deployerWorkflowPath, 'utf8');
    expect(runtime).toContain('deploy-staging');
    expect(runtime).toContain('staging-deployer.yml');
    expect(deployer).toContain('folktuk-api-staging');
    expect(deployer).toContain('folktuk-web-staging');
    expect(deployer).toContain('folktuk-media-scanner-staging');
    expect(deployer).toContain('--ingress=all');
    expect(deployer).toContain('--no-allow-unauthenticated');
  });

  it('keeps image publication and runtime deployment identities separate', () => {
    const publisher = readFileSync(publisherWorkflowPath, 'utf8');
    const deployer = readFileSync(deployerWorkflowPath, 'utf8');
    expect(publisher).toContain('folktuk-staging-publisher@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com');
    expect(deployer).toContain('folktuk-staging-deployer@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com');
    expect(deployer).not.toContain('folktuk-staging-publisher@');
  });

  it('uses Secret Manager references instead of secret values', () => {
    const deployer = readFileSync(deployerWorkflowPath, 'utf8');
    expect(deployer).toContain('--set-secrets=');
    expect(deployer).toContain('folktuk-staging-database-url:latest');
    expect(deployer).toContain('folktuk-staging-jwt-secret:latest');
    expect(deployer).toContain('folktuk-staging-mfa-totp-keyring-json:latest');
    expect(deployer).not.toContain('EMAIL_VERIFICATION_WEBHOOK_SECRET');
    expect(deployer).not.toContain('PHONE_VERIFICATION_WEBHOOK_SECRET');
  });

  it('uses WIF credentials for gcloud and deploys through no-traffic revisions', () => {
    const deployer = readFileSync(deployerWorkflowPath, 'utf8');
    const recoveryHelper = readFileSync(
      resolve(repositoryRoot, 'scripts/staging-deployment-recovery.mjs'),
      'utf8',
    );
    expect(deployer).toContain('create_credentials_file: true');
    expect(deployer).toContain('google-github-actions/setup-gcloud');
    expect(deployer).toContain('--no-traffic');
    expect(recoveryHelper).toContain("'update-traffic'");
    expect(recoveryHelper).toContain('--to-revisions=');
  });

  it('probes all tagged candidates before the controlled traffic promotion stage', () => {
    const deployer = readFileSync(deployerWorkflowPath, 'utf8');
    const services = [
      ['scanner', 'folktuk-media-scanner-staging', '/health'],
      ['API', 'folktuk-api-staging', '/health/ready'],
      ['Web', 'folktuk-web-staging', '/'],
    ];

    for (const [label, service, readinessPath] of services) {
      const stepStart = deployer.indexOf(`- name: Deploy ${label} Cloud Run service`);
      expect(stepStart).toBeGreaterThanOrEqual(0);
      const nextStep = deployer.indexOf('\n      - name:', stepStart + 1);
      const step = deployer.slice(stepStart, nextStep < 0 ? undefined : nextStep);
      const probe = step.indexOf('curl --fail');

      expect(step).toContain('--no-traffic');
      expect(step).toContain('--tag=staging-candidate');
      expect(step).toContain(readinessPath);
      expect(probe).toBeGreaterThanOrEqual(0);
      expect(step.indexOf('if ! curl')).toBeGreaterThanOrEqual(0);
      expect(step).not.toContain('update-traffic');
      expect(step).toContain('existing service traffic was left unchanged');
      expect(step).toContain(service);
    }

    const capture = deployer.indexOf('- name: Capture and validate pre-release traffic');
    const firstCandidate = deployer.indexOf('- name: Deploy scanner Cloud Run service');
    const promotion = deployer.indexOf('- name: Promote all verified candidates with compensating rollback');
    const recovery = deployer.indexOf('- name: Retry restoration of every pre-release allocation');
    expect(capture).toBeGreaterThanOrEqual(0);
    expect(capture).toBeLessThan(firstCandidate);
    expect(promotion).toBeGreaterThan(deployer.indexOf('- name: Deploy Web Cloud Run service'));
    expect(recovery).toBeGreaterThan(promotion);
    expect(deployer).toContain('staging-deployment-recovery.mjs capture');
    expect(deployer).toContain('staging-deployment-recovery.mjs promote');
    expect(deployer).toContain('staging-deployment-recovery.mjs recover');
    expect(deployer).toContain('cancel-in-progress: false');
    expect(deployer).toContain('steps.release-complete.outcome != \'success\'');
  });

  it('runs offline deployment rollback simulations without invoking cloud tooling', () => {
    const testPath = resolve(
      repositoryRoot,
      'scripts/staging-deployment-recovery.test.mjs',
    );
    const result = spawnSync(process.execPath, ['--test', testPath], {
      cwd: repositoryRoot,
      encoding: 'utf8',
    });

    expect(result.error).toBeUndefined();
    expect(result.status).toBe(0);
    expect(result.stdout).not.toContain('gcloud');
  });

  it('builds the Web image with the protected API origin build argument', () => {
    const publisher = readFileSync(publisherWorkflowPath, 'utf8');
    const deployer = readFileSync(deployerWorkflowPath, 'utf8');
    const dockerfile = readFileSync(resolve(
      repositoryRoot,
      'apps/web/Dockerfile',
    ), 'utf8');
    expect(publisher).toContain('NEXT_PUBLIC_API_URL');
    expect(publisher).toContain('--build-arg "NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}"');
    expect(dockerfile).toContain('ARG NEXT_PUBLIC_API_URL');
    expect(deployer).not.toContain('--set-env-vars="NEXT_PUBLIC_API_URL');
  });

  it('defines a maintained ClamAV HTTP scanner image contract', () => {
    const scannerDirectory = resolve(repositoryRoot, 'services/clamav-scanner');
    const dockerfile = readFileSync(resolve(scannerDirectory, 'Dockerfile'), 'utf8');
    const entrypoint = readFileSync(resolve(scannerDirectory, 'entrypoint.sh'), 'utf8');
    const server = readFileSync(resolve(scannerDirectory, 'server.js'), 'utf8');
    expect(dockerfile.indexOf('groupadd --system clamav')).toBeGreaterThan(-1);
    expect(dockerfile.indexOf('useradd --system')).toBeGreaterThan(
      dockerfile.indexOf('groupadd --system clamav'),
    );
    expect(dockerfile.indexOf('clamav-daemon clamav-freshclam')).toBeGreaterThan(
      dockerfile.indexOf('useradd --system'),
    );
    expect(dockerfile).toContain('clamav-daemon');
    expect(dockerfile).toContain('clamav-freshclam');
    expect(dockerfile).toContain('EXPOSE 8080');
    expect(entrypoint).toContain('clamd --config-file=/etc/clamav/clamd.conf');
    expect(entrypoint).toContain('clamdscan --config-file=/etc/clamav/clamd.conf --ping=1');
    expect(entrypoint).toContain('probe_exit_status');
    expect(entrypoint).toContain('socket_state');
    expect(server).toContain("request.url === '/health'");
    expect(server).toContain("request.url !== '/scan'");
    expect(server).toContain("'--config-file=/etc/clamav/clamd.conf'");
  });

  it('publishes an immutable scanner image alongside API and Web images', () => {
    const publisher = readFileSync(publisherWorkflowPath, 'utf8');
    const runtime = readFileSync(workflowPath, 'utf8');
    const deployer = readFileSync(deployerWorkflowPath, 'utf8');
    expect(publisher).toContain('folktuk-media-scanner');
    expect(publisher).toContain('scanner_image_digest');
    expect(runtime).toContain('scanner_image_digest');
    expect(deployer).toContain('scanner_image_digest');
    expect(deployer).not.toContain('replace-with-a-unique-staging-secret');
  });

  it('defines a read-only GitHub-hosted real scanner container verification workflow', () => {
    const verificationPath = resolve(
      repositoryRoot,
      '.github/workflows/scanner-container-verification.yml',
    );
    const verification = readFileSync(verificationPath, 'utf8');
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
});
