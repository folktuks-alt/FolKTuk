import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DeploymentRecoveryError,
  StagingServiceNotFoundError,
  STAGING_SERVICES,
  capturePreReleaseSnapshot,
  cleanupPrivateFirstDeploymentAccess,
  promoteWithRollback,
  recoverPreReleaseTraffic,
  serviceExistsInSnapshot,
  serializeTrafficAllocation,
  sameTrafficAllocation,
  validateTrafficSnapshot,
  verifyCandidateTraffic,
} from './staging-deployment-recovery.mjs';

const serviceRevisions = {
  scanner: ['scanner-old-001', 'scanner-old-002'],
  api: ['api-old-001'],
  web: ['web-old-001', 'web-old-002'],
};

function baselineSnapshot() {
  const services = {};
  for (const service of STAGING_SERVICES) {
    const revisions = serviceRevisions[service.key];
    services[service.key] = {
      serviceName: service.name,
      exists: true,
      allocation: revisions.length === 1
        ? [{ revisionName: revisions[0], percent: 100 }]
        : [
            { revisionName: revisions[0], percent: 65 },
            { revisionName: revisions[1], percent: 35 },
          ],
    };
  }
  return {
    version: 1,
    capturedAt: '2026-01-01T00:00:00.000Z',
    services,
  };
}

function candidates() {
  return { scanner: 'scanner-new-001', api: 'api-new-001', web: 'web-new-001' };
}

function copyAllocation(allocation) {
  return allocation.map((entry) => ({ ...entry }));
}

test('captures and validates all service traffic, ignoring only zero-percent tag routes', async () => {
  const described = new Map(
    STAGING_SERVICES.map((service) => [
      service.name,
      {
        status: {
          traffic: [
            { revisionName: `${service.key}-old-001`, percent: 65 },
            { revisionName: `${service.key}-old-002`, percent: 35 },
            { revisionName: `${service.key}-candidate`, percent: 0, tag: 'candidate' },
          ],
        },
      },
    ]),
  );
  const snapshot = await capturePreReleaseSnapshot({
    describeService: async (name) => described.get(name),
    capturedAt: '2026-01-01T00:00:00.000Z',
  });

  assert.equal(Object.keys(snapshot.services).length, 3);
  assert.deepEqual(snapshot.services.scanner.allocation, [
    { revisionName: 'scanner-old-001', percent: 65 },
    { revisionName: 'scanner-old-002', percent: 35 },
  ]);
  assert.equal(
    serializeTrafficAllocation(snapshot.services.scanner.allocation),
    'scanner-old-001=65,scanner-old-002=35',
  );
  assert.doesNotThrow(() => validateTrafficSnapshot(snapshot));
});

test('captures absent Cloud Run services as valid first-deployment baselines', async () => {
  const snapshot = await capturePreReleaseSnapshot({
    describeService: async (name) => {
      if (name === STAGING_SERVICES[0].name) {
        throw new StagingServiceNotFoundError(name);
      }
      return { status: { traffic: [{ revisionName: 'old-revision', percent: 100 }] } };
    },
    capturedAt: '2026-01-01T00:00:00.000Z',
  });

  assert.equal(snapshot.services.scanner.exists, false);
  assert.equal(snapshot.services.scanner.allocation, null);
  assert.equal(serviceExistsInSnapshot(snapshot, 'scanner'), false);
  assert.equal(serviceExistsInSnapshot(snapshot, 'api'), true);
  assert.equal(snapshot.services.api.exists, true);
  assert.equal(snapshot.services.web.exists, true);
  assert.doesNotThrow(() => validateTrafficSnapshot(snapshot));
});

test('captures an existing unready service with no traffic as a distinct baseline', async () => {
  const snapshot = await capturePreReleaseSnapshot({
    describeService: async (name) => {
      if (name === STAGING_SERVICES[0].name) {
        return {
          status: {
            latestCreatedRevisionName: 'scanner-failed-001',
            conditions: [{ type: 'Ready', status: 'False' }],
          },
        };
      }
      return {
        status: { traffic: [{ revisionName: 'ready-revision', percent: 100 }] },
      };
    },
    capturedAt: '2026-01-01T00:00:00.000Z',
  });

  assert.equal(snapshot.services.scanner.exists, true);
  assert.equal(snapshot.services.scanner.trafficState, 'NO_TRAFFIC');
  assert.equal(snapshot.services.scanner.allocation, null);
  assert.equal(serviceExistsInSnapshot(snapshot, 'scanner'), true);
  assert.doesNotThrow(() => validateTrafficSnapshot(snapshot));
});

test('fails closed when a no-traffic service is not explicitly unready', async () => {
  await assert.rejects(
    capturePreReleaseSnapshot({
      describeService: async (name) => ({
        status: name === STAGING_SERVICES[0].name
          ? {
              latestCreatedRevisionName: 'scanner-ready-001',
              latestReadyRevisionName: 'scanner-ready-001',
              conditions: [{ type: 'Ready', status: 'True' }],
            }
          : { traffic: [{ revisionName: 'ready-revision', percent: 100 }] },
      }),
    }),
    /has no usable pre-release traffic state/,
  );
});

test('fails closed when any service is missing or has unusable baseline traffic', async () => {
  await assert.rejects(
    capturePreReleaseSnapshot({
      describeService: async (name) => {
        if (name === STAGING_SERVICES[1].name) throw new Error('not found');
        return { status: { traffic: [{ revisionName: 'old-revision', percent: 100 }] } };
      },
    }),
    /Could not capture pre-release traffic for folktuk-api-staging: not found/,
  );

  await assert.rejects(
    capturePreReleaseSnapshot({
      describeService: async () => ({
        status: { traffic: [{ revisionName: 'old-revision', percent: 60 }] },
      }),
    }),
    /must total 100 percent/,
  );
});

test('rejects incomplete snapshots before attempting any promotion', async () => {
  const invalid = baselineSnapshot();
  delete invalid.services.web;
  let promotionCalls = 0;

  await assert.rejects(
    promoteWithRollback({
      snapshot: invalid,
      candidates: candidates(),
      promote: async () => {
        promotionCalls += 1;
        return [];
      },
      restore: async () => [],
    }),
    /does not contain every affected service/,
  );
  assert.equal(promotionCalls, 0);
});

test('each promotion-stage failure restores every attempted service and preserves split allocations', async () => {
  const snapshot = baselineSnapshot();
  for (const failedStage of STAGING_SERVICES) {
    const promotions = [];
    const restorations = [];
    const current = new Map(
      STAGING_SERVICES.map((service) => [
        service.name,
        copyAllocation(snapshot.services[service.key].allocation),
      ]),
    );
    const originalError = new Error(`${failedStage.key} promotion command failed`);

    await assert.rejects(
      promoteWithRollback({
        snapshot,
        candidates: candidates(),
        promote: async (serviceName, revisionName) => {
          promotions.push(serviceName);
          const allocation = [{ revisionName, percent: 100 }];
          current.set(serviceName, allocation);
          if (serviceName === failedStage.name) throw originalError;
          return allocation;
        },
        restore: async (serviceName, allocation) => {
          restorations.push(serviceName);
          current.set(serviceName, copyAllocation(allocation));
          return copyAllocation(current.get(serviceName));
        },
      }),
      (error) => {
        assert.ok(error instanceof DeploymentRecoveryError);
        assert.match(error.message, new RegExp(`${failedStage.key} promotion command failed`));
        assert.equal(error.report.originalDeploymentError, originalError.message);
        assert.equal(error.report.status, 'FULL_ROLLBACK');
        return true;
      },
    );

    const attempted = STAGING_SERVICES
      .slice(0, STAGING_SERVICES.indexOf(failedStage) + 1)
      .map(({ name }) => name);
    assert.deepEqual(promotions, attempted);
    assert.deepEqual(restorations, attempted.slice().reverse());
    for (const service of STAGING_SERVICES) {
      assert.ok(sameTrafficAllocation(
        current.get(service.name),
        snapshot.services[service.key].allocation,
      ));
    }
  }
});

test('does not claim rollback when a promoted service had no previous baseline', async () => {
  const snapshot = baselineSnapshot();
  snapshot.services.scanner = {
    serviceName: STAGING_SERVICES[0].name,
    exists: false,
    allocation: null,
  };
  const restorations = [];

  await assert.rejects(
    promoteWithRollback({
      snapshot,
      candidates: candidates(),
      promote: async (serviceName, revisionName) => {
        if (serviceName === STAGING_SERVICES[1].name) {
          throw new Error('api promotion failed');
        }
        return [{ revisionName, percent: 100 }];
      },
      restore: async (serviceName, allocation) => {
        restorations.push(serviceName);
        return copyAllocation(allocation);
      },
    }),
    (error) => {
      assert.ok(error instanceof DeploymentRecoveryError);
      assert.equal(error.report.status, 'PARTIAL_ROLLBACK');
      assert.equal(
        error.report.services.find(({ key }) => key === 'scanner').rollbackOutcome,
        'FAILED',
      );
      return true;
    },
  );

  assert.deepEqual(restorations, [STAGING_SERVICES[1].name]);
});

test('does not claim restoration when an absent-baseline service remains deployed', async () => {
  const snapshot = baselineSnapshot();
  snapshot.services.scanner = {
    serviceName: STAGING_SERVICES[0].name,
    exists: false,
    allocation: null,
  };
  const restorations = [];
  const report = await recoverPreReleaseTraffic({
    snapshot,
    describeService: async () => ({ status: { traffic: [] } }),
    restore: async (serviceName, allocation) => {
      restorations.push(serviceName);
      return copyAllocation(allocation);
    },
  });

  assert.equal(report.status, 'PARTIAL_ROLLBACK');
  assert.equal(
    report.services.find(({ key }) => key === 'scanner').rollbackOutcome,
    'FAILED',
  );
  assert.deepEqual(restorations, [
    STAGING_SERVICES[2].name,
    STAGING_SERVICES[1].name,
  ]);
});

test('confirms an existing no-traffic baseline without attempting traffic mutation', async () => {
  const snapshot = baselineSnapshot();
  snapshot.services.scanner = {
    serviceName: STAGING_SERVICES[0].name,
    exists: true,
    trafficState: 'NO_TRAFFIC',
    allocation: null,
  };
  const restorations = [];
  const report = await recoverPreReleaseTraffic({
    snapshot,
    describeService: async (serviceName) => (
      serviceName === STAGING_SERVICES[0].name
        ? {
            status: {
              latestCreatedRevisionName: 'candidate',
              latestReadyRevisionName: 'candidate',
              conditions: [{ type: 'Ready', status: 'True' }],
              traffic: [{ revisionName: 'candidate', percent: 0, tag: 'candidate' }],
            },
          }
        : {}
    ),
    restore: async (serviceName, allocation) => {
      restorations.push(serviceName);
      return copyAllocation(allocation);
    },
  });

  assert.equal(report.status, 'FULL_ROLLBACK');
  assert.equal(
    report.services.find(({ key }) => key === 'scanner').rollbackOutcome,
    'NOT_REQUIRED',
  );
  assert.deepEqual(restorations, [
    STAGING_SERVICES[2].name,
    STAGING_SERVICES[1].name,
  ]);
});

test('reports incomplete rollback if promotion adds traffic to a no-traffic baseline', async () => {
  const snapshot = baselineSnapshot();
  snapshot.services.scanner = {
    serviceName: STAGING_SERVICES[0].name,
    exists: true,
    trafficState: 'NO_TRAFFIC',
    allocation: null,
  };
  let scannerTraffic = [];
  const restorations = [];

  await assert.rejects(
    promoteWithRollback({
      snapshot,
      candidates: candidates(),
      promote: async (serviceName, revisionName) => {
        if (serviceName === STAGING_SERVICES[1].name) {
          throw new Error('api promotion failed');
        }
        scannerTraffic = [{ revisionName, percent: 100 }];
        return copyAllocation(scannerTraffic);
      },
      describeService: async (serviceName) => ({
        status: {
          traffic: serviceName === STAGING_SERVICES[0].name
            ? scannerTraffic
            : snapshot.services.api.allocation,
        },
      }),
      restore: async (serviceName, allocation) => {
        restorations.push(serviceName);
        return copyAllocation(allocation);
      },
    }),
    (error) => {
      assert.ok(error instanceof DeploymentRecoveryError);
      assert.equal(error.report.status, 'PARTIAL_ROLLBACK');
      assert.equal(
        error.report.services.find(({ key }) => key === 'scanner').rollbackOutcome,
        'FAILED',
      );
      return true;
    },
  );

  assert.deepEqual(restorations, [STAGING_SERVICES[1].name]);
});

test('cleans only temporary invoker bindings from newly created API and Web services', async () => {
  const snapshot = baselineSnapshot();
  snapshot.services.api = {
    serviceName: STAGING_SERVICES[1].name,
    exists: false,
    allocation: null,
  };
  snapshot.services.web = {
    serviceName: STAGING_SERVICES[2].name,
    exists: false,
    allocation: null,
  };
  const removed = [];
  const report = await cleanupPrivateFirstDeploymentAccess({
    snapshot,
    describeService: async () => ({}),
    getIamPolicy: async (serviceName) => ({
      bindings: [
        {
          role: 'roles/run.invoker',
          members: serviceName === STAGING_SERVICES[1].name
            ? [
                'allUsers',
                'serviceAccount:folktuk-staging-deployer@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com',
              ]
            : [
                'serviceAccount:folktuk-staging-deployer@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com',
              ],
        },
      ],
    }),
    removeInvokerBinding: async (serviceName, member) => {
      removed.push({ serviceName, member });
    },
  });

  assert.equal(report.errors.length, 0);
  assert.equal(report.removedBindings.length, 3);
  assert.deepEqual(removed, report.removedBindings);
  assert.ok(removed.every(({ serviceName }) =>
    [STAGING_SERVICES[1].name, STAGING_SERVICES[2].name].includes(serviceName)));
});

test('continues restoring other services after each service-specific rollback failure', async () => {
  const snapshot = baselineSnapshot();
  for (const failedRestore of STAGING_SERVICES) {
    const restorations = [];
    const report = [];
    await assert.rejects(
      promoteWithRollback({
        snapshot,
        candidates: candidates(),
        promote: async (serviceName, revisionName) => {
          if (serviceName === STAGING_SERVICES[2].name) {
            throw new Error('web promotion failed');
          }
          return [{ revisionName, percent: 100 }];
        },
        restore: async (serviceName, allocation) => {
          restorations.push(serviceName);
          if (serviceName === failedRestore.name) {
            throw new Error(`${failedRestore.key} restoration failed`);
          }
          return copyAllocation(allocation);
        },
        onRecoveryReport: async (value) => report.push(value),
      }),
      (error) => {
        assert.ok(error instanceof DeploymentRecoveryError);
        assert.equal(error.report.status, 'PARTIAL_ROLLBACK');
        assert.match(error.message, /web promotion failed/);
        return true;
      },
    );
    assert.deepEqual(restorations, STAGING_SERVICES.map(({ name }) => name).reverse());
    assert.equal(report.length, 1);
    assert.equal(
      report[0].services.find((service) => service.key === failedRestore.key).rollbackOutcome,
      'FAILED',
    );
  }
});

test('reports multiple rollback failures and never sends candidate revisions during recovery', async () => {
  const snapshot = baselineSnapshot();
  const restoreTargets = [];
  let captured;
  await assert.rejects(
    promoteWithRollback({
      snapshot,
      candidates: candidates(),
      promote: async (serviceName, revisionName) => {
        if (serviceName === STAGING_SERVICES[2].name) throw new Error('web promotion failed');
        return [{ revisionName, percent: 100 }];
      },
      restore: async (serviceName, allocation) => {
        restoreTargets.push({ serviceName, allocation: copyAllocation(allocation) });
        if (
          serviceName === STAGING_SERVICES[0].name ||
          serviceName === STAGING_SERVICES[2].name
        ) {
          throw new Error(`${serviceName} could not be restored`);
        }
        return copyAllocation(allocation);
      },
      onRecoveryReport: async (report) => {
        captured = report;
      },
    }),
    (error) => {
      assert.equal(error.report.status, 'PARTIAL_ROLLBACK');
      assert.match(error.message, /web promotion failed/);
      return true;
    },
  );

  assert.equal(restoreTargets.length, 3);
  for (const target of restoreTargets) {
    assert.deepEqual(
      target.allocation,
      snapshot.services[STAGING_SERVICES.find(({ name }) => name === target.serviceName).key]
        .allocation,
    );
    assert.ok(target.allocation.every(({ revisionName }) => !revisionName.includes('new')));
  }
  assert.equal(captured.services.filter(({ rollbackOutcome }) => rollbackOutcome === 'FAILED').length, 2);
});

test('workflow-level recovery retries every baseline restore and continues after failures', async () => {
  const snapshot = baselineSnapshot();
  const attempts = [];
  const report = await recoverPreReleaseTraffic({
    snapshot,
    restore: async (serviceName, allocation) => {
      attempts.push(serviceName);
      if (serviceName === STAGING_SERVICES[1].name) {
        throw new Error('API traffic restore failed');
      }
      return copyAllocation(allocation);
    },
  });

  assert.deepEqual(attempts, STAGING_SERVICES.map(({ name }) => name).reverse());
  assert.equal(report.status, 'PARTIAL_ROLLBACK');
  assert.equal(report.services.length, 3);
  assert.equal(
    report.services.find(({ key }) => key === 'api').rollbackOutcome,
    'FAILED',
  );
});

test('candidate traffic verification rejects any service not serving its exact revision', async () => {
  const expectedCandidates = candidates();
  await assert.rejects(
    verifyCandidateTraffic({
      candidates: expectedCandidates,
      describe: async (serviceName) => ({
        status: {
          traffic: [{
            revisionName: serviceName === STAGING_SERVICES[1].name
              ? 'api-old-001'
              : expectedCandidates[
                  STAGING_SERVICES.find(({ name }) => name === serviceName).key
                ],
            percent: 100,
          }],
        },
      }),
    }),
    /folktuk-api-staging is not serving its verified candidate revision/,
  );
});
