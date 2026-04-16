import crypto from 'crypto';
import { logger } from '../utils/logger';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const TAG_LENGTH = 16;
const ENCODING: BufferEncoding = 'hex';

/**
 * Derives a 32-byte key from the provided encryption key string.
 */
function deriveKey(secret: string): Buffer {
  return crypto.scryptSync(secret, 'ai-cicd-agent-salt', 32);
}

/**
 * Encrypts a plaintext string using AES-256-GCM.
 * Returns: iv:encrypted:tag (hex-encoded, colon-separated)
 */
export function encrypt(plaintext: string, encryptionKey: string): string {
  const key = deriveKey(encryptionKey);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(plaintext, 'utf8', ENCODING);
  encrypted += cipher.final(ENCODING);

  const tag = cipher.getAuthTag();

  return `${iv.toString(ENCODING)}:${encrypted}:${tag.toString(ENCODING)}`;
}

/**
 * Decrypts an AES-256-GCM encrypted string.
 * Input format: iv:encrypted:tag (hex-encoded, colon-separated)
 */
export function decrypt(encryptedData: string, encryptionKey: string): string {
  const key = deriveKey(encryptionKey);
  const parts = encryptedData.split(':');

  if (parts.length !== 3) {
    throw new Error('Invalid encrypted data format');
  }

  const iv = Buffer.from(parts[0], ENCODING);
  const encrypted = parts[1];
  const tag = Buffer.from(parts[2], ENCODING);

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);

  let decrypted = decipher.update(encrypted, ENCODING, 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
}

/**
 * Masks an API key, showing only the first 4 characters.
 * e.g., "sk-ant-abc123..." → "sk-a••••••••••••"
 */
export function maskKey(key: string): string {
  if (key.length <= 4) return '••••';
  return key.substring(0, 4) + '•'.repeat(Math.min(key.length - 4, 16));
}

/**
 * Extracts key prefix for identification (first 4 chars).
 */
export function getKeyPrefix(key: string): string {
  return key.substring(0, 4);
}

/**
 * Verifies HMAC-SHA256 webhook signature.
 */
export function verifyWebhookSignature(
  payload: string | Buffer,
  signature: string,
  secret: string
): boolean {
  try {
    const expectedSignature = 'sha256=' + crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('hex');

    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    );
  } catch (error) {
    logger.error({ error }, 'Webhook signature verification failed');
    return false;
  }
}

/**
 * Generates a secure hash of a payload for audit log storage.
 */
export function hashPayload(payload: unknown): string {
  const data = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return crypto.createHash('sha256').update(data).digest('hex');
}
