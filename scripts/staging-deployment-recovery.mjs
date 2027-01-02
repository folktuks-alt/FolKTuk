import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const STAGING_SERVICES = Object.freeze([
  Object.freeze({ key: 'scanner', name: 'folktuk-media-scanner-staging' }),
  Object.freeze({ key: 'api', name: 'folktuk-api-staging' }),
  Object.freeze({ key: 'web', name: 'folktuk-web-staging' }),
]);

const SNAPSHOT_VERSION = 1;
const REVISION_NAME_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}$/;
const projectId = 'project-b34c4fa4-3cc5-4cf6-95b';
const region = 'europe-west2';

export class DeploymentRecoveryError extends Error {
  constructor(report) {
    super(
      `Staging promotion failed: ${report.originalDeploymentError}; ` +
      `cross-service recovery status: ${report.status}.`,
    );
    this.name = 'DeploymentRecoveryError';
    this.report = report;
  }
}

export class StagingServiceNotFoundError extends Error {
  constructor(serviceName) {
    super(`Staging Cloud Run service ${serviceName} does not exist.`);
    this.name = 'StagingServiceNotFoundError';
  }
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function validateRevisionName(revisionName, context) {
  if (
    typeof revisionName !== 'string' ||
    !REVISION_NAME_PATTERN.test(revisionName)
  ) {
    throw new Error(`${context} contains an invalid Cloud Run revision name.`);
  }
  return revisionName;
}

export function validateTrafficAllocation(allocation, context = 'Traffic state') {
  if (!Array.isArray(allocation) || allocation.length === 0) {
    throw new Error(`${context} has no serving revision allocation.`);
  }

  const seen = new Set();
  let total = 0;
  const validated = allocation.map((entry) => {
    if (!entry || typeof entry !== 'object') {
      throw new Error(`${context} contains an invalid traffic target.`);
    }
    const revisionName = validateRevisionName(entry.revisionName, context);
    if (
      !Number.isInteger(entry.percent) ||
      entry.percent <= 0 ||
      entry.percent > 100 ||
      seen.has(revisionName)
    ) {
      throw new Error(`${context} contains an incomplete or duplicate traffic target.`);
    }
    seen.add(revisionName);
    total += entry.percent;
    return { revisionName, percent: entry.percent };
  });

  if (total !== 100) {
    throw new Error(`${context} traffic allocation must total 100 percent.`);
  }
  return validated;
}

export function extractTrafficAllocation(service, serviceName) {
  const rawTraffic = service?.status?.traffic;
  if (!Array.isArray(rawTraffic) || rawTraffic.length === 0) {
    throw new Error(`${serviceName} has no usable pre-release traffic state.`);
  }

  const allocation = [];
  for (const target of rawTraffic) {
    if (!target || typeof target !== 'object') {
      throw new Error(`${serviceName} has an invalid pre-release traffic target.`);
    }
    if (target.percent === 0 || (target.percent === undefined && target.tag)) {
      continue;
    }
    if (
      !Number.isInteger(target.percent) ||
      target.percent < 0 ||
      target.percent > 100 ||
      !target.revisionName
    ) {
      throw new Error(`${serviceName} has an incomplete pre-release traffic target.`);
    }
    if (target.percent > 0) {
      allocation.push({
        revisionName: target.revisionName,
        percent: target.percent,
      });
    }
  }

  return validateTrafficAllocation(allocation, serviceName);
}

export function validateTrafficSnapshot(snapshot, services = STAGING_SERVICES) {
  if (
    !snapshot ||
    typeof snapshot !== 'object' ||
    snapshot.version !== SNAPSHOT_VERSION ||
    typeof snapshot.capturedAt !== 'string' ||
    Number.isNaN(Date.parse(snapshot.capturedAt)) ||
    !snapshot.services ||
    typeof snapshot.services !== 'object' ||
    Array.isArray(snapshot.services)
  ) {
    throw new Error('Pre-release traffic snapshot is missing or invalid.');
  }

  const expectedKeys = services.map(({ key }) => key).sort();
  const actualKeys = Object.keys(snapshot.services).sort();
  if (
    expectedKeys.length !== actualKeys.length ||
    expectedKeys.some((key, index) => key !== actualKeys[index])
  ) {
    throw new Error('Pre-release traffic snapshot does not contain every affected service.');
  }

  const validatedServices = {};
  for (const service of services) {
    const entry = snapshot.services[service.key];
    if (!entry || entry.serviceName !== service.name) {
      throw new Error(`Pre-release traffic snapshot does not match ${service.name}.`);
    }
    if (entry.exists === false) {
      if (entry.allocation !== null) {
        throw new Error(`${service.name} absent baseline has an invalid allocation.`);
      }
      validatedServices[service.key] = {
        serviceName: service.name,
        exists: false,
        allocation: null,
      };
      continue;
    }
    if (entry.exists !== true) {
      throw new Error(`${service.name} baseline is missing its existence state.`);
    }
    validatedServices[service.key] = {
      serviceName: service.name,
      exists: true,
      allocation: validateTrafficAllocation(
        entry.allocation,
        `${service.name} pre-release state`,
      ),
    };
  }

  return {
    version: SNAPSHOT_VERSION,
    capturedAt: snapshot.capturedAt,
    services: validatedServices,
  };
}

export async function capturePreReleaseSnapshot({
  describeService,
  services = STAGING_SERVICES,
  capturedAt = new Date().toISOString(),
} = {}) {
  if (typeof describeService !== 'function') {
    throw new Error('A read-only service description function is required.');
  }
  const snapshot = {
    version: SNAPSHOT_VERSION,
    capturedAt,
    services: {},
  };

  for (const service of services) {
    let resource;
    try {
      resource = await describeService(service.name);
    } catch (error) {
      if (error instanceof StagingServiceNotFoundError) {
        snapshot.services[service.key] = {
          serviceName: service.name,
          exists: false,
          allocation: null,
        };
        continue;
      }
      throw new Error(
        `Could not capture pre-release traffic for ${service.name}: ${errorMessage(error)}`,
      );
    }
    snapshot.services[service.key] = {
      serviceName: service.name,
      exists: true,
      allocation: extractTrafficAllocation(resource, service.name),
    };
  }
  return validateTrafficSnapshot(snapshot, services);
}

export function serializeTrafficAllocation(allocation) {
  return validateTrafficAllocation(allocation)
    .map(({ revisionName, percent }) => `${revisionName}=${percent}`)
    .join(',');
}

export function sameTrafficAllocation(left, right) {
  let leftAllocation;
  let rightAllocation;
  try {
    leftAllocation = validateTrafficAllocation(left);
    rightAllocation = validateTrafficAllocation(right);
  } catch {
    return false;
  }
  if (leftAllocation.length !== rightAllocation.length) return false;
  const rightByRevision = new Map(
    rightAllocation.map(({ revisionName, percent }) => [revisionName, percent]),
  );
  return leftAllocation.every(
    ({ revisionName, percent }) => rightByRevision.get(revisionName) === percent,
  );
}

function validateCandidates(candidates, services) {
  if (!candidates || typeof candidates !== 'object' || Array.isArray(candidates)) {
    throw new Error('Candidate revision set is missing or invalid.');
  }
  const keys = Object.keys(candidates).sort();
  const expectedKeys = services.map(({ key }) => key).sort();
  if (
    keys.length !== expectedKeys.length ||
    expectedKeys.some((key, index) => key !== keys[index])
  ) {
    throw new Error('Candidate revision set must include scanner, API and Web.');
  }
  const result = {};
  for (const service of services) {
    result[service.key] = validateRevisionName(
      candidates[service.key],
      `${service.name} candidate`,
    );
  }
  return result;
}

function rollbackStatus(results) {
  const restored = results.filter((result) => result.rollbackOutcome === 'RESTORED').length;
  const failed = results.filter(
    (result) =>
      result.rollbackOutcome === 'FAILED' ||
      (
        result.rollbackOutcome === 'NOT_REQUIRED' &&
        result.promotionOutcome !== 'NOT_ATTEMPTED'
      ),
  ).length;
  if (failed === 0) return 'FULL_ROLLBACK';
  return restored === 0 ? 'ROLLBACK_FAILED' : 'PARTIAL_ROLLBACK';
}

function buildRecoveryReport({
  snapshot,
  services,
  results,
  originalDeploymentError,
}) {
  const byKey = new Map(results.map((result) => [result.key, result]));
  return {
    status: rollbackStatus(results),
    originalDeploymentError,
    services: services.map((service) => {
      const result = byKey.get(service.key);
      return {
        key: service.key,
        serviceName: service.name,
        intendedPreviousAllocation: snapshot.services[service.key].allocation,
        attemptedAction: result?.attemptedAction ?? 'Not attempted; no promotion was started.',
        promotionOutcome: result?.promotionOutcome ?? 'NOT_ATTEMPTED',
        rollbackOutcome: result?.rollbackOutcome ?? 'NOT_REQUIRED',
        rollbackError: result?.rollbackError,
      };
    }),
  };
}

async function restoreServices({
  snapshot,
  services,
  restore,
  keysToRestore,
  promotionResults = new Map(),
  originalDeploymentError,
}) {
  const results = [];
  const keys = new Set(keysToRestore);
  for (const service of [...services].reverse()) {
    if (!keys.has(service.key)) continue;
    const baseline = snapshot.services[service.key];
    if (baseline.exists === false) {
      results.push({
        key: service.key,
        attemptedAction: 'No pre-existing service; no traffic restoration required.',
        promotionOutcome: promotionResults.get(service.key) ?? 'NOT_ATTEMPTED',
        rollbackOutcome: 'NOT_REQUIRED',
      });
      continue;
    }
    const previous = baseline.allocation;
    const result = {
      key: service.key,
      attemptedAction: `Restore ${serializeTrafficAllocation(previous)}`,
      promotionOutcome: promotionResults.get(service.key) ?? 'NOT_ATTEMPTED',
      rollbackOutcome: 'FAILED',
    };
    results.push(result);
    try {
      const observed = await restore(service.name, previous);
      if (!sameTrafficAllocation(observed, previous)) {
        throw new Error('Observed traffic did not match the pre-release allocation.');
      }
      result.rollbackOutcome = 'RESTORED';
    } catch (error) {
      result.rollbackError = errorMessage(error);
    }
  }
  const report = buildRecoveryReport({
    snapshot,
    services,
    results,
    originalDeploymentError,
  });
  return report;
}

export async function promoteWithRollback({
  snapshot,
  candidates,
  promote,
  restore,
  services = STAGING_SERVICES,
  onRecoveryReport,
} = {}) {
  const baseline = validateTrafficSnapshot(snapshot, services);
  const candidateRevisions = validateCandidates(candidates, services);
  if (typeof promote !== 'function' || typeof restore !== 'function') {
    throw new Error('Promotion and restoration operations are required.');
  }

  const attemptedServices = [];
  const promotionResults = new Map();
  for (const service of services) {
    const candidateRevision = candidateRevisions[service.key];
    const promotion = {
      key: service.key,
      serviceName: service.name,
      candidateRevision,
      promotionOutcome: 'ATTEMPTED',
    };
    attemptedServices.push(service);
    promotionResults.set(service.key, 'ATTEMPTED');

    try {
      const observed = await promote(service.name, candidateRevision);
      const expected = [{ revisionName: candidateRevision, percent: 100 }];
      if (!sameTrafficAllocation(observed, expected)) {
        throw new Error('Observed candidate traffic did not match 100 percent.');
      }
      promotion.promotionOutcome = 'PROMOTED';
      promotionResults.set(service.key, 'PROMOTED');
    } catch (error) {
      promotion.promotionOutcome = 'FAILED';
      promotionResults.set(service.key, 'FAILED');
      const originalDeploymentError = errorMessage(error);
      const report = await restoreServices({
        snapshot: baseline,
        services,
        restore,
        keysToRestore: attemptedServices.map(({ key }) => key),
        promotionResults,
        originalDeploymentError,
      });
      if (typeof onRecoveryReport === 'function') {
        try {
          await onRecoveryReport(report);
        } catch {
          report.recoveryReportWriteFailed = true;
        }
      }
      throw new DeploymentRecoveryError(report);
    }
  }
  return {
    status: 'RELEASE_PROMOTED',
    promoted: services.map((service) => ({
      serviceName: service.name,
      revisionName: candidateRevisions[service.key],
    })),
  };
}

export async function recoverPreReleaseTraffic({
  snapshot,
  restore,
  services = STAGING_SERVICES,
  onRecoveryReport,
} = {}) {
  const baseline = validateTrafficSnapshot(snapshot, services);
  if (typeof restore !== 'function') {
    throw new Error('A restoration operation is required.');
  }
  const report = await restoreServices({
    snapshot: baseline,
    services,
    restore,
    keysToRestore: services.map(({ key }) => key),
    originalDeploymentError: 'The release did not reach its completion checkpoint.',
  });
  if (typeof onRecoveryReport === 'function') {
    try {
      await onRecoveryReport(report);
    } catch {
      report.recoveryReportWriteFailed = true;
    }
  }
  return report;
}

export async function verifyCandidateTraffic({
  candidates,
  describe,
  services = STAGING_SERVICES,
} = {}) {
  const candidateRevisions = validateCandidates(candidates, services);
  if (typeof describe !== 'function') {
    throw new Error('A service description operation is required.');
  }
  for (const service of services) {
    const observed = extractTrafficAllocation(
      await describe(service.name),
      service.name,
    );
    const expected = [{
      revisionName: candidateRevisions[service.key],
      percent: 100,
    }];
    if (!sameTrafficAllocation(observed, expected)) {
      throw new Error(
        `${service.name} is not serving its verified candidate revision at 100 percent.`,
      );
    }
  }
  return { status: 'CANDIDATES_SERVING' };
}

export function formatRecoveryReport(report) {
  const lines = [
    '### Staging cross-service traffic recovery',
    '',
    `- Recovery status: **${report.status}**`,
    `- Original deployment failure: ${report.originalDeploymentError ?? 'Not provided.'}`,
    '',
    '| Service | Intended previous allocation | Attempted action | Promotion | Recovery outcome |',
    '|---|---|---|---|---|',
  ];
  for (const service of report.services) {
    const allocation = service.intendedPreviousAllocation === null
      ? 'Service absent'
      : service.intendedPreviousAllocation
          .map(({ revisionName, percent }) => `${revisionName}=${percent}%`)
          .join(', ');
    const escaped = (value) => String(value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
    const outcome = service.rollbackOutcome === 'FAILED'
      ? `FAILED: ${service.rollbackError ?? 'No restoration confirmation.'}`
      : service.rollbackOutcome;
    lines.push(
      `| ${escaped(service.serviceName)} | ${escaped(allocation)} | ` +
      `${escaped(service.attemptedAction)} | ${escaped(service.promotionOutcome)} | ` +
      `${escaped(outcome)} |`,
    );
  }
  lines.push('');
  if (report.status !== 'FULL_ROLLBACK') {
    lines.push(
      '**WARNING: Full restoration of the pre-release traffic allocation was not confirmed.**',
      '',
    );
  }
  return lines.join('\n');
}

async function writeSnapshot(outputPath, snapshot) {
  const destination = resolve(outputPath);
  const temporary = `${destination}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, `${JSON.stringify(snapshot, null, 2)}\n`, {
      encoding: 'utf8',
      flag: 'wx',
      mode: 0o600,
    });
    await rename(temporary, destination);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function readSnapshot(inputPath) {
  let contents;
  try {
    contents = await readFile(resolve(inputPath), 'utf8');
  } catch (error) {
    throw new Error(`Could not read pre-release traffic snapshot: ${errorMessage(error)}`);
  }
  let snapshot;
  try {
    snapshot = JSON.parse(contents);
  } catch {
    throw new Error('Pre-release traffic snapshot is not valid JSON.');
  }
  return validateTrafficSnapshot(snapshot);
}

function runGcloud(args) {
  try {
    return execFileSync('gcloud', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    const stderr = typeof error?.stderr === 'string'
      ? error.stderr
      : Buffer.isBuffer(error?.stderr)
        ? error.stderr.toString('utf8')
        : '';
    if (
      args[0] === 'run' &&
      args[1] === 'services' &&
      args[2] === 'describe' &&
      /Cannot find service|not found/i.test(stderr)
    ) {
      throw new StagingServiceNotFoundError(args[3]);
    }
    const code = Number.isInteger(error?.status) ? ` (exit ${error.status})` : '';
    throw new Error(`gcloud ${args.slice(0, 3).join(' ')} failed${code}.`);
  }
}

function describeService(serviceName) {
  const output = runGcloud([
    'run',
    'services',
    'describe',
    serviceName,
    `--project=${projectId}`,
    `--region=${region}`,
    '--format=json',
  ]);
  try {
    return JSON.parse(output);
  } catch {
    throw new Error(`gcloud returned invalid service data for ${serviceName}.`);
  }
}

function setTraffic(serviceName, allocation) {
  runGcloud([
    'run',
    'services',
    'update-traffic',
    serviceName,
    `--project=${projectId}`,
    `--region=${region}`,
    `--to-revisions=${serializeTrafficAllocation(allocation)}`,
  ]);
  return extractTrafficAllocation(describeService(serviceName), serviceName);
}

async function reportToGitHub(report) {
  const text = `${formatRecoveryReport(report)}\n`;
  process.stderr.write(
    `::error::Staging release failed: ${report.originalDeploymentError ?? report.status}\n`,
  );
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFile } = await import('node:fs/promises');
    await appendFile(process.env.GITHUB_STEP_SUMMARY, text, 'utf8');
  } else {
    process.stderr.write(`${text}\n`);
  }
}

async function main([command, ...args]) {
  if (command === 'capture') {
    const [outputPath] = args;
    if (!outputPath) throw new Error('Snapshot output path is required.');
    const snapshot = await capturePreReleaseSnapshot({
      describeService,
    });
    await writeSnapshot(outputPath, snapshot);
    process.stdout.write('Validated pre-release traffic state captured.\n');
    return;
  }

  if (command === 'promote') {
    const [snapshotPath, scannerRevision, apiRevision, webRevision] = args;
    if (!snapshotPath || !scannerRevision || !apiRevision || !webRevision) {
      throw new Error('Snapshot path and all three candidate revisions are required.');
    }
    const snapshot = await readSnapshot(snapshotPath);
    try {
      const result = await promoteWithRollback({
        snapshot,
        candidates: {
          scanner: scannerRevision,
          api: apiRevision,
          web: webRevision,
        },
        promote: (serviceName, revisionName) =>
          setTraffic(serviceName, [{ revisionName, percent: 100 }]),
        restore: setTraffic,
        onRecoveryReport: reportToGitHub,
      });
      process.stdout.write(
        `All service candidates promoted and verified: ${result.promoted.map((entry) => entry.serviceName).join(', ')}.\n`,
      );
    } catch (error) {
      if (error instanceof DeploymentRecoveryError) {
        process.stderr.write(`${error.message}\n`);
        process.exitCode = 1;
        return;
      }
      throw error;
    }
    return;
  }

  if (command === 'recover') {
    const [snapshotPath] = args;
    if (!snapshotPath) throw new Error('Snapshot path is required for recovery.');
    const snapshot = await readSnapshot(snapshotPath);
    const report = await recoverPreReleaseTraffic({
      snapshot,
      restore: setTraffic,
      onRecoveryReport: reportToGitHub,
    });
    if (report.status !== 'FULL_ROLLBACK') process.exitCode = 1;
    return;
  }

  if (command === 'verify') {
    const [scannerRevision, apiRevision, webRevision] = args;
    if (!scannerRevision || !apiRevision || !webRevision) {
      throw new Error('All three candidate revisions are required for verification.');
    }
    await verifyCandidateTraffic({
      candidates: {
        scanner: scannerRevision,
        api: apiRevision,
        web: webRevision,
      },
      describe: describeService,
    });
    process.stdout.write('All promoted candidate traffic allocations verified.\n');
    return;
  }

  throw new Error('Expected command: capture, promote, recover, or verify.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`::error::${errorMessage(error)}\n`);
    process.exitCode = 1;
  });
}
