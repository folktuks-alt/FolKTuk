import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { MEDIA_CATEGORIES, MediaCategory } from '../media-category';

export class AttachMediaDto {
  @IsOptional()
  @IsString()
  @MaxLength(128)
  assetId?: string;

  @IsEnum(MEDIA_CATEGORIES)
  category!: MediaCategory;
}
