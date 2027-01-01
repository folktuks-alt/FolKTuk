import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from '@jest/globals';
import sharp from 'sharp';
import { SharpMediaImageProcessor } from './sharp-media-image.processor';

describe('SharpMediaImageProcessor', () => {
  const processor = new SharpMediaImageProcessor();

  it('re-encodes a valid image and removes metadata', async () => {
    const input = await sharp({
      create: {
        width: 12,
        height: 10,
        channels: 3,
        background: { r: 20, g: 40, b: 60 },
      },
    })
      .withMetadata({ exif: { IFD0: { Copyright: 'test' } } })
      .png()
      .toBuffer();

    const result = await processor.process({ assetId: 'asset-1', bytes: input });
    const metadata = await sharp(result.bytes).metadata();
    expect(metadata.width).toBe(12);
    expect(metadata.height).toBe(10);
    expect(metadata.exif).toBeUndefined();
    expect(result.sha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it('rejects malformed image input', async () => {
    await expect(processor.process({
      assetId: 'asset-1',
      bytes: Buffer.from('not an image'),
    })).rejects.toBeInstanceOf(BadRequestException);
  });
});
