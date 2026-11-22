import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
} from 'node:crypto';

type EncryptedValue = {
  ciphertext: string;
  nonce: string;
  authTag: string;
  keyVersion: string;
};

@Injectable()
export class AuthCryptoService {
  private readonly jwtSecret: string;

  constructor(config: ConfigService) {
    this.jwtSecret = config.getOrThrow<string>('JWT_SECRET');
  }

  hashRefreshToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  hashValue(purpose: string, value: string) {
    return createHmac('sha256', this.deriveKey(purpose)).update(value).digest('hex');
  }

  encryptSuccessor(token: string): EncryptedValue {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.deriveKey('refresh-successor-v1'), nonce);
    const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
    return {
      ciphertext: ciphertext.toString('base64url'),
      nonce: nonce.toString('base64url'),
      authTag: cipher.getAuthTag().toString('base64url'),
      keyVersion: 'v1',
    };
  }

  decryptSuccessor(value: EncryptedValue) {
    if (value.keyVersion !== 'v1') {
      throw new Error('Unsupported refresh successor key version.');
    }
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.deriveKey('refresh-successor-v1'),
      Buffer.from(value.nonce, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(value.authTag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(value.ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }

  encryptRecoveryPayload(payload: string): EncryptedValue {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.deriveKey('recovery-payload-v1'), nonce);
    const ciphertext = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
    return {
      ciphertext: ciphertext.toString('base64url'),
      nonce: nonce.toString('base64url'),
      authTag: cipher.getAuthTag().toString('base64url'),
      keyVersion: 'v1',
    };
  }

  decryptRecoveryPayload(value: EncryptedValue) {
    if (value.keyVersion !== 'v1') {
      throw new Error('Unsupported recovery payload key version.');
    }
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.deriveKey('recovery-payload-v1'),
      Buffer.from(value.nonce, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(value.authTag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(value.ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }

  private deriveKey(purpose: string) {
    return Buffer.from(
      hkdfSync(
        'sha256',
        this.jwtSecret,
        'folktuk-auth-key-derivation-v1',
        `folktuk:${purpose}`,
        32,
      ),
    );
  }
}
