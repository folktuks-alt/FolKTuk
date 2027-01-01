import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { parseMfaTotpKeyRing } from './mfa-totp-keyring';
import type { MfaTotpKeyRing } from './mfa-totp-keyring';

export type EncryptedTotpSecret = {
  ciphertext: string;
  nonce: string;
  authTag: string;
  keyVersion: string;
};

export type TotpSecretContext = {
  userId: string;
  factorId: string;
};

@Injectable()
export class MfaCryptoService {
  private readonly keyRing: MfaTotpKeyRing | null;

  constructor(config: ConfigService) {
    const serializedKeyRing = config.get<string>('MFA_TOTP_KEYRING_JSON');
    const activeKeyVersion = config.get<string>('MFA_TOTP_ACTIVE_KEY_VERSION');

    this.keyRing =
      serializedKeyRing === undefined && activeKeyVersion === undefined
        ? null
        : parseMfaTotpKeyRing(
            serializedKeyRing,
            activeKeyVersion,
            config.getOrThrow<string>('JWT_SECRET'),
          );
  }

  encryptTotpSecret(secret: string, context: TotpSecretContext): EncryptedTotpSecret {
    if (!secret) throw new Error('A TOTP secret is required.');
    const keyRing = this.requireKeyRing();
    const activeKey = keyRing.keys.get(keyRing.activeKeyVersion);
    if (!activeKey) throw new Error('The active TOTP encryption key is unavailable.');
    const nonce = randomBytes(12);
    const cipher = createCipheriv(
      'aes-256-gcm',
      activeKey,
      nonce,
    );
    cipher.setAAD(this.createAssociatedData(context));
    const ciphertext = Buffer.concat([
      cipher.update(secret, 'utf8'),
      cipher.final(),
    ]);

    return {
      ciphertext: ciphertext.toString('base64url'),
      nonce: nonce.toString('base64url'),
      authTag: cipher.getAuthTag().toString('base64url'),
      keyVersion: keyRing.activeKeyVersion,
    };
  }

  decryptTotpSecret(
    encrypted: EncryptedTotpSecret,
    context: TotpSecretContext,
  ): string {
    const keyRing = this.requireKeyRing();
    const key = keyRing.keys.get(encrypted.keyVersion);
    if (!key) throw new Error('Unsupported TOTP secret key version.');

    const nonce = this.decodeBase64Url(encrypted.nonce, 'nonce');
    const authTag = this.decodeBase64Url(encrypted.authTag, 'authentication tag');
    const ciphertext = this.decodeBase64Url(encrypted.ciphertext, 'ciphertext');
    if (nonce.length !== 12 || authTag.length !== 16) {
      throw new Error('TOTP secret encryption metadata is invalid.');
    }

    const decipher = createDecipheriv('aes-256-gcm', key, nonce);
    decipher.setAAD(this.createAssociatedData(context));
    decipher.setAuthTag(authTag);
    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString('utf8');
  }

  private requireKeyRing() {
    if (!this.keyRing) {
      throw new Error('TOTP encryption is unavailable because its key ring is not configured.');
    }
    return this.keyRing;
  }

  private createAssociatedData(context: TotpSecretContext) {
    if (!context.userId || !context.factorId) {
      throw new Error('TOTP encryption requires user and factor identifiers.');
    }
    return Buffer.from(JSON.stringify({
      purpose: 'totp-secret',
      userId: context.userId,
      factorId: context.factorId,
    }));
  }

  private decodeBase64Url(value: string, field: string) {
    if (!/^[A-Za-z0-9_-]+$/.test(value)) {
      throw new Error(`TOTP secret ${field} is not valid base64url.`);
    }
    const decoded = Buffer.from(value, 'base64url');
    if (decoded.toString('base64url') !== value) {
      throw new Error(`TOTP secret ${field} is not canonical base64url.`);
    }
    return decoded;
  }
}
