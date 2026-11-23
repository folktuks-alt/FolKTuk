import {
  IsIn,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ReviewerRoleGrantDto {
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  recipientUserId!: string;

  @IsIn([
    'INVESTIGATOR',
    'DECISION_MAKER',
    'EVIDENCE_REVIEWER',
    'APPEAL_REVIEWER',
    'LEGAL_PRIVACY_OFFICER',
  ])
  role!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(96)
  @Matches(/\S/)
  reason!: string;
}
