import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AccountRecoveryCaseStatus } from '@prisma/client';
import { RecoveryCaseQueueQueryDto } from './recovery-case-queue-query.dto';

describe('RecoveryCaseQueueQueryDto', () => {
  it('uses the default page size and accepts a valid status', async () => {
    const query = plainToInstance(RecoveryCaseQueueQueryDto, {
      status: AccountRecoveryCaseStatus.SUBMITTED,
    });
    expect(await validate(query)).toHaveLength(0);
    expect(query.limit).toBe(50);
  });

  it('accepts the maximum page size', async () => {
    const query = plainToInstance(RecoveryCaseQueueQueryDto, { limit: '100' });
    expect(await validate(query)).toHaveLength(0);
    expect(query.limit).toBe(100);
  });

  it.each(['0', '-1', '101', '1.5', 'unlimited'])(
    'rejects invalid limit %s',
    async (limit) => {
      const query = plainToInstance(RecoveryCaseQueueQueryDto, { limit });
      expect(await validate(query).then((errors) => errors.length)).toBeGreaterThan(0);
    },
  );

  it('rejects malformed cursors and invalid statuses', async () => {
    const malformed = plainToInstance(RecoveryCaseQueueQueryDto, {
      cursor: 'bad cursor?',
    });
    expect(await validate(malformed).then((errors) => errors.length)).toBeGreaterThan(0);

    const invalidStatus = plainToInstance(RecoveryCaseQueueQueryDto, {
      status: 'NOT_A_STATUS',
    });
    expect(await validate(invalidStatus).then((errors) => errors.length)).toBeGreaterThan(0);
  });
});
