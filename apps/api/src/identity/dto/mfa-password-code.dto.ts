import { IsNotEmpty, IsString, MinLength } from 'class-validator';
import { MfaCodeDto } from './mfa-code.dto';

export class MfaPasswordCodeDto extends MfaCodeDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  password!: string;
}
