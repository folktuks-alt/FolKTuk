import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from '@jest/globals';
import { CreateUserDto } from './create-user.dto';

const validRegistration = {
  email: 'alex@example.com',
  folkId: 'f@alex',
  displayName: 'Alex',
  password: 'secure-password',
  dateOfBirth: '2000-01-01',
  termsAccepted: true,
  privacyAccepted: true,
  marketingConsent: false,
};

describe('CreateUserDto registration fields', () => {
  it('accepts a complete valid registration', async () => {
    const dto = plainToInstance(CreateUserDto, validRegistration);
    await expect(validate(dto)).resolves.toEqual([]);
  });

  it('requires email, Folk ID, display name, password and date of birth', async () => {
    const dto = plainToInstance(CreateUserDto, {
      termsAccepted: true,
      privacyAccepted: true,
    });
    const errors = await validate(dto);

    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining([
        'email',
        'folkId',
        'displayName',
        'password',
        'dateOfBirth',
      ]),
    );
  });

  it('rejects malformed email, Folk ID, password and date of birth', async () => {
    const dto = plainToInstance(CreateUserDto, {
      ...validRegistration,
      email: 'not-an-email',
      folkId: 'alex',
      password: 'short',
      dateOfBirth: 'not-a-date',
    });
    const errors = await validate(dto);

    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining([
        'email',
        'folkId',
        'password',
        'dateOfBirth',
      ]),
    );
  });

  it('preserves policy acceptance booleans for service-level enforcement', async () => {
    const dto = plainToInstance(CreateUserDto, {
      ...validRegistration,
      termsAccepted: false,
      privacyAccepted: false,
    });

    await expect(validate(dto)).resolves.toEqual([]);
    expect(dto.termsAccepted).toBe(false);
    expect(dto.privacyAccepted).toBe(false);
  });
});
