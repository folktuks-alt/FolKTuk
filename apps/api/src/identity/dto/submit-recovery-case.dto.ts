import { AccountRecoveryCaseType } from '@prisma/client';
import { IsEmail, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class SubmitRecoveryCaseDto {
  @IsEnum(AccountRecoveryCaseType)
  type!: AccountRecoveryCaseType;

  @IsString()
  @MinLength(3)
  @MaxLength(320)
  identifier!: string;

  @IsEmail()
  @MaxLength(320)
  contactEmail!: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  replacementEmail?: string;

  @IsString()
  @MinLength(30)
  @MaxLength(5000)
  ownershipStatement!: string;
}
