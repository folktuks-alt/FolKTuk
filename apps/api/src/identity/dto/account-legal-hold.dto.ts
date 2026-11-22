import { IsEnum } from 'class-validator';
import { AccountLegalHoldReason } from '@prisma/client';

export class AccountLegalHoldDto {
  @IsEnum(AccountLegalHoldReason)
  reason!: AccountLegalHoldReason;
}
