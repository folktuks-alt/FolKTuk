import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreatePostDto {
  @IsString()
  @IsNotEmpty({ message: 'Title is required.' })
  title!: string;

  @IsString()
  @IsNotEmpty({ message: 'Content is required.' })
  content!: string;

  @IsOptional()
  @IsBoolean()
  published?: boolean;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Community ID cannot be empty.' })
  @MaxLength(128)
  communityId?: string;
}
