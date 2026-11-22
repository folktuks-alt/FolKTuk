import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RecoveryReviewDecisionDto {
  @IsIn(['approve', 'deny'])
  decision!: 'approve' | 'deny';

  @IsString()
  @MinLength(12)
  @MaxLength(500)
  @Matches(/\S/)
  reason!: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  checks!: string[];

  @IsOptional()
  @IsBoolean()
  resetMfa?: boolean;
}
