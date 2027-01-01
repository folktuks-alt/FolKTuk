import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from '@jest/globals';
import sharp from 'sharp';
import { MediaValidationService } from './media-validation.service';

async function pngBytes(width = 1, height = 1): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 20, g: 40, b: 60 },
    },
  }).png().toBuffer();
}

describe('MediaValidationService', () => {
  const service = new MediaValidationService();

  it('accepts a matching PNG signature and approved dimensions', async () => {
    const bytes = await pngBytes(64, 64);
    const result = await service.validate({
      bytes,
      declaredMimeType: 'image/png',
      declaredSizeBytes: bytes.length,
    });
    expect(result.detectedMimeType).toBe('image/png');
    expect(result.width).toBe(64);
    expect(result.height).toBe(64);
  });

  it('rejects MIME mismatch', async () => {
    const bytes = await pngBytes();
    await expect(service.validate({
      bytes,
      declaredMimeType: 'image/jpeg',
    })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects unsupported signatures', async () => {
    await expect(service.validate({
      bytes: Buffer.from('not an image'),
      declaredMimeType: 'image/png',
    })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects truncated images', async () => {
    const bytes = await pngBytes();
    await expect(service.validate({
      bytes: bytes.subarray(0, 20),
      declaredMimeType: 'image/png',
      declaredSizeBytes: 20,
    })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects dimensions above the approved limit', async () => {
    const bytes = await pngBytes(8193, 1);
    await expect(service.validate({
      bytes,
      declaredMimeType: 'image/png',
    })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects files above the approved size limit', async () => {
    await expect(service.validate({
      bytes: Buffer.alloc(10 * 1024 * 1024 + 1),
      declaredMimeType: 'image/png',
    })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a size declaration that does not match the actual file', async () => {
    const bytes = await pngBytes();
    await expect(service.validate({
      bytes,
      declaredMimeType: 'image/png',
      declaredSizeBytes: bytes.length + 1,
    })).rejects.toBeInstanceOf(BadRequestException);
  });
});
