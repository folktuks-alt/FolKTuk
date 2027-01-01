import {
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ReviewerRoleRevokeDto {
  @IsString()
  @MinLength(12)
  @MaxLength(96)
  @Matches(/\S/)
  reason!: string;
}
