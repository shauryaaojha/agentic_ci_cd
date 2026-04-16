// ============================================
// Custom Error Classes
// ============================================

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;
  public readonly code: string;

  constructor(
    message: string,
    statusCode: number = 500,
    code: string = 'INTERNAL_ERROR',
    isOperational: boolean = true
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = isOperational;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export class WebhookError extends AppError {
  constructor(message: string) {
    super(message, 401, 'WEBHOOK_INVALID');
  }
}

export class ProviderError extends AppError {
  public readonly provider: string;
  public readonly retryable: boolean;

  constructor(message: string, provider: string, retryable: boolean = true) {
    super(message, 502, 'PROVIDER_ERROR');
    this.provider = provider;
    this.retryable = retryable;
  }
}

export class ProviderTimeoutError extends ProviderError {
  constructor(provider: string) {
    super(`Provider ${provider} timed out`, provider, true);
  }
}

export class CostCapError extends AppError {
  public readonly currentCost: number;
  public readonly cap: number;

  constructor(currentCost: number, cap: number, scope: string = 'monthly') {
    super(`${scope} cost cap reached: $${currentCost.toFixed(2)} / $${cap.toFixed(2)}`, 429, 'COST_CAP_EXCEEDED');
    this.currentCost = currentCost;
    this.cap = cap;
  }
}

export class ConfigError extends AppError {
  constructor(message: string) {
    super(message, 400, 'CONFIG_ERROR');
  }
}

export class RateLimitError extends AppError {
  constructor(message: string = 'Rate limit exceeded') {
    super(message, 429, 'RATE_LIMIT_EXCEEDED');
  }
}

export class GitHubApiError extends AppError {
  constructor(message: string, statusCode: number = 500) {
    super(message, statusCode, 'GITHUB_API_ERROR');
  }
}

export class ValidationError extends AppError {
  public readonly details: Record<string, string[]>;

  constructor(message: string, details: Record<string, string[]> = {}) {
    super(message, 400, 'VALIDATION_ERROR');
    this.details = details;
  }
}
