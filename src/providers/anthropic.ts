import Anthropic from '@anthropic-ai/sdk';
import { BaseLLMProvider, Message, ModelOptions, LLMResponse, ModelInfo } from './base';
import { logger } from '../utils/logger';
import { ProviderError, ProviderTimeoutError } from '../utils/errors';
import { CONSTANTS } from '../config/constants';

export class AnthropicProvider extends BaseLLMProvider {
  readonly name = 'anthropic';
  readonly displayName = 'Anthropic';
  private client: Anthropic | null = null;
  private apiKey: string;

  private static readonly MODELS: ModelInfo[] = [
    {
      id: 'claude-sonnet-4-20250514',
      name: 'Claude Sonnet 4',
      tier: 'high',
      inputCostPer1k: 0.003,
      outputCostPer1k: 0.015,
      maxTokens: 200000,
      useCases: ['security-review', 'complex-reasoning', 'pr-review'],
    },
    {
      id: 'claude-haiku-3-20250307',
      name: 'Claude 3.5 Haiku',
      tier: 'low',
      inputCostPer1k: 0.0008,
      outputCostPer1k: 0.004,
      maxTokens: 200000,
      useCases: ['lint-summary', 'simple-analysis'],
    },
  ];

  constructor(apiKey: string) {
    super();
    this.apiKey = apiKey;
  }

  private getClient(): Anthropic {
    if (!this.client) {
      this.client = new Anthropic({
        apiKey: this.apiKey,
        timeout: CONSTANTS.PROVIDER_TIMEOUT_MS,
        maxRetries: 0,
      });
    }
    return this.client;
  }

  isConfigured(): boolean {
    return !!this.apiKey;
  }

  getModels(): ModelInfo[] {
    return AnthropicProvider.MODELS;
  }

  estimateCost(promptTokens: number, completionTokens: number, model: string): number {
    const modelInfo = AnthropicProvider.MODELS.find((m) => m.id === model);
    if (!modelInfo) return 0;

    return (
      (promptTokens / 1000) * modelInfo.inputCostPer1k +
      (completionTokens / 1000) * modelInfo.outputCostPer1k
    );
  }

  async chat(messages: Message[], options: ModelOptions): Promise<LLMResponse> {
    const client = this.getClient();
    const startTime = Date.now();

    // Separate system message (Anthropic uses a separate system parameter)
    const systemMessage = messages.find((m) => m.role === 'system');
    const chatMessages = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      }));

    try {
      const response = await client.messages.create({
        model: options.model || 'claude-sonnet-4-20250514',
        max_tokens: options.maxTokens || CONSTANTS.MAX_COMPLETION_TOKENS,
        system: systemMessage?.content || '',
        messages: chatMessages,
        temperature: options.temperature ?? 0.3,
        top_p: options.topP ?? 1,
        stop_sequences: options.stop,
      });

      const latencyMs = Date.now() - startTime;

      const content = response.content
        .filter((block) => block.type === 'text')
        .map((block) => (block as any).text)
        .join('');

      const result: LLMResponse = {
        content,
        tokenUsage: {
          promptTokens: response.usage.input_tokens,
          completionTokens: response.usage.output_tokens,
          totalTokens: response.usage.input_tokens + response.usage.output_tokens,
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
        'Anthropic request completed'
      );

      return result;
    } catch (error: any) {
      const latencyMs = Date.now() - startTime;

      if (error.code === 'ETIMEDOUT' || error.code === 'ECONNABORTED' || latencyMs >= CONSTANTS.PROVIDER_TIMEOUT_MS) {
        throw new ProviderTimeoutError(this.name);
      }

      logger.error(
        { provider: this.name, error: error.message, status: error.status },
        'Anthropic request failed'
      );

      throw new ProviderError(
        `Anthropic error: ${error.message}`,
        this.name,
        error.status === 429 || error.status >= 500
      );
    }
  }
}
