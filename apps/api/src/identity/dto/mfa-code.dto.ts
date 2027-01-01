import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export class MfaCodeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(24)
  @Matches(/^(?:\d{6}|[A-F0-9]{20}|[A-F0-9]{4}(?:-[A-F0-9]{4}){4})$/i)
  code!: string;
}
