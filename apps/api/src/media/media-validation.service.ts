import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import type { MediaValidationProvider, MediaValidationResult } from './provider-contracts';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

@Injectable()
export class MediaValidationService implements MediaValidationProvider {
  async validate(input: {
    bytes: Buffer;
    declaredMimeType: string;
    declaredSizeBytes?: number;
  }): Promise<MediaValidationResult> {
    if (input.bytes.length > 10 * 1024 * 1024) {
      throw new BadRequestException('Media file exceeds the approved size limit.');
    }
    if (
      input.declaredSizeBytes !== undefined
      && input.declaredSizeBytes !== input.bytes.length
    ) {
      throw new BadRequestException('Media file size does not match its declaration.');
    }
    if (!ALLOWED_MIME_TYPES.has(input.declaredMimeType)) {
      throw new BadRequestException('Unsupported media type.');
    }

    const detected = this.detectMime(input.bytes);
    if (!detected || detected !== input.declaredMimeType) {
      throw new BadRequestException('Media file type does not match its declaration.');
    }

    const dimensions = await this.decodeDimensions(input.bytes, detected);
    if (
      !dimensions ||
      dimensions.width > 8192 ||
      dimensions.height > 8192 ||
      dimensions.width * dimensions.height > 8192 * 8192
    ) {
      throw new BadRequestException('Media image dimensions exceed the approved limit.');
    }

    return {
      detectedMimeType: detected,
      sizeBytes: input.bytes.length,
      width: dimensions.width,
      height: dimensions.height,
      sha256: createHash('sha256').update(input.bytes).digest('hex'),
    };
  }

  private detectMime(bytes: Buffer): string | null {
    if (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    ) return 'image/jpeg';
    if (
      bytes.length >= 8 &&
      bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    ) return 'image/png';
    if (
      bytes.length >= 12 &&
      bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
      bytes.subarray(8, 12).toString('ascii') === 'WEBP'
    ) return 'image/webp';
    return null;
  }

  private async decodeDimensions(bytes: Buffer, mime: string): Promise<{ width: number; height: number } | null> {
    try {
      await sharp(bytes, { failOn: 'truncated' }).toBuffer();
      const metadata = await sharp(bytes, { failOn: 'truncated' }).metadata();
      const format = metadata.format === 'jpeg'
        ? 'image/jpeg'
        : metadata.format === 'png'
          ? 'image/png'
          : metadata.format === 'webp'
            ? 'image/webp'
            : null;
      if (format !== mime || (metadata.pages && metadata.pages > 1)) {
        return null;
      }
      if (
        typeof metadata.width === 'number'
        && typeof metadata.height === 'number'
      ) {
        return { width: metadata.width, height: metadata.height };
      }
    } catch {}
    return null;
  }
}
