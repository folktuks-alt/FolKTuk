import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { MEDIA_CATEGORIES, MediaCategory } from '../media-category';

export class InitiateMediaUploadDto {
  @IsEnum(MEDIA_CATEGORIES)
  category!: MediaCategory;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  resourceId?: string;

  @IsString()
  @MaxLength(128)
  declaredMimeType!: string;

  @IsInt()
  @Min(1)
  @Max(10 * 1024 * 1024)
  declaredSizeBytes!: number;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  replacementAssetId?: string;
}
