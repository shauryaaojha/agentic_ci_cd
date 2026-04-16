import { describe, it, expect } from 'vitest';
import { scanAndRedact, containsSecrets } from '../../../src/security/secret-scanner';

describe('Secret Scanner', () => {
  it('should detect and redact AWS access keys', () => {
    const text = 'AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE';
    const result = scanAndRedact(text);
    expect(result.hasSecrets).toBe(true);
    expect(result.redactedText).toContain('[REDACTED]');
    expect(result.redactedText).not.toContain('AKIAIOSFODNN7EXAMPLE');
  });

  it('should detect GitHub tokens', () => {
    const text = 'Using token ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghij for auth';
    const result = scanAndRedact(text);
    expect(result.hasSecrets).toBe(true);
    expect(result.detectedTypes).toContain('GitHub Token');
  });

  it('should detect OpenAI API keys', () => {
    const text = 'OPENAI_API_KEY=sk-abcdefghijklmnopqrstuvwxyz1234';
    const result = scanAndRedact(text);
    expect(result.hasSecrets).toBe(true);
  });

  it('should detect private keys', () => {
    const text = '-----BEGIN RSA PRIVATE KEY-----\nMIIE...';
    const result = scanAndRedact(text);
    expect(result.hasSecrets).toBe(true);
    expect(result.detectedTypes).toContain('Private Key');
  });

  it('should not flag normal text', () => {
    const text = 'This is a normal log line\nTest passed successfully\nBuild completed';
    const result = scanAndRedact(text);
    expect(result.hasSecrets).toBe(false);
    expect(result.detectionCount).toBe(0);
  });

  it('should handle multiple secrets in one text', () => {
    const text = `
      AKIAIOSFODNN7EXAMPLE
      ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghij
      sk-ant-abcdefghijklmnopqrstuvwxyz
    `;
    const result = scanAndRedact(text);
    expect(result.hasSecrets).toBe(true);
    expect(result.detectionCount).toBeGreaterThanOrEqual(3);
  });

  it('containsSecrets should return true for secrets', () => {
    expect(containsSecrets('token ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghij')).toBe(true);
  });

  it('containsSecrets should return false for clean text', () => {
    expect(containsSecrets('just a normal string')).toBe(false);
  });
});
