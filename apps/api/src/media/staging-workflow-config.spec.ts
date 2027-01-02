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
    const clamdConfig = readFileSync(
      resolve(scannerDirectory, 'clamd.conf'),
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
    expect(clamdConfig).toMatch(/^LogFileUnlock yes$/m);
    expect(server).toContain(
      "'--config-file=/etc/clamav/clamd.conf'",
    );
  });

  it('keeps first-created services private while preserving existing-service deployment', () => {
    const deployer = readFileSync(
      resolve(repositoryRoot, '.github/workflows/staging-deployer.yml'),
      'utf8',
    );
    const scannerStart = deployer.indexOf('- name: Deploy scanner Cloud Run service');
    const apiStart = deployer.indexOf('- name: Deploy API Cloud Run service');
    const webStart = deployer.indexOf('- name: Deploy Web Cloud Run service');
    const promoteStart = deployer.indexOf(
      '- name: Promote all verified candidates with compensating rollback',
    );
    const enablePublicStart = deployer.indexOf(
      '- name: Enable public access for newly created API and Web services',
    );
    const releaseCompleteStart = deployer.indexOf('- name: Mark Staging release complete');
    const scannerDeployment = deployer.slice(scannerStart, apiStart);
    const apiDeployment = deployer.slice(apiStart, webStart);
    const webDeployment = deployer.slice(webStart, promoteStart);
    const publicAccess = deployer.slice(enablePublicStart, releaseCompleteStart);

    expect(scannerDeployment).toMatch(
      /if \[\[ "\$scanner_existed" == "true" \]\]; then\s+scanner_traffic_args\+=\(--no-traffic\)\s+fi/,
    );
    expect(scannerDeployment).toContain('--no-allow-unauthenticated');
    expect(scannerDeployment).toContain('--memory=2Gi');
    expect(scannerDeployment).toContain(
      'serviceAccount:folktuk-staging-api-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com',
    );
    expect(apiDeployment).toMatch(
      /api_deploy_access_args=\(--no-traffic\)[\s\S]*if \[\[ "\$api_existed" == "false" \]\]; then\s+api_deploy_access_args=\(--no-allow-unauthenticated\)/,
    );
    expect(apiDeployment).toContain('--memory=1Gi');
    expect(webDeployment).toMatch(
      /web_deploy_access_args=\(--no-traffic\)[\s\S]*if \[\[ "\$web_existed" == "false" \]\]; then\s+web_deploy_access_args=\(--no-allow-unauthenticated\)/,
    );
    expect(apiDeployment).toContain('gcloud auth print-identity-token');
    expect(webDeployment).toContain('gcloud auth print-identity-token');
    expect(apiDeployment).toContain('serviceAccount:folktuk-staging-deployer@');
    expect(webDeployment).toContain('serviceAccount:folktuk-staging-deployer@');
    expect(enablePublicStart).toBeGreaterThan(promoteStart);
    expect(publicAccess).toContain('--member=allUsers');
  });

  it('supports a diagnostic-only deployer identity call without image inputs', () => {
    const runtime = readFileSync(
      resolve(repositoryRoot, '.github/workflows/staging-runtime.yml'),
      'utf8',
    );
    const deployer = readFileSync(
      resolve(repositoryRoot, '.github/workflows/staging-deployer.yml'),
      'utf8',
    );
    expect(runtime).toContain('diagnostic_only: true');
    expect(deployer).toContain('diagnostic_only');
    expect(deployer).toContain('Verify Staging deployer identity claims');
    expect(deployer).toContain('inputs.diagnostic_only != true');

    const diagnosticCaller = runtime.slice(
      runtime.indexOf('  staging-deployer-identity:'),
      runtime.indexOf('  staging-image-publish:'),
    );
    expect(diagnosticCaller).toContain('contents: read');
    expect(diagnosticCaller).toContain('id-token: write');
    expect(diagnosticCaller).toContain('diagnostic_only: true');

    const workflowDispatch = deployer.slice(
      deployer.indexOf('  workflow_dispatch:'),
      deployer.indexOf('  workflow_call:'),
    );
    const workflowCall = deployer.slice(
      deployer.indexOf('  workflow_call:'),
      deployer.indexOf('permissions:'),
    );
    expect(workflowDispatch).toMatch(
      /api_image_digest:[\s\S]*required: true/,
    );
    expect(workflowCall).toMatch(
      /api_image_digest:[\s\S]*required: false/,
    );
    const normalDeploymentCaller = runtime.slice(
      runtime.indexOf('  staging-deploy:'),
      runtime.length,
    );
    expect(normalDeploymentCaller).toContain(
      'api_image_digest: ${{ needs.staging-image-publish.outputs.api_image_digest }}',
    );
    expect(normalDeploymentCaller).toContain(
      'web_image_digest: ${{ needs.staging-image-publish.outputs.web_image_digest }}',
    );
    expect(normalDeploymentCaller).toContain(
      'scanner_image_digest: ${{ needs.staging-image-publish.outputs.scanner_image_digest }}',
    );
    expect(normalDeploymentCaller).not.toContain('diagnostic_only');
    expect(deployer).toContain(
      'folktuk-staging-api-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com',
    );
    expect(deployer).toContain(
      'folktuk-staging-web-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com',
    );
    expect(deployer).toContain(
      'MFA_TOTP_KEYRING_JSON=folktuk-staging-mfa-keyring:latest',
    );
    expect(deployer).not.toContain(
      'folktuk-api-staging-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com',
    );
    expect(deployer).not.toContain(
      'folktuk-web-staging-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com',
    );
    expect(deployer).toContain(
      'folktuk-staging-scanner@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com',
    );
    expect(deployer).not.toContain(
      'folktuk-media-scanner-staging-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com',
    );
    expect(deployer).toContain('--no-allow-unauthenticated');
    expect(deployer).toContain(
      'scanner_traffic_args+=(--no-traffic)',
    );
    expect(deployer).toContain(
      'api_deploy_access_args=(--no-allow-unauthenticated)',
    );
    expect(deployer).toContain(
      'web_deploy_access_args=(--no-allow-unauthenticated)',
    );
    expect(deployer).toContain(
      'Enable public access for newly created API and Web services',
    );
    expect(deployer).toContain(
      'serviceAccount:folktuk-staging-api-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com',
    );
    expect(deployer).toContain('--ingress=all');
    expect(deployer).toContain('--min=0');
    expect(deployer).toContain('--max=2');
    expect(deployer).toContain('--concurrency=2');
    expect(deployer).toContain('--timeout=30');
    expect(deployer).toContain('--port=8080');
    expect(deployer).toContain(
      'inputs.diagnostic_only == true',
    );
    expect(deployer).toContain(
      'if: github.ref == \'refs/heads/main\' && inputs.diagnostic_only != true',
    );
  });
});
