import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { GoogleAuth } from 'google-auth-library';
import type { MediaMalwareScanner, MediaScanResult } from '../provider-contracts';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const SCAN_REFERENCES = new Set([
  'CLAMAV_CLEAN',
  'CLAMAV_INFECTED',
  'SCANNER_TIMEOUT',
  'SCANNER_CANCELLED',
  'SCANNER_UNAVAILABLE',
  'SCANNER_ERROR',
  'SIGNATURE_NOT_FRESH',
]);
const SIGNATURE_DIGEST_PATTERN = /^[a-f0-9]{64}$/;

type ClamAvScannerOptions = {
  scannerUrl: string;
  audience: string;
  timeoutMs: number;
};

@Injectable()
export class ClamAvMediaScanner implements MediaMalwareScanner {
  private readonly auth: GoogleAuth;

  constructor(
    private readonly options: ClamAvScannerOptions,
    auth?: GoogleAuth,
  ) {
    this.auth = auth ?? new GoogleAuth();
  }

  async scan(input: {
    assetId: string;
    objectKey: string;
    bytes: Buffer;
  }): Promise<MediaScanResult> {
    try {
      if (input.bytes.length === 0 || input.bytes.length > MAX_IMAGE_BYTES) {
        throw new ServiceUnavailableException('Malware scanner is unavailable.');
      }
      const client = await this.auth.getIdTokenClient(this.options.audience);
      const token = await client.getAccessToken();
      const response = await fetch(`${this.options.scannerUrl.replace(/\/$/, '')}/scan`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          bytesBase64: input.bytes.toString('base64'),
        }),
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
      if (!response.ok) {
        throw new ServiceUnavailableException('Scanner request failed.');
      }
      const result: unknown = await response.json();
      if (
        !result ||
        typeof result !== 'object' ||
        Object.keys(result).sort().join(',') !== 'reference,signatureDatabaseDigest,signatureFresh,status' ||
        !('status' in result) ||
        !('reference' in result) ||
        !('signatureFresh' in result) ||
        !('signatureDatabaseDigest' in result) ||
        typeof result.reference !== 'string' ||
        !SCAN_REFERENCES.has(result.reference) ||
        typeof result.signatureFresh !== 'boolean' ||
        (result.signatureFresh
          ? typeof result.signatureDatabaseDigest !== 'string'
            || !SIGNATURE_DIGEST_PATTERN.test(result.signatureDatabaseDigest)
          : result.signatureDatabaseDigest !== null) ||
        (result.status !== 'APPROVED'
          && result.status !== 'REJECTED'
          && result.status !== 'FAILED')
      ) {
        throw new ServiceUnavailableException('Scanner result is inconclusive.');
      }
      if (result.signatureFresh === false) {
        return { status: 'FAILED', reference: 'SIGNATURE_NOT_FRESH' };
      }
      if (
        (result.status === 'APPROVED' && result.reference !== 'CLAMAV_CLEAN') ||
        (result.status === 'REJECTED' && result.reference !== 'CLAMAV_INFECTED')
      ) {
        throw new ServiceUnavailableException('Scanner result is inconsistent.');
      }
      const signatureDatabaseDigest =
        result.signatureFresh === true &&
        typeof result.signatureDatabaseDigest === 'string'
          ? result.signatureDatabaseDigest
          : undefined;
      return {
        status: result.status,
        reference: result.reference,
        signatureDatabaseDigest,
      };
    } catch {
      throw new ServiceUnavailableException('Malware scanner is unavailable.');
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const client = await this.auth.getIdTokenClient(this.options.audience);
      const token = await client.getAccessToken();
      const response = await fetch(
        `${this.options.scannerUrl.replace(/\/$/, '')}/health`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(this.options.timeoutMs),
        },
      );
      if (!response.ok) return false;
      const result: unknown = await response.json();
      return Boolean(
        result &&
        typeof result === 'object' &&
        Object.keys(result).sort().join(',') === 'daemonReady,signatureDatabaseDigest,signatureFresh,status' &&
        'status' in result &&
        result.status === 'APPROVED' &&
        'signatureFresh' in result &&
        result.signatureFresh === true &&
        'signatureDatabaseDigest' in result &&
        typeof result.signatureDatabaseDigest === 'string' &&
        SIGNATURE_DIGEST_PATTERN.test(result.signatureDatabaseDigest) &&
        'daemonReady' in result &&
        result.daemonReady === true,
      );
    } catch {
      return false;
    }
  }
}
