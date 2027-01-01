import {
  IsBoolean,
  IsEmail,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';

export class CreateUserDto {
  @IsEmail({}, { message: 'Please provide a valid email address.' })
  @IsNotEmpty({ message: 'Email cannot be empty.' })
  email!: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @IsNotEmpty({ message: 'First name is required.' })
  @Matches(/\S/, { message: 'First name cannot be empty.' })
  firstName!: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @IsNotEmpty({ message: 'Last name is required.' })
  @Matches(/\S/, { message: 'Last name cannot be empty.' })
  lastName!: string;

  @IsString()
  @IsNotEmpty({ message: 'Display name is required.' })
  @Matches(/\S/, { message: 'Display name cannot be empty.' })
  displayName!: string;

  @IsString()
  @IsNotEmpty({ message: 'Password is required.' })
  @MinLength(8, { message: 'Password must be at least 8 characters long.' })
  password!: string;

  @IsOptional()
  @IsString()
  bio?: string;

  @IsISO8601({}, { message: 'Date of birth must be a valid date.' })
  dateOfBirth!: string;

  @IsBoolean()
  termsAccepted!: boolean;

  @IsBoolean()
  privacyAccepted!: boolean;

  @IsOptional()
  @IsBoolean()
  marketingConsent?: boolean;
}
