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
