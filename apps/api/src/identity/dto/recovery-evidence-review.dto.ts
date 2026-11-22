import { IsIn, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class RecoveryEvidenceReviewDto {
  @IsIn(['supports', 'insufficient', 'contradicts'])
  outcome!: 'supports' | 'insufficient' | 'contradicts';

  @IsString()
  @MinLength(8)
  @MaxLength(500)
  @Matches(/\S/)
  note!: string;
}
