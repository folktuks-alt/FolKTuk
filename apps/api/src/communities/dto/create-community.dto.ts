import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { CommunityVisibility } from '@prisma/client';

export class CreateCommunityDto {
  @IsString()
  @IsNotEmpty({ message: 'Name is required.' })
  name!: string;

  @IsString()
  @IsNotEmpty({ message: 'Slug is required.' })
  slug!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString({ each: true })
  topics?: string[];

  @IsOptional()
  @IsEnum(CommunityVisibility)
  visibility?: CommunityVisibility;
}
