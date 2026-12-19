import { IsNotEmpty, IsString, Matches } from 'class-validator';
import { MfaCodeDto } from './mfa-code.dto';

export class MfaLoginChallengeDto extends MfaCodeDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  challengeToken!: string;
}
