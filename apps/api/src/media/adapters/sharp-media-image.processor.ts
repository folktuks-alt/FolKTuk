import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import type { MediaImageProcessor } from '../provider-contracts';

@Injectable()
export class SharpMediaImageProcessor implements MediaImageProcessor {
  async process(input: {
    assetId: string;
    bytes: Buffer;
  }): Promise<{ bytes: Buffer; sha256: string; contentType: string }> {
    try {
      const metadata = await sharp(input.bytes, { failOn: 'truncated' }).metadata();
      if (
        metadata.format !== 'jpeg'
        && metadata.format !== 'png'
        && metadata.format !== 'webp'
      ) {
        throw new BadRequestException('Unsupported media image format.');
      }
      if (metadata.pages && metadata.pages > 1) {
        throw new BadRequestException('Animated or multi-page images are not supported.');
      }
      if (metadata.width && metadata.width > 8192) {
        throw new BadRequestException('Media image width exceeds the approved limit.');
      }
      if (metadata.height && metadata.height > 8192) {
        throw new BadRequestException('Media image height exceeds the approved limit.');
      }
      if (metadata.width && metadata.height
        && metadata.width * metadata.height > 8192 * 8192) {
        throw new BadRequestException('Media image dimensions exceed the approved limit.');
      }

      let pipeline = sharp(input.bytes, { failOn: 'truncated' }).rotate();
      if (metadata.format === 'png') {
        pipeline = pipeline.png({ compressionLevel: 9, palette: true });
      } else if (metadata.format === 'webp') {
        pipeline = pipeline.webp({ quality: 88, smartSubsample: true });
      } else {
        pipeline = pipeline.jpeg({ quality: 88, chromaSubsampling: '4:2:0', mozjpeg: true });
      }
      const output = await pipeline.toBuffer();
      return {
        bytes: output,
        sha256: createHash('sha256').update(output).digest('hex'),
        contentType: metadata.format === 'jpeg'
          ? 'image/jpeg'
          : `image/${metadata.format}`,
      };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException('Media image could not be safely decoded.');
    }
  }
}
