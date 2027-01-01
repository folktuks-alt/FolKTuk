import { createRequire } from 'node:module';
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, jest } from '@jest/globals';

type ScannerOutcome = {
  status: 'APPROVED' | 'REJECTED' | 'FAILED';
  reference: string;
};

type ScannerServiceOptions = {
  checkSignatures: () => boolean;
  getSignatureDatabaseDigest: () => string | null;
  checkDaemon: () => Promise<boolean>;
  scanFile: (
    file: string,
    options: { signal: AbortSignal; timeoutMs: number },
  ) => Promise<ScannerOutcome>;
  tempDirectory: string;
  maxConcurrentScans?: number;
};

const sourceDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(sourceDirectory, '../../../..');
const scannerModule = createRequire(import.meta.url)(
  resolve(repositoryRoot, 'services/clamav-scanner/server.js'),
) as {
  createScannerServer: (options: ScannerServiceOptions) => import('node:http').Server;
  createSignatureUpdater: (options: {
    runUpdate: () => Promise<{ code: number | null; timedOut?: boolean }>;
    intervalMs: number;
  }) => {
    isHealthy: () => boolean;
    updateNow: () => Promise<boolean>;
    stop: () => void;
  };
  interpretClamdResult: (result: {
    code: number | null;
    timedOut?: boolean;
    cancelled?: boolean;
  }) => ScannerOutcome;
  MAX_IMAGE_BYTES: number;
  MAX_BASE64_BYTES: number;
};
const openServers: import('node:http').Server[] = [];
const tempDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(openServers.splice(0).map(
    (server) => new Promise<void>((resolveClose) => server.close(() => resolveClose())),
  ));
  await Promise.all(tempDirectories.splice(0).map(
    (directory) => rm(directory, { recursive: true, force: true }),
  ));
  jest.restoreAllMocks();
});

async function startServer(options: Partial<ScannerServiceOptions> = {}) {
  const directory = await mkdtemp(resolve(tmpdir(), 'folktuk-scanner-test-'));
  tempDirectories.push(directory);
  const {
    checkSignatures = () => true,
    checkDaemon = async () => true,
    scanFile = async () => ({ status: 'APPROVED', reference: 'CLAMAV_CLEAN' }),
    maxConcurrentScans,
    getSignatureDatabaseDigest = () => 'a'.repeat(64),
  } = options;
  const server = scannerModule.createScannerServer({
    checkSignatures,
    getSignatureDatabaseDigest,
    checkDaemon,
    scanFile,
    tempDirectory: directory,
    maxConcurrentScans,
  });
  openServers.push(server);
  await new Promise<void>((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolveListen);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Scanner test server did not bind.');
  return { server, directory, url: `http://127.0.0.1:${address.port}` };
}

describe('ClamAV scanner HTTP service', () => {
  it('maps ClamAV exit codes and always fails closed on timeout or cancellation', () => {
    expect(scannerModule.interpretClamdResult({ code: 0 })).toEqual({
      status: 'APPROVED',
      reference: 'CLAMAV_CLEAN',
    });
    expect(scannerModule.interpretClamdResult({ code: 1 })).toEqual({
      status: 'REJECTED',
      reference: 'CLAMAV_INFECTED',
    });
    expect(scannerModule.interpretClamdResult({ code: 0, timedOut: true })).toEqual({
      status: 'FAILED',
      reference: 'SCANNER_TIMEOUT',
    });
    expect(scannerModule.interpretClamdResult({ code: 0, cancelled: true })).toEqual({
      status: 'FAILED',
      reference: 'SCANNER_CANCELLED',
    });
    expect(scannerModule.interpretClamdResult({ code: null })).toEqual({
      status: 'FAILED',
      reference: 'SCANNER_UNAVAILABLE',
    });
  });

  it('does not report signature readiness after a failed update until a later update succeeds', async () => {
    const runUpdate = jest.fn()
      .mockResolvedValueOnce({ code: 1 })
      .mockResolvedValueOnce({ code: 0 });
    const updater = scannerModule.createSignatureUpdater({
      runUpdate,
      intervalMs: 60_000,
    });

    await expect(updater.updateNow()).resolves.toBe(false);
    expect(updater.isHealthy()).toBe(false);
    await expect(updater.updateNow()).resolves.toBe(true);
    expect(updater.isHealthy()).toBe(true);
    expect(runUpdate).toHaveBeenCalledTimes(2);
    updater.stop();
  });

  it('accepts a complete 10 MiB image after Base64 encoding and removes its private temp file', async () => {
    const scanFile = jest.fn(async (file: string) => {
      const metadata = await stat(file);
      if (process.platform !== 'win32') {
        expect(metadata.mode & 0o777).toBe(0o600);
      }
      expect(metadata.size).toBe(scannerModule.MAX_IMAGE_BYTES);
      return { status: 'APPROVED' as const, reference: 'CLAMAV_CLEAN' };
    });
    const { directory, url } = await startServer({ scanFile });
    const bytes = Buffer.alloc(scannerModule.MAX_IMAGE_BYTES, 0x61);
    const response = await fetch(`${url}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bytesBase64: bytes.toString('base64') }),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      status: 'APPROVED',
      reference: 'CLAMAV_CLEAN',
      signatureFresh: true,
      signatureDatabaseDigest: 'a'.repeat(64),
    });
    expect(scanFile).toHaveBeenCalledTimes(1);
    await expect(readdir(directory)).resolves.toEqual([]);
  });

  it('rejects malformed, oversized and non-canonical Base64 requests', async () => {
    const scanFile = jest.fn();
    const { url } = await startServer({ scanFile });
    const invalidJson = await fetch(`${url}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"bytesBase64":',
    });
    const malformed = await fetch(`${url}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"bytesBase64":"%%%="}',
    });
    const nonCanonical = await fetch(`${url}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"bytesBase64":"YQ== ","assetId":"untrusted"}',
    });
    const oversized = await fetch(`${url}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bytesBase64: 'A'.repeat(scannerModule.MAX_BASE64_BYTES + 4),
      }),
    });

    expect(invalidJson.status).toBe(400);
    expect(malformed.status).toBe(400);
    expect(nonCanonical.status).toBe(400);
    expect(oversized.status).toBe(413);
    expect(scanFile).not.toHaveBeenCalled();
  });

  it('does not report healthy when signatures are stale or the daemon is unavailable', async () => {
    const stale = await startServer({ checkSignatures: () => false });
    const staleResponse = await fetch(`${stale.url}/health`);
    expect(staleResponse.status).toBe(503);
    await expect(staleResponse.json()).resolves.toEqual({
      status: 'FAILED',
      signatureFresh: false,
      signatureDatabaseDigest: null,
      daemonReady: false,
    });

    const unavailable = await startServer({ checkDaemon: async () => false });
    const unavailableResponse = await fetch(`${unavailable.url}/health`);
    expect(unavailableResponse.status).toBe(503);
    await expect(unavailableResponse.json()).resolves.toEqual({
      status: 'FAILED',
      signatureFresh: true,
      signatureDatabaseDigest: 'a'.repeat(64),
      daemonReady: false,
    });
  });

  it('refuses to invoke ClamAV when the signature database is stale', async () => {
    const scanFile = jest.fn();
    const { url } = await startServer({
      checkSignatures: () => false,
      scanFile,
    });
    const response = await fetch(`${url}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bytesBase64: Buffer.from('sample').toString('base64') }),
    });

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      status: 'FAILED',
      reference: 'SIGNATURE_NOT_FRESH',
      signatureFresh: false,
      signatureDatabaseDigest: null,
    });
    expect(scanFile).not.toHaveBeenCalled();
  });

  it('returns only the fixed infected result and fails closed on scanner errors', async () => {
    const infected = await startServer({
      scanFile: async () => ({ status: 'REJECTED', reference: 'CLAMAV_INFECTED' }),
    });
    const infectedResponse = await fetch(`${infected.url}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bytesBase64: Buffer.from('sample').toString('base64') }),
    });
    await expect(infectedResponse.json()).resolves.toEqual({
      status: 'REJECTED',
      reference: 'CLAMAV_INFECTED',
      signatureFresh: true,
      signatureDatabaseDigest: 'a'.repeat(64),
    });

    const failed = await startServer({
      scanFile: async () => {
        throw new Error('private scanner diagnostics');
      },
    });
    const failedResponse = await fetch(`${failed.url}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bytesBase64: Buffer.from('sample').toString('base64') }),
    });
    const failedBody = await failedResponse.text();
    expect(failedResponse.status).toBe(200);
    expect(failedBody).not.toContain('private scanner diagnostics');
    expect(failedBody).toContain('"status":"FAILED"');
    await expect(readdir(failed.directory)).resolves.toEqual([]);
  });

  it('bounds concurrent scans and cancels work when the client disconnects', async () => {
    let resolveStarted: (() => void) | undefined;
    const scanStarted = new Promise<void>((resolveStart) => {
      resolveStarted = resolveStart;
    });
    let resolveCancelled: (() => void) | undefined;
    const scanCancelled = new Promise<void>((resolveCancel) => {
      resolveCancelled = resolveCancel;
    });
    const scanFile = jest.fn((_file: string, { signal }: { signal: AbortSignal }) =>
      new Promise<ScannerOutcome>((resolveScan) => {
        resolveStarted?.();
        signal.addEventListener('abort', () => {
          resolveCancelled?.();
          resolveScan({ status: 'FAILED', reference: 'SCANNER_CANCELLED' });
        }, { once: true });
      }));
    const { directory, url } = await startServer({
      scanFile,
      maxConcurrentScans: 1,
    });
    const firstController = new AbortController();
    const firstRequest = fetch(`${url}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bytesBase64: Buffer.from('first').toString('base64') }),
      signal: firstController.signal,
    }).catch(() => undefined);
    await scanStarted;

    const busy = await fetch(`${url}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bytesBase64: Buffer.from('second').toString('base64') }),
    });
    expect(busy.status).toBe(503);
    firstController.abort();
    await firstRequest;
    await scanCancelled;
    await new Promise((resolveCleanup) => setTimeout(resolveCleanup, 50));
    await expect(readdir(directory)).resolves.toEqual([]);
    expect(scanFile).toHaveBeenCalledTimes(1);
  });
});
