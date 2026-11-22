import { IsString, MaxLength, MinLength } from 'class-validator';

export class CompletePasswordRecoveryDto {
  @IsString()
  @MinLength(32)
  @MaxLength(128)
  token!: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters long.' })
  @MaxLength(128)
  newPassword!: string;
}
