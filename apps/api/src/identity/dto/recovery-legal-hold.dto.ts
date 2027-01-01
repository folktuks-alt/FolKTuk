import { IsBoolean, IsString, MaxLength, MinLength } from 'class-validator';

export class RecoveryLegalHoldDto {
  @IsBoolean()
  legalHold!: boolean;

  @IsString()
  @MinLength(8)
  @MaxLength(500)
  reason!: string;
}
