import { logger } from '../utils/logger';

/**
 * Regex patterns for common secret types.
 * These patterns detect secrets in CI logs before they are sent to any LLM provider.
 */
const SECRET_PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  // AWS
  { name: 'AWS Access Key', pattern: /AKIA[0-9A-Z]{16}/g },
  { name: 'AWS Secret Key', pattern: /(?:aws_secret_access_key|AWS_SECRET_ACCESS_KEY)\s*[:=]\s*[A-Za-z0-9/+=]{40}/g },

  // GitHub
  { name: 'GitHub Token', pattern: /gh[ps]_[A-Za-z0-9_]{36,}/g },
  { name: 'GitHub OAuth', pattern: /gho_[A-Za-z0-9_]{36,}/g },
  { name: 'GitHub App Token', pattern: /ghu_[A-Za-z0-9_]{36,}/g },
  { name: 'GitHub Fine-grained', pattern: /github_pat_[A-Za-z0-9_]{22,}/g },

  // OpenAI
  { name: 'OpenAI API Key', pattern: /sk-[A-Za-z0-9]{20,}/g },

  // Anthropic
  { name: 'Anthropic API Key', pattern: /sk-ant-[A-Za-z0-9\-_]{20,}/g },

  // Generic secrets
  { name: 'Generic API Key', pattern: /(?:api_key|apikey|api-key)\s*[:=]\s*['"]?[A-Za-z0-9\-_]{20,}['"]?/gi },
  { name: 'Generic Secret', pattern: /(?:secret|SECRET)\s*[:=]\s*['"]?[A-Za-z0-9\-_]{20,}['"]?/gi },
  { name: 'Generic Token', pattern: /(?:token|TOKEN)\s*[:=]\s*['"]?[A-Za-z0-9\-_.]{20,}['"]?/gi },
  { name: 'Generic Password', pattern: /(?:password|PASSWORD|passwd)\s*[:=]\s*['"]?[^\s'"]{8,}['"]?/gi },

  // Private keys
  { name: 'Private Key', pattern: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/g },

  // Database URLs
  { name: 'Database URL', pattern: /(?:postgres|mysql|mongodb|redis):\/\/[^\s'"]+/gi },

  // Slack
  { name: 'Slack Token', pattern: /xox[bpas]-[A-Za-z0-9\-]{10,}/g },
  { name: 'Slack Webhook', pattern: /https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/]+/g },

  // JWT
  { name: 'JWT Token', pattern: /eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g },

  // npm
  { name: 'npm Token', pattern: /npm_[A-Za-z0-9]{36,}/g },

  // Stripe
  { name: 'Stripe Key', pattern: /sk_(?:live|test)_[A-Za-z0-9]{24,}/g },
  { name: 'Stripe Publishable', pattern: /pk_(?:live|test)_[A-Za-z0-9]{24,}/g },

  // SendGrid
  { name: 'SendGrid Key', pattern: /SG\.[A-Za-z0-9\-_]{22,}\.[A-Za-z0-9\-_]{43,}/g },
];

const REDACTED_PLACEHOLDER = '[REDACTED]';

export interface ScanResult {
  hasSecrets: boolean;
  redactedText: string;
  detectedTypes: string[];
  detectionCount: number;
}

/**
 * Scans text for secrets and returns a redacted version.
 * Used on CI logs before sending to LLM providers.
 */
export function scanAndRedact(text: string): ScanResult {
  let redactedText = text;
  const detectedTypes = new Set<string>();
  let detectionCount = 0;

  for (const { name, pattern } of SECRET_PATTERNS) {
    // Reset regex state (global flag)
    pattern.lastIndex = 0;

    const matches = redactedText.match(pattern);
    if (matches) {
      detectedTypes.add(name);
      detectionCount += matches.length;

      // Reset and replace
      pattern.lastIndex = 0;
      redactedText = redactedText.replace(pattern, REDACTED_PLACEHOLDER);
    }
  }

  if (detectionCount > 0) {
    logger.warn(
      { detectedTypes: Array.from(detectedTypes), count: detectionCount },
      'Secrets detected and redacted from content'
    );
  }

  return {
    hasSecrets: detectionCount > 0,
    redactedText,
    detectedTypes: Array.from(detectedTypes),
    detectionCount,
  };
}

/**
 * Quick check if text contains any secrets (without redacting).
 */
export function containsSecrets(text: string): boolean {
  for (const { pattern } of SECRET_PATTERNS) {
    pattern.lastIndex = 0;
    if (pattern.test(text)) {
      return true;
    }
  }
  return false;
}
