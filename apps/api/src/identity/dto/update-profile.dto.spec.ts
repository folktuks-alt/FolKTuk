import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from '@jest/globals';
import { UpdateProfileDto } from './update-profile.dto';

describe('UpdateProfileDto legal name', () => {
  it('requires a non-empty legal name', async () => {
    const dto = plainToInstance(UpdateProfileDto, {
      displayName: 'Alex',
      legalName: '   ',
    });
    await expect(validate(dto)).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          property: 'legalName',
          constraints: expect.objectContaining({ isNotEmpty: expect.any(String) }),
        }),
      ]),
    );
  });

  it('trims and bounds legal names', async () => {
    const dto = plainToInstance(UpdateProfileDto, {
      displayName: 'Alex',
      legalName: '  Alex Example  ',
    });

    expect(dto.legalName).toBe('Alex Example');
    await expect(validate(dto)).resolves.toEqual([]);

    const tooLong = plainToInstance(UpdateProfileDto, {
      displayName: 'Alex',
      legalName: 'A'.repeat(201),
    });
    await expect(validate(tooLong)).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          property: 'legalName',
          constraints: expect.objectContaining({ maxLength: expect.any(String) }),
        }),
      ]),
    );
  });
});

describe('UpdateProfileDto profile privacy', () => {
  it('accepts a flexible bounded interests list and visibility', async () => {
    const dto = plainToInstance(UpdateProfileDto, {
      legalName: 'Alex Example',
      interests: ['  Music  ', 'Photography', 'Music'],
      visibility: 'CONNECTIONS',
    });

    expect(dto.interests).toEqual(['Music', 'Photography']);
    await expect(validate(dto)).resolves.toEqual([]);
  });

  it('rejects invalid interest values and visibility', async () => {
    const dto = plainToInstance(UpdateProfileDto, {
      legalName: 'Alex Example',
      interests: [''],
      visibility: 'FRIENDS',
    });

    const errors = await validate(dto);
    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['interests', 'visibility']),
    );
  });

  it('rejects interests-only updates without the established legalName field', async () => {
    const dto = plainToInstance(UpdateProfileDto, { interests: ['Reading'] });
    await expect(validate(dto)).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          property: 'legalName',
          constraints: expect.objectContaining({ isNotEmpty: expect.any(String) }),
        }),
      ]),
    );
  });
});

describe('UpdateProfileDto represented identity', () => {
  it('accepts individual profiles', async () => {
    const dto = plainToInstance(UpdateProfileDto, {
      legalName: 'Alex Example',
      representationType: 'INDIVIDUAL',
    });

    expect(dto.representationType).toBe('INDIVIDUAL');
    await expect(validate(dto)).resolves.toEqual([]);
  });

  it('accepts organization profiles with an organization name', async () => {
    const dto = plainToInstance(UpdateProfileDto, {
      legalName: 'Alex Example',
      representationType: 'ORGANIZATION',
      organizationName: '  FolkTuk Community Ltd  ',
    });

    expect(dto.organizationName).toBe('FolkTuk Community Ltd');
    await expect(validate(dto)).resolves.toEqual([]);
  });

  it('rejects invalid represented identity types', async () => {
    const dto = plainToInstance(UpdateProfileDto, {
      legalName: 'Alex Example',
      representationType: 'PERSON_OTHER_THAN_CONTROLLER',
    });

    await expect(validate(dto)).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          property: 'representationType',
          constraints: expect.objectContaining({ isEnum: expect.any(String) }),
        }),
      ]),
    );
  });
});

describe('UpdateProfileDto Folk ID', () => {
  it('normalizes and accepts a valid Folk ID', async () => {
    const dto = plainToInstance(UpdateProfileDto, {
      legalName: 'Alex Example',
      username: '  F@David.Okafor  ',
    });

    expect(dto.username).toBe('f@david.okafor');
    await expect(validate(dto)).resolves.toEqual([]);
  });

  it.each([
    'david.okafor',
    'f@ab',
    'f@david..okafor',
    'f@david+okafor',
    `f@${'a'.repeat(31)}`,
  ])('rejects invalid Folk ID %s', async (username) => {
    const dto = plainToInstance(UpdateProfileDto, {
      legalName: 'Alex Example',
      username,
    });

    const errors = await validate(dto);
    expect(errors.map((error) => error.property)).toContain('username');
  });

  it('rejects attempts to include another account identity in the update payload', async () => {
    const dto = plainToInstance(UpdateProfileDto, {
      legalName: 'Alex Example',
      username: 'f@another.id',
      userId: 'another-account',
    });

    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(errors.map((error) => error.property)).toContain('userId');
  });
});
