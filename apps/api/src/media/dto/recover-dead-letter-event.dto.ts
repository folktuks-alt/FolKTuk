import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import type { MediaProcessingEvent } from '../provider-contracts';

export class RecoverDeadLetterEventDto implements MediaProcessingEvent {
  @IsString()
  @MinLength(1)
  @MaxLength(256)
  eventId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  assetId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(1024)
  objectKey!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  generation!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  bucket!: string;

  @IsIn(['OBJECT_FINALIZE'])
  eventType!: 'OBJECT_FINALIZE';
}
