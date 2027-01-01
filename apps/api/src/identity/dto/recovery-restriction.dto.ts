import { IsString, MaxLength, MinLength } from 'class-validator';

export class RecoveryRestrictionDto {
  @IsString()
  @MinLength(12)
  @MaxLength(500)
  reason!: string;
}
