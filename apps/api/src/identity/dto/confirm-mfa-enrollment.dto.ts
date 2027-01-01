import { IsString, Matches } from 'class-validator';

export class ConfirmMfaEnrollmentDto {
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;
}
