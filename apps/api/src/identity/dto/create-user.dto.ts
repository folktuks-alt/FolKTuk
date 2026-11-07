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

export class CreateUserDto {
  @IsEmail({}, { message: 'Please provide a valid email address.' })
  @IsNotEmpty({ message: 'Email cannot be empty.' })
  email!: string;

  @IsString()
  @IsNotEmpty({ message: 'Folk ID is required.' })
  @Matches(/^f@[a-z0-9_]{3,30}$/, {
    message: 'Folk ID must start with f@ and use 3-30 lowercase letters, numbers, or underscores.',
  })
  folkId!: string;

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
