import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class ReviewerGrantQueryDto {
  @IsOptional()
  @IsIn(['ACTIVE', 'REVOKED', 'ALL'])
  status: 'ACTIVE' | 'REVOKED' | 'ALL' = 'ACTIVE';

  @IsOptional()
  @IsIn([
    'INVESTIGATOR',
    'DECISION_MAKER',
    'EVIDENCE_REVIEWER',
    'APPEAL_REVIEWER',
    'LEGAL_PRIVACY_OFFICER',
  ])
  role?: string;

  @IsOptional()
  @Transform(({ value }) => (value === undefined ? 50 : Number(value)))
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;

  @IsOptional()
  @IsString()
  cursor?: string;
}
