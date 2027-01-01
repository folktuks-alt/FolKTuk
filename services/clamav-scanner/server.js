const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_BASE64_BYTES = Math.ceil(MAX_IMAGE_BYTES / 3) * 4;
const MAX_REQUEST_BYTES = MAX_BASE64_BYTES + 512;
const MAX_SIGNATURE_AGE_MS = 24 * 60 * 60 * 1000;
const SCAN_TIMEOUT_MS = 12_000;
const MAX_CONCURRENT_SCANS = 2;
const SIGNATURE_UPDATE_INTERVAL_MS = 4 * 60 * 60 * 1000;
const SIGNATURE_UPDATE_TIMEOUT_MS = 120_000;

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const fail = (code) => {
      if (settled) return;
      settled = true;
      chunks.length = 0;
      reject(new Error(code));
    };

    request.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > MAX_REQUEST_BYTES) {
        fail('request_too_large');
        request.resume();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    request.on('aborted', () => fail('request_aborted'));
    request.on('error', () => fail('request_error'));
  });
}

function signaturesAreFresh(signatureUpdateHealthy = true) {
  if (!signatureUpdateHealthy) return false;
  const mainFiles = ['/var/lib/clamav/main.cvd', '/var/lib/clamav/main.cld'];
  const dailyFiles = ['/var/lib/clamav/daily.cvd', '/var/lib/clamav/daily.cld'];
  const mainFresh = mainFiles.some((file) => {
    try {
      const age = Date.now() - fs.statSync(file).mtimeMs;
      return fs.statSync(file).size > 0 && age >= 0 && age <= MAX_SIGNATURE_AGE_MS;
    } catch {
      return false;
    }
  });
  const dailyFresh = dailyFiles.some((file) => {
    try {
      const age = Date.now() - fs.statSync(file).mtimeMs;
      return age >= 0 && age <= MAX_SIGNATURE_AGE_MS;
    } catch {
      return false;
    }
  });
  return mainFresh && dailyFresh;
}

function signatureDatabaseDigest() {
  const candidates = [
    '/var/lib/clamav/main.cvd',
    '/var/lib/clamav/main.cld',
    '/var/lib/clamav/daily.cvd',
    '/var/lib/clamav/daily.cld',
  ];
  const files = candidates
    .filter((file) => {
      try {
        return fs.statSync(file).isFile() && fs.statSync(file).size > 0;
      } catch {
        return false;
      }
    })
    .sort();
  if (files.length === 0) return null;
  const hash = crypto.createHash('sha256');
  for (const file of files) {
    hash.update(path.basename(file));
    hash.update('\0');
    hash.update(fs.readFileSync(file));
  }
  return hash.digest('hex');
}

function createSignatureUpdater({
  runUpdate = (signal) => runCommand(
    'freshclam',
    ['--stdout'],
    SIGNATURE_UPDATE_TIMEOUT_MS,
    signal,
  ),
  intervalMs = SIGNATURE_UPDATE_INTERVAL_MS,
} = {}) {
  let updateFailed = false;
  let updateInProgress = false;
  let activeUpdateController;
  const updateNow = async () => {
    if (updateInProgress) return false;
    updateInProgress = true;
    activeUpdateController = new AbortController();
    try {
      const result = await runUpdate(activeUpdateController.signal);
      updateFailed = result.code !== 0 || result.timedOut || result.cancelled;
    } catch {
      updateFailed = true;
    } finally {
      updateInProgress = false;
      activeUpdateController = undefined;
    }
    return !updateFailed;
  };
  const timer = setInterval(() => {
    void updateNow();
  }, intervalMs);
  timer.unref();
  return {
    isHealthy: () => !updateFailed,
    updateNow,
    stop: () => {
      clearInterval(timer);
      activeUpdateController?.abort();
    },
  };
}

function runCommand(command, args, timeoutMs, signal) {
  return new Promise((resolve) => {
    let timedOut = false;
    let cancelled = false;
    let settled = false;
    const child = spawn(command, args, { stdio: 'ignore' });
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      resolve({ ...result, timedOut, cancelled });
    };
    const stop = () => {
      if (child.exitCode === null && !child.killed) child.kill('SIGTERM');
    };
    const abort = () => {
      cancelled = true;
      stop();
    };
    const timer = setTimeout(() => {
      timedOut = true;
      stop();
      const forceKillTimer = setTimeout(() => {
        if (child.exitCode === null) child.kill('SIGKILL');
      }, 1000);
      forceKillTimer.unref();
    }, timeoutMs);

    signal?.addEventListener('abort', abort, { once: true });
    child.on('error', () => finish({ code: null }));
    child.on('close', (code) => finish({ code }));
    if (signal?.aborted) abort();
  });
}

async function clamdReady() {
  const result = await runCommand(
    'clamdscan',
    ['--config-file=/etc/clamav/clamd.conf', '--ping=1'],
    1500,
  );
  return result.code === 0;
}

async function runClamdScan(file, { signal, timeoutMs = SCAN_TIMEOUT_MS } = {}) {
  const result = await runCommand(
    'clamdscan',
    ['--no-summary', file],
    timeoutMs,
    signal,
  );
  return interpretClamdResult(result);
}

function interpretClamdResult(result) {
  if (result.cancelled) return { status: 'FAILED', reference: 'SCANNER_CANCELLED' };
  if (result.timedOut) return { status: 'FAILED', reference: 'SCANNER_TIMEOUT' };
  if (result.code === 0) return { status: 'APPROVED', reference: 'CLAMAV_CLEAN' };
  if (result.code === 1) return { status: 'REJECTED', reference: 'CLAMAV_INFECTED' };
  if (result.code === null) return { status: 'FAILED', reference: 'SCANNER_UNAVAILABLE' };
  return { status: 'FAILED', reference: 'SCANNER_ERROR' };
}

function decodeImage(payload) {
  if (
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload) ||
    Object.keys(payload).length !== 1 ||
    typeof payload.bytesBase64 !== 'string' ||
    payload.bytesBase64.length === 0 ||
    payload.bytesBase64.length % 4 !== 0
  ) {
    return null;
  }
  if (payload.bytesBase64.length > MAX_BASE64_BYTES) return 'too_large';
  const paddingStart = payload.bytesBase64.indexOf('=');
  const dataEnd = paddingStart === -1 ? payload.bytesBase64.length : paddingStart;
  const paddingLength = payload.bytesBase64.length - dataEnd;
  if (
    paddingLength > 2 ||
    (paddingLength > 0 && dataEnd < payload.bytesBase64.length - 2)
  ) {
    return null;
  }
  for (let index = 0; index < dataEnd; index += 1) {
    const character = payload.bytesBase64.charCodeAt(index);
    if (
      !(character >= 65 && character <= 90) &&
      !(character >= 97 && character <= 122) &&
      !(character >= 48 && character <= 57) &&
      character !== 43 &&
      character !== 47
    ) {
      return null;
    }
  }
  const bytes = Buffer.from(payload.bytesBase64, 'base64');
  if (bytes.length > MAX_IMAGE_BYTES) return 'too_large';
  if (bytes.length === 0 || bytes.toString('base64') !== payload.bytesBase64) {
    return null;
  }
  return bytes;
}

function sendJson(response, statusCode, payload) {
  if (response.destroyed || response.writableEnded) return;
  response.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Connection': 'close',
  });
  response.end(JSON.stringify(payload));
}

function createScannerServer({
  checkSignatures = signaturesAreFresh,
  getSignatureDatabaseDigest = signatureDatabaseDigest,
  checkDaemon = clamdReady,
  scanFile = runClamdScan,
  tempDirectory = os.tmpdir(),
  maxConcurrentScans = MAX_CONCURRENT_SCANS,
} = {}) {
  let activeScans = 0;
  const activeControllers = new Set();

  const server = http.createServer(async (request, response) => {
    if (request.method === 'GET' && request.url === '/health') {
      let signatureFresh = false;
      let daemonReady = false;
      let signatureDatabaseDigest = null;
      try {
        signatureDatabaseDigest = checkSignatures()
          ? getSignatureDatabaseDigest()
          : null;
        signatureFresh = Boolean(signatureDatabaseDigest);
        daemonReady = signatureFresh && await checkDaemon();
      } catch {
        daemonReady = false;
      }
      const ready = signatureFresh && daemonReady;
      sendJson(response, ready ? 200 : 503, {
        status: ready ? 'APPROVED' : 'FAILED',
        signatureFresh,
        signatureDatabaseDigest,
        daemonReady,
      });
      return;
    }

    if (request.method !== 'POST' || request.url !== '/scan') {
      sendJson(response, 404, { status: 'FAILED' });
      return;
    }

    if (activeScans >= maxConcurrentScans) {
      request.resume();
      sendJson(response, 503, {
        status: 'FAILED',
        reference: 'SCANNER_BUSY',
        signatureFresh: false,
        signatureDatabaseDigest: null,
      });
      return;
    }
    activeScans += 1;
    const controller = new AbortController();
    activeControllers.add(controller);
    const abortOnDisconnect = () => {
      if (!response.writableEnded) controller.abort();
    };
    request.once('aborted', abortOnDisconnect);
    response.once('close', abortOnDisconnect);

    try {
      const declaredLength = Number(request.headers['content-length']);
      if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BYTES) {
        request.resume();
        sendJson(response, 413, {
          status: 'FAILED',
          reference: 'REQUEST_TOO_LARGE',
          signatureFresh: false,
          signatureDatabaseDigest: null,
        });
        return;
      }

      let body;
      try {
        body = await readBody(request);
      } catch (error) {
        if (error.message === 'request_too_large') {
          sendJson(response, 413, {
            status: 'FAILED',
            reference: 'REQUEST_TOO_LARGE',
            signatureFresh: false,
            signatureDatabaseDigest: null,
          });
        }
        return;
      }
      if (controller.signal.aborted) return;

      let payload;
      try {
        payload = JSON.parse(body.toString('utf8'));
      } catch {
        sendJson(response, 400, { status: 'FAILED', reference: 'INVALID_REQUEST' });
        return;
      }
      const bytes = decodeImage(payload);
      if (bytes === 'too_large') {
        sendJson(response, 413, {
          status: 'FAILED',
          reference: 'REQUEST_TOO_LARGE',
          signatureFresh: false,
        });
        return;
      }
      if (!bytes) {
        sendJson(response, 400, { status: 'FAILED', reference: 'INVALID_REQUEST' });
        return;
      }

      let signatureFresh = false;
      let signatureDatabaseDigest = null;
      try {
        signatureDatabaseDigest = checkSignatures()
          ? getSignatureDatabaseDigest()
          : null;
        signatureFresh = Boolean(signatureDatabaseDigest);
      } catch {
        signatureFresh = false;
      }
      if (!signatureFresh) {
        sendJson(response, 503, {
          status: 'FAILED',
          reference: 'SIGNATURE_NOT_FRESH',
          signatureFresh: false,
          signatureDatabaseDigest: null,
        });
        return;
      }

      const directory = await fs.promises.mkdtemp(
        path.join(tempDirectory, 'folktuk-scan-'),
      );
      let scanResponse;
      try {
        await fs.promises.chmod(directory, 0o700);
        const file = path.join(directory, 'content.bin');
        const handle = await fs.promises.open(file, 'wx', 0o600);
        try {
          await handle.writeFile(bytes);
        } finally {
          await handle.close();
        }
        if (controller.signal.aborted) return;

        let result;
        try {
          result = await scanFile(file, {
            signal: controller.signal,
            timeoutMs: SCAN_TIMEOUT_MS,
          });
        } catch {
          result = { status: 'FAILED', reference: 'SCANNER_ERROR' };
        }
        const allowed = new Set(['CLAMAV_CLEAN', 'CLAMAV_INFECTED']);
        const reference = allowed.has(result?.reference)
          ? result.reference
          : result?.reference === 'SCANNER_TIMEOUT'
            ? 'SCANNER_TIMEOUT'
            : result?.reference === 'SCANNER_CANCELLED'
              ? 'SCANNER_CANCELLED'
              : 'SCANNER_UNAVAILABLE';
        const status = result?.status === 'APPROVED' && reference === 'CLAMAV_CLEAN'
          ? 'APPROVED'
          : result?.status === 'REJECTED' && reference === 'CLAMAV_INFECTED'
            ? 'REJECTED'
            : 'FAILED';
        scanResponse = {
          status,
          reference,
          signatureFresh: true,
          signatureDatabaseDigest,
        };
      } finally {
        await fs.promises.rm(directory, { recursive: true, force: true });
      }
      sendJson(response, 200, scanResponse);
    } catch {
      sendJson(response, 503, {
        status: 'FAILED',
        reference: 'SCANNER_UNAVAILABLE',
        signatureFresh: false,
        signatureDatabaseDigest: null,
      });
    } finally {
      activeScans -= 1;
      activeControllers.delete(controller);
      request.removeListener('aborted', abortOnDisconnect);
      response.removeListener('close', abortOnDisconnect);
    }
  });

  server.headersTimeout = 10_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;
  server.maxRequestsPerSocket = 20;
  server.maxConnections = maxConcurrentScans + 4;
  server.stop = () => {
    server.close();
    for (const controller of activeControllers) controller.abort();
    server.closeAllConnections();
  };
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 8080);
  const signatureUpdater = createSignatureUpdater();
  const server = createScannerServer({
    checkSignatures: () => signaturesAreFresh(signatureUpdater.isHealthy()),
    tempDirectory: process.env.SCANNER_TEMP_DIR ?? os.tmpdir(),
  });
  const stop = () => {
    signatureUpdater.stop();
    server.stop();
  };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  server.listen(port, '0.0.0.0', () => {
    process.stdout.write(`ClamAV scanner listening on port ${port}\n`);
  });
}

module.exports = {
  createScannerServer,
  createSignatureUpdater,
  interpretClamdResult,
  signatureDatabaseDigest,
  MAX_IMAGE_BYTES,
  MAX_BASE64_BYTES,
  MAX_REQUEST_BYTES,
};
