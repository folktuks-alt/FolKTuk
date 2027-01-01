import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from '@jest/globals';
import { CreatePostDto } from './create-post.dto';

describe('CreatePostDto community post contract', () => {
  it('accepts a bounded communityId for community post creation', async () => {
    const dto = plainToInstance(CreatePostDto, {
      title: 'Community post',
      content: 'Body',
      communityId: 'c1',
    });

    await expect(validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    })).resolves.toEqual([]);
  });

  it('rejects an empty communityId', async () => {
    const dto = plainToInstance(CreatePostDto, {
      title: 'Community post',
      content: 'Body',
      communityId: '',
    });
    const errors = await validate(dto);
    expect(errors.map(({ property }) => property)).toContain('communityId');
  });
});
