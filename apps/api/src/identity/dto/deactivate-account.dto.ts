import { Equals, IsNotEmpty, IsString } from 'class-validator';

export class DeactivateAccountDto {
  @IsString()
  @IsNotEmpty()
  currentPassword!: string;

  @Equals('DEACTIVATE')
  confirmation!: string;
}
