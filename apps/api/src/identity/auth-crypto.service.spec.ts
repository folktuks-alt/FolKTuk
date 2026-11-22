import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthCryptoService } from './auth-crypto.service';

const TEST_JWT_SECRET = 'auth-crypto-service-unit-test-secret-that-is-long-enough';

describe('AuthCryptoService', () => {
  let service: AuthCryptoService;
  let module: TestingModule;

  beforeEach(async () => {
    module = await Test.createTestingModule({
      providers: [
        AuthCryptoService,
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: (key: string) => {
              if (key !== 'JWT_SECRET') {
                throw new Error(`Unexpected configuration key: ${key}`);
              }
              return TEST_JWT_SECRET;
            },
          },
        },
      ],
    }).compile();

    service = module.get<AuthCryptoService>(AuthCryptoService);
  });

  afterEach(async () => {
    await module.close();
  });

  it('encrypts and decrypts refresh-token successors', () => {
    const token = 'opaque-refresh-token';
    const encrypted = service.encryptSuccessor(token);

    expect(encrypted.ciphertext).not.toContain(token);
    expect(encrypted.nonce).toBeDefined();
    expect(encrypted.authTag).toBeDefined();
    expect(encrypted.keyVersion).toBe('v1');
    expect(service.decryptSuccessor(encrypted)).toBe(token);
  });

  it('encrypts and decrypts recovery payloads', () => {
    const payload = JSON.stringify({ email: 'person@example.test', eventType: 'notice' });
    const encrypted = service.encryptRecoveryPayload(payload);

    expect(encrypted.ciphertext).not.toContain(payload);
    expect(encrypted.nonce).toBeDefined();
    expect(encrypted.authTag).toBeDefined();
    expect(encrypted.keyVersion).toBe('v1');
    expect(service.decryptRecoveryPayload(encrypted)).toBe(payload);
  });

  it('hashes values consistently while separating purposes', () => {
    const value = 'opaque-refresh-token';
    const hash = service.hashValue('refresh-idempotency', value);

    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(service.hashValue('refresh-idempotency', value)).toBe(hash);
    expect(service.hashValue('audit-identifier', value)).not.toBe(hash);
    expect(service.hashRefreshToken(value)).not.toBe(value);
  });
});
