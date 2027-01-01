import {
  IsIn,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ReviewerAdministratorChangeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  recipientUserId!: string;

  @IsIn(['GRANT', 'REVOKE'])
  action!: 'GRANT' | 'REVOKE';

  @IsString()
  @MinLength(12)
  @MaxLength(96)
  @Matches(/\S/)
  reason!: string;
}
