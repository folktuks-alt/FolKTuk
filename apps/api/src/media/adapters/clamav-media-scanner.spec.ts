import { describe, expect, it, jest } from '@jest/globals';
import { ClamAvMediaScanner } from './clamav-media-scanner';

describe('ClamAvMediaScanner', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('requires fresh signatures for approval', async () => {
    const auth = {
      getIdTokenClient: jest.fn().mockResolvedValue({
        getAccessToken: jest.fn().mockResolvedValue('token'),
      }),
    };
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({
        status: 'APPROVED',
        reference: 'CLAMAV_CLEAN',
        signatureFresh: true,
        signatureDatabaseDigest: 'a'.repeat(64),
      }), { status: 200 }),
    );
    const scanner = new ClamAvMediaScanner({
      scannerUrl: 'https://scanner.example.test',
      audience: 'scanner',
      timeoutMs: 1000,
    }, auth as never);

    await expect(scanner.scan({
      assetId: 'asset-1',
      objectKey: 'quarantine/key',
      bytes: Buffer.from('test'),
    })).resolves.toEqual({
      status: 'APPROVED',
      reference: 'CLAMAV_CLEAN',
      signatureDatabaseDigest: 'a'.repeat(64),
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://scanner.example.test/scan',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer token',
        }),
      }),
    );
    const request = fetchMock.mock.calls[0]?.[1];
    expect(JSON.parse(String(request?.body))).toEqual({
      bytesBase64: Buffer.from('test').toString('base64'),
    });
  });

  it('reports scanner health without approving an unavailable scanner', async () => {
    const auth = {
      getIdTokenClient: jest.fn().mockResolvedValue({
        getAccessToken: jest.fn().mockResolvedValue('token'),
      }),
    };
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('', { status: 503 }),
    );
    const scanner = new ClamAvMediaScanner({
      scannerUrl: 'https://scanner.example.test',
      audience: 'scanner',
      timeoutMs: 1000,
    }, auth as never);

    await expect(scanner.healthCheck()).resolves.toBe(false);
  });

  it('requires both fresh signatures and a ready daemon in the health contract', async () => {
    const auth = {
      getIdTokenClient: jest.fn().mockResolvedValue({
        getAccessToken: jest.fn().mockResolvedValue('token'),
      }),
    };
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({
        status: 'APPROVED',
        signatureFresh: true,
        signatureDatabaseDigest: 'a'.repeat(64),
        daemonReady: true,
      }), { status: 200 }),
    );
    const scanner = new ClamAvMediaScanner({
      scannerUrl: 'https://scanner.example.test',
      audience: 'scanner',
      timeoutMs: 1000,
    }, auth as never);

    await expect(scanner.healthCheck()).resolves.toBe(true);
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      status: 'APPROVED',
      signatureFresh: true,
      signatureDatabaseDigest: 'a'.repeat(64),
      daemonReady: false,
    }), { status: 200 }));
    await expect(scanner.healthCheck()).resolves.toBe(false);
  });

  it('fails closed when signatures are stale', async () => {
    const auth = {
      getIdTokenClient: jest.fn().mockResolvedValue({
        getAccessToken: jest.fn().mockResolvedValue('token'),
      }),
    };
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({
        status: 'APPROVED',
        reference: 'SIGNATURE_NOT_FRESH',
        signatureFresh: false,
        signatureDatabaseDigest: null,
      }), { status: 200 }),
    );
    const scanner = new ClamAvMediaScanner({
      scannerUrl: 'https://scanner.example.test',
      audience: 'scanner',
      timeoutMs: 1000,
    }, auth as never);

    await expect(scanner.scan({
      assetId: 'asset-1',
      objectKey: 'quarantine/key',
      bytes: Buffer.from('test'),
    })).resolves.toEqual({
      status: 'FAILED',
      reference: 'SIGNATURE_NOT_FRESH',
    });
  });

  it('rejects inconsistent or unknown scanner response contracts', async () => {
    const auth = {
      getIdTokenClient: jest.fn().mockResolvedValue({
        getAccessToken: jest.fn().mockResolvedValue('token'),
      }),
    };
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    const scanner = new ClamAvMediaScanner({
      scannerUrl: 'https://scanner.example.test',
      audience: 'scanner',
      timeoutMs: 1000,
    }, auth as never);

    for (const result of [
      { status: 'APPROVED', reference: 'CLAMAV_INFECTED', signatureFresh: true },
      { status: 'APPROVED', reference: 'private-path', signatureFresh: true },
      { status: 'FAILED', reference: 'SCANNER_ERROR', signatureFresh: 'true' },
      { status: 'APPROVED', reference: 'CLAMAV_CLEAN', signatureFresh: true, path: '/tmp/x' },
    ]) {
      fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(result), { status: 200 }));
      await expect(scanner.scan({
        assetId: 'asset-1',
        objectKey: 'quarantine/key',
        bytes: Buffer.from('test'),
      })).rejects.toThrow('Malware scanner is unavailable.');
    }
  });
});
