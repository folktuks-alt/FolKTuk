import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

export class RequestPhoneVerificationDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @Matches(/^\+[1-9]\d{7,14}$/)
  phoneNumber!: string;
}

export class ConfirmPhoneVerificationDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;
}
