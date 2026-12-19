import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class MfaPasswordDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  password!: string;
}
