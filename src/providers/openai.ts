import OpenAI from 'openai';
import { BaseLLMProvider, Message, ModelOptions, LLMResponse, ModelInfo } from './base';
import { logger } from '../utils/logger';
import { ProviderError, ProviderTimeoutError } from '../utils/errors';
import { CONSTANTS } from '../config/constants';

export class OpenAIProvider extends BaseLLMProvider {
  readonly name = 'openai';
  readonly displayName = 'OpenAI';
  private client: OpenAI | null = null;
  private apiKey: string;

  private static readonly MODELS: ModelInfo[] = [
    {
      id: 'gpt-4o',
      name: 'GPT-4o',
      tier: 'mid',
      inputCostPer1k: 0.005,
      outputCostPer1k: 0.015,
      maxTokens: 128000,
      useCases: ['pr-review', 'ci-analysis', 'test-generation'],
    },
    {
      id: 'gpt-4o-mini',
      name: 'GPT-4o Mini',
      tier: 'low',
      inputCostPer1k: 0.00015,
      outputCostPer1k: 0.0006,
      maxTokens: 128000,
      useCases: ['lint-summary', 'simple-analysis'],
    },
  ];

  constructor(apiKey: string) {
    super();
    this.apiKey = apiKey;
  }

  private getClient(): OpenAI {
    if (!this.client) {
      this.client = new OpenAI({
        apiKey: this.apiKey,
        timeout: CONSTANTS.PROVIDER_TIMEOUT_MS,
        maxRetries: 0, // We handle retries ourselves
      });
    }
    return this.client;
  }

  isConfigured(): boolean {
    return !!this.apiKey;
  }

  getModels(): ModelInfo[] {
    return OpenAIProvider.MODELS;
  }

  estimateCost(promptTokens: number, completionTokens: number, model: string): number {
    const modelInfo = OpenAIProvider.MODELS.find((m) => m.id === model);
    if (!modelInfo) return 0;

    return (
      (promptTokens / 1000) * modelInfo.inputCostPer1k +
      (completionTokens / 1000) * modelInfo.outputCostPer1k
    );
  }

  async chat(messages: Message[], options: ModelOptions): Promise<LLMResponse> {
    const client = this.getClient();
    const startTime = Date.now();

    try {
      const response = await client.chat.completions.create({
        model: options.model || 'gpt-4o',
        messages: messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
        max_tokens: options.maxTokens || CONSTANTS.MAX_COMPLETION_TOKENS,
        temperature: options.temperature ?? 0.3,
        top_p: options.topP ?? 1,
        stop: options.stop,
      });

      const latencyMs = Date.now() - startTime;
      const usage = response.usage;

      const result: LLMResponse = {
        content: response.choices[0]?.message?.content || '',
        tokenUsage: {
          promptTokens: usage?.prompt_tokens || 0,
          completionTokens: usage?.completion_tokens || 0,
          totalTokens: usage?.total_tokens || 0,
        },
        model: response.model,
        provider: this.name,
        latencyMs,
      };

      logger.debug(
        {
          provider: this.name,
          model: response.model,
          tokens: result.tokenUsage.totalTokens,
          latencyMs,
        },
        'OpenAI request completed'
      );

      return result;
    } catch (error: any) {
      const latencyMs = Date.now() - startTime;

      if (error.code === 'ETIMEDOUT' || error.code === 'ECONNABORTED' || latencyMs >= CONSTANTS.PROVIDER_TIMEOUT_MS) {
        throw new ProviderTimeoutError(this.name);
      }

      logger.error(
        { provider: this.name, error: error.message, status: error.status },
        'OpenAI request failed'
      );

      throw new ProviderError(
        `OpenAI error: ${error.message}`,
        this.name,
        error.status === 429 || error.status >= 500
      );
    }
  }
}
