import { IsString, MaxLength, MinLength } from 'class-validator';

export class SubmitRecoveryAppealDto {
  @IsString()
  @MinLength(32)
  @MaxLength(128)
  token!: string;

  @IsString()
  @MinLength(30)
  @MaxLength(5000)
  statement!: string;
}
