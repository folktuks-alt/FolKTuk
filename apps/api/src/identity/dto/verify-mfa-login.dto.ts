import { IsString, MaxLength, MinLength } from 'class-validator';

export class VerifyMfaLoginDto {
  @IsString()
  @MinLength(32)
  @MaxLength(128)
  challenge!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(40)
  code!: string;
}
