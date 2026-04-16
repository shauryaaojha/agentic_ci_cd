// ============================================
// LLM Provider Base Interface
// ============================================

export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ModelOptions {
  model: string;
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  stop?: string[];
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface LLMResponse {
  content: string;
  tokenUsage: TokenUsage;
  model: string;
  provider: string;
  latencyMs: number;
}

export interface UsageRecord {
  provider: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
  taskType: string;
}

/**
 * Abstract LLM Provider interface.
 * All provider adapters must implement this contract.
 */
export abstract class BaseLLMProvider {
  abstract readonly name: string;
  abstract readonly displayName: string;

  /**
   * Send a chat completion request to the provider.
   */
  abstract chat(messages: Message[], options: ModelOptions): Promise<LLMResponse>;

  /**
   * Estimate cost for a given token count and model.
   */
  abstract estimateCost(promptTokens: number, completionTokens: number, model: string): number;

  /**
   * Get available models with their pricing and capabilities.
   */
  abstract getModels(): ModelInfo[];

  /**
   * Check if the provider is configured and ready.
   */
  abstract isConfigured(): boolean;

  /**
   * Execute with retry logic.
   */
  async chatWithRetry(
    messages: Message[],
    options: ModelOptions,
    maxRetries: number = 3,
    baseDelay: number = 1000
  ): Promise<LLMResponse> {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await this.chat(messages, options);
      } catch (error: any) {
        lastError = error;

        // Don't retry on non-retryable errors
        if (error.statusCode === 400 || error.statusCode === 401 || error.statusCode === 403) {
          throw error;
        }

        if (attempt < maxRetries) {
          const delay = baseDelay * Math.pow(2, attempt - 1);
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }

    throw lastError;
  }
}

export interface ModelInfo {
  id: string;
  name: string;
  tier: 'low' | 'mid' | 'high';
  inputCostPer1k: number;
  outputCostPer1k: number;
  maxTokens: number;
  useCases: string[];
}

/**
 * Map of task types to model tiers (PRD §10 routing strategy).
 */
export const TASK_MODEL_TIERS: Record<string, string> = {
  'lint-summary': 'low',
  'simple-analysis': 'low',
  'pr-review': 'mid',
  'ci-analysis': 'mid',
  'test-generation': 'mid',
  'fix-generation': 'mid',
  'security-review': 'high',
  'complex-reasoning': 'high',
};
