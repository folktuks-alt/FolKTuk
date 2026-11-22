import { Equals, IsNotEmpty, IsString } from 'class-validator';

export class RequestAccountDeletionDto {
  @IsString()
  @IsNotEmpty()
  currentPassword!: string;

  @Equals('DELETE MY ACCOUNT')
  confirmation!: string;
}
