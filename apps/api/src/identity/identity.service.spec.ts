import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, HttpException } from '@nestjs/common';
import { IdentityService, PRIVACY_VERSION, TERMS_VERSION } from './identity.service';
import { hashPassword } from './password-hasher';

function createService() {
  const consumeVerificationToken = jest.fn().mockResolvedValue([
    { userId: 'u1', usedAt: new Date() },
  ]);
  const updateUserMany = jest.fn().mockResolvedValue({ count: 1 });
  const updateUser = jest.fn();
  const transactionClient = {
    $queryRaw: consumeVerificationToken,
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: updateUser,
      updateMany: updateUserMany,
    },
    profile: { findUnique: jest.fn() },
    policyAcceptance: { createMany: jest.fn(), findMany: jest.fn() },
    marketingConsentRecord: { create: jest.fn() },
    emailVerificationToken: {
      deleteMany: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  };
  const prisma = {
    user: transactionClient.user,
    profile: transactionClient.profile,
    policyAcceptance: transactionClient.policyAcceptance,
    marketingConsentRecord: transactionClient.marketingConsentRecord,
    emailVerificationToken: transactionClient.emailVerificationToken,
    $queryRaw: jest.fn().mockResolvedValue([{ attempts: 1 }]),
    $transaction: jest.fn(async (operation: (transaction: typeof transactionClient) => Promise<unknown>) =>
      operation(transactionClient),
    ),
  };
  const emailService = {
    send: jest.fn().mockResolvedValue(false),
    isConfigured: jest.fn().mockReturnValue(false),
  };
  const authSessionService = {
    createSession: jest.fn().mockResolvedValue({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
    }),
    recordLoginFailure: jest.fn().mockResolvedValue(undefined),
  };
  const authCrypto = {
    hashValue: jest.fn().mockReturnValue('keyed-hash'),
  };
  const service = new IdentityService(
    prisma as never,
    emailService as never,
    authSessionService as never,
    authCrypto as never,
  );
  return {
    service,
    prisma,
    emailService,
    authSessionService,
    authCrypto,
    transactionClient,
  };
}

const validInput = {
  email: 'person@example.com',
  folkId: 'f@person',
  displayName: 'Person',
  dateOfBirth: '2000-01-01',
  password: 'secure-password',
  termsAccepted: true,
  privacyAccepted: true,
  marketingConsent: false,
};
const testClientAddress = '203.0.113.10';

describe('IdentityService registration', () => {
  it('rejects login before email verification activates the account', async () => {
    const { service, prisma } = createService();
    prisma.user.findFirst = jest.fn().mockResolvedValue({
      id: 'u1',
      email: validInput.email,
      emailVerifiedAt: null,
      passwordHash: 'stored-hash',
      status: 'PENDING_VERIFICATION',
      createdAt: new Date(),
      profile: { username: validInput.folkId },
    });

    await expect(service.login({ identifier: ' PERSON@EXAMPLE.COM ', password: validInput.password }))
      .rejects.toThrow('Invalid credentials');
    expect(prisma.user.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        OR: [
          { email: validInput.email },
          { profile: { username: validInput.email } },
        ],
      },
    }));
  });

  it('does not expose the private legal name in login responses', async () => {
    const { service, prisma } = createService();
    const passwordHash = await hashPassword(validInput.password);
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      email: validInput.email,
      emailVerifiedAt: new Date(),
      passwordHash,
      status: 'ACTIVE',
      createdAt: new Date(),
      profile: {
        username: validInput.folkId,
        displayName: 'Person',
      },
    });

    const result = await service.login({
      identifier: validInput.email,
      password: validInput.password,
    });

    expect(result.user.profile).not.toHaveProperty('legalName');
    expect(prisma.user.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.objectContaining({
        profile: {
          select: expect.not.objectContaining({ legalName: true }),
        },
      }),
    }));
  });

  it('rejects underage registration on the backend', async () => {
    const { service } = createService();
    await expect(service.createUser({ ...validInput, dateOfBirth: '2015-12-31' }, testClientAddress))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a whitespace-only display name', async () => {
    const { service, prisma } = createService();
    await expect(service.createUser({ ...validInput, displayName: '   ' }, testClientAddress))
      .rejects.toThrow('Display name is required.');
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('requires both mandatory policy acceptances', async () => {
    const { service } = createService();
    await expect(service.createUser({ ...validInput, termsAccepted: false }, testClientAddress))
      .rejects.toThrow('Terms of Service acceptance is required.');
    await expect(service.createUser({ ...validInput, privacyAccepted: false }, testClientAddress))
      .rejects.toThrow('Privacy Policy acceptance is required.');
  });

  it('checks Folk ID uniqueness and records policy consent separately from marketing', async () => {
    const { service, prisma } = createService();
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.profile.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: 'u1' });

    await service.createUser({
      ...validInput,
      displayName: '  Person  ',
      marketingConsent: true,
    }, testClientAddress);

    expect(prisma.profile.findUnique).toHaveBeenCalledWith({ where: { username: 'f@person' } });
    expect(prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        profile: { create: expect.objectContaining({ displayName: 'Person' }) },
        dateOfBirth: expect.any(Date),
        termsAcceptedAt: expect.any(Date),
        termsVersion: expect.any(String),
        privacyAcceptedAt: expect.any(Date),
        privacyVersion: expect.any(String),
        marketingConsent: true,
        marketingConsentAt: expect.any(Date),
      }),
    }));
  });

  it('creates the account, acceptance history, consent, and token in one transaction', async () => {
    const { service, prisma, transactionClient, emailService } = createService();
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.profile.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: 'u1',
      email: validInput.email,
      status: 'PENDING_VERIFICATION',
      createdAt: new Date(),
      profile: {},
    });

    await service.createUser(validInput, testClientAddress);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(transactionClient.policyAcceptance.createMany).toHaveBeenCalled();
    expect(transactionClient.marketingConsentRecord.create).toHaveBeenCalled();
    expect(transactionClient.emailVerificationToken.create).toHaveBeenCalled();
    expect(emailService.send).toHaveBeenCalledTimes(1);
  });

  it('does not send verification email when registration persistence fails', async () => {
    const { service, prisma, transactionClient, emailService } = createService();
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.profile.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: 'u1',
      email: validInput.email,
      status: 'PENDING_VERIFICATION',
      createdAt: new Date(),
      profile: {},
    });
    transactionClient.policyAcceptance.createMany.mockRejectedValue(
      new Error('Acceptance persistence failed'),
    );

    await expect(service.createUser(validInput, testClientAddress))
      .rejects.toThrow('Acceptance persistence failed');

    expect(transactionClient.emailVerificationToken.create).not.toHaveBeenCalled();
    expect(emailService.send).not.toHaveBeenCalled();
  });

  it('removes an unsent verification token so delivery can be retried', async () => {
    const { service, prisma, transactionClient, emailService } = createService();
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.profile.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: 'u1',
      email: validInput.email,
      status: 'PENDING_VERIFICATION',
      createdAt: new Date(),
      profile: {},
    });
    emailService.send.mockRejectedValue(new Error('Provider unavailable'));

    await expect(service.createUser(validInput, testClientAddress))
      .rejects.toThrow('Provider unavailable');

    expect(transactionClient.emailVerificationToken.deleteMany).toHaveBeenLastCalledWith({
      where: expect.objectContaining({ userId: 'u1', usedAt: null }),
    });
  });

  it('normalizes email before checking uniqueness and creating an account', async () => {
    const { service, prisma } = createService();
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.profile.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: 'u1', email: 'person@example.com' });

    await service.createUser(
      { ...validInput, email: '  PERSON@Example.COM  ' },
      testClientAddress,
    );

    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: { email: { equals: 'person@example.com', mode: 'insensitive' } },
    });
    expect(prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ email: 'person@example.com' }),
    }));
  });

  it('acknowledges duplicate email and Folk ID without account enumeration', async () => {
    const { service, prisma } = createService();
    prisma.user.findFirst.mockResolvedValue({ id: 'existing' });
    await expect(service.createUser(validInput, testClientAddress)).resolves.toEqual({
      verificationRequired: true,
      verificationDelivery: 'unconfigured',
    });
    expect(prisma.user.create).not.toHaveBeenCalled();

    prisma.user.findFirst.mockResolvedValue(null);
    prisma.profile.findUnique.mockResolvedValue({ id: 'existing-profile' });
    await expect(service.createUser(validInput, testClientAddress)).resolves.toEqual({
      verificationRequired: true,
      verificationDelivery: 'unconfigured',
    });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('stores only a token hash and activates an account after valid verification', async () => {
    const { service, prisma, emailService, transactionClient } = createService();
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.profile.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: 'u1', email: validInput.email });
    const registrationResponse = await service.createUser(validInput, testClientAddress);
    const token = emailService.send.mock.calls[0][1] as string;
    const tokenRecord = prisma.emailVerificationToken.create.mock.calls[0][0].data;
    expect(tokenRecord.tokenHash).not.toBe(token);
    expect(tokenRecord.tokenHash).toHaveLength(64);
    expect(JSON.stringify(registrationResponse)).not.toContain(token);
    expect(JSON.stringify(registrationResponse)).not.toContain(tokenRecord.tokenHash);
    expect(registrationResponse).toEqual({
      verificationRequired: true,
      verificationDelivery: 'unconfigured',
    });

    prisma.emailVerificationToken.findUnique.mockResolvedValue({ id: 'token-1', userId: 'u1' });
    const verificationResponse = await service.verifyEmail(token);
    expect(verificationResponse).toEqual({ verified: true });
    expect(JSON.stringify(verificationResponse)).not.toContain(token);
    expect(JSON.stringify(verificationResponse)).not.toContain(tokenRecord.tokenHash);
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.user.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        id: 'u1',
        emailVerifiedAt: null,
        status: 'PENDING_VERIFICATION',
      },
      data: expect.objectContaining({ emailVerifiedAt: expect.any(Date), status: 'ACTIVE' }),
    }));
    expect(transactionClient.$queryRaw.mock.calls[0][0]).toEqual(expect.arrayContaining([
      expect.stringContaining('"usedAt" IS NULL'),
      expect.stringContaining('"expiresAt" > clock_timestamp()'),
    ]));
    expect(transactionClient.$queryRaw.mock.invocationCallOrder[0])
      .toBeLessThan(prisma.user.updateMany.mock.invocationCallOrder[0]);
  });

  it('rejects expired verification tokens atomically without activating the account', async () => {
    const { service, prisma, transactionClient } = createService();
    prisma.emailVerificationToken.findUnique.mockResolvedValue({ id: 'token-1', userId: 'u1' });
    transactionClient.$queryRaw.mockResolvedValue([]);

    await expect(service.verifyEmail('a'.repeat(43))).rejects.toThrow('invalid or expired');
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a previously consumed verification token without activating the account', async () => {
    const { service, prisma, transactionClient } = createService();
    prisma.emailVerificationToken.findUnique.mockResolvedValue({ id: 'token-1', userId: 'u1' });
    transactionClient.$queryRaw.mockResolvedValue([]);

    await expect(service.verifyEmail('a'.repeat(43))).rejects.toThrow('invalid or expired');
    await expect(service.verifyEmail('a'.repeat(43))).rejects.toThrow('invalid or expired');

    expect(transactionClient.$queryRaw).toHaveBeenCalledTimes(2);
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it('allows only one of two simultaneous requests to consume a verification token', async () => {
    const { service, prisma, transactionClient } = createService();
    prisma.emailVerificationToken.findUnique.mockResolvedValue({ id: 'token-1', userId: 'u1' });
    let consumed = false;
    transactionClient.$queryRaw.mockImplementation(async () => {
      if (consumed) return [];
      consumed = true;
      return [{ userId: 'u1', usedAt: new Date() }];
    });

    const results = await Promise.allSettled([
      service.verifyEmail('a'.repeat(43)),
      service.verifyEmail('a'.repeat(43)),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(transactionClient.$queryRaw).toHaveBeenCalledTimes(2);
    expect(prisma.user.updateMany).toHaveBeenCalledTimes(1);
    const rejected = results.find((result) => result.status === 'rejected');
    expect(rejected).toMatchObject({
      status: 'rejected',
      reason: expect.objectContaining({
        message: 'This verification link is invalid or expired.',
      }),
    });
  });

  it('reports missing current policies and preserves historical acceptances', async () => {
    const { service, prisma } = createService();
    prisma.policyAcceptance.findMany
      .mockResolvedValueOnce([
        { policyId: 'terms-of-use', version: '0.9', acceptedAt: new Date('2026-01-01') },
        { policyId: 'privacy-policy', version: PRIVACY_VERSION, acceptedAt: new Date('2026-01-01') },
      ])
      .mockResolvedValueOnce([
        { policyId: 'terms-of-use', version: '0.9', acceptedAt: new Date('2026-01-01') },
        { policyId: 'privacy-policy', version: PRIVACY_VERSION, acceptedAt: new Date() },
      ])
      .mockResolvedValueOnce([
        { policyId: 'terms-of-use', version: TERMS_VERSION, acceptedAt: new Date() },
        { policyId: 'privacy-policy', version: PRIVACY_VERSION, acceptedAt: new Date() },
      ]);

    await expect(service.getPolicyStatus('u1')).resolves.toMatchObject({
      allAccepted: false,
      missingPolicies: [{ policyId: 'terms-of-use', version: TERMS_VERSION }],
    });

    await expect(service.acceptPolicies('u1', { termsAccepted: true, privacyAccepted: true }))
      .resolves.toMatchObject({ allAccepted: true });
    expect(prisma.policyAcceptance.createMany).toHaveBeenCalledWith({
      data: [{
        userId: 'u1',
        policyId: 'terms-of-use',
        version: TERMS_VERSION,
        acceptedAt: expect.any(Date),
      }],
    });
  });

  it('uses the shared rate-limit record for resend requests', async () => {
    const { service, prisma } = createService();
    prisma.$queryRaw.mockResolvedValue([{ attempts: 6 }]);

    await expect(service.resendVerification('person@example.com'))
      .rejects.toBeInstanceOf(HttpException);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rate limits registration attempts by the client address', async () => {
    const { service, prisma } = createService();
    prisma.$queryRaw.mockResolvedValue([{ attempts: 6 }]);

    await expect(service.createUser(validInput, testClientAddress))
      .rejects.toBeInstanceOf(HttpException);
    expect(prisma.$queryRaw).toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });
});
