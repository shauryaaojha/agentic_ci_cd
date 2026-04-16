import { describe, it, expect } from 'vitest';
import { encrypt, decrypt, maskKey, getKeyPrefix, verifyWebhookSignature, hashPayload } from '../../../src/security/encryption';

describe('Encryption', () => {
  const testKey = 'test-encryption-key-32-bytes-long!';

  it('should encrypt and decrypt a string', () => {
    const plaintext = 'sk-ant-api-key-12345';
    const encrypted = encrypt(plaintext, testKey);

    expect(encrypted).not.toBe(plaintext);
    expect(encrypted).toContain(':'); // iv:encrypted:tag format

    const decrypted = decrypt(encrypted, testKey);
    expect(decrypted).toBe(plaintext);
  });

  it('should produce different ciphertexts for same plaintext (random IV)', () => {
    const plaintext = 'same-key';
    const encrypted1 = encrypt(plaintext, testKey);
    const encrypted2 = encrypt(plaintext, testKey);

    expect(encrypted1).not.toBe(encrypted2);

    // But both decrypt to the same value
    expect(decrypt(encrypted1, testKey)).toBe(plaintext);
    expect(decrypt(encrypted2, testKey)).toBe(plaintext);
  });

  it('should fail to decrypt with wrong key', () => {
    const encrypted = encrypt('secret', testKey);
    expect(() => decrypt(encrypted, 'wrong-key-that-is-32-bytes-long!')).toThrow();
  });

  it('should fail on invalid encrypted format', () => {
    expect(() => decrypt('invalid-data', testKey)).toThrow('Invalid encrypted data format');
  });
});

describe('Key Masking', () => {
  it('should mask a key showing only first 4 chars', () => {
    expect(maskKey('sk-ant-api-key-12345')).toBe('sk-a••••••••••••••••');
  });

  it('should handle short keys', () => {
    expect(maskKey('abc')).toBe('••••');
  });
});

describe('Key Prefix', () => {
  it('should extract first 4 characters', () => {
    expect(getKeyPrefix('sk-ant-api-key')).toBe('sk-a');
  });
});

describe('Webhook Signature', () => {
  it('should verify a valid HMAC-SHA256 signature', () => {
    const payload = '{"action":"opened"}';
    const secret = 'webhook-secret';

    const crypto = require('crypto');
    const expectedSig = 'sha256=' + crypto.createHmac('sha256', secret).update(payload).digest('hex');

    expect(verifyWebhookSignature(payload, expectedSig, secret)).toBe(true);
  });

  it('should reject an invalid signature', () => {
    expect(verifyWebhookSignature('payload', 'sha256=invalid', 'secret')).toBe(false);
  });
});

describe('Payload Hashing', () => {
  it('should produce consistent hashes', () => {
    const payload = { key: 'value' };
    expect(hashPayload(payload)).toBe(hashPayload(payload));
  });

  it('should produce different hashes for different payloads', () => {
    expect(hashPayload({ a: 1 })).not.toBe(hashPayload({ a: 2 }));
  });
});
