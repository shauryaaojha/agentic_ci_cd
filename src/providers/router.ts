import { PrismaClient } from '@prisma/client';
import { BaseLLMProvider, Message, LLMResponse, TASK_MODEL_TIERS, UsageRecord } from './base';
import { OpenAIProvider } from './openai';
import { AnthropicProvider } from './anthropic';
import { decrypt } from '../security/encryption';
import { env } from '../config/env';
import { logger } from '../utils/logger';
import { ProviderError, ProviderTimeoutError, CostCapError } from '../utils/errors';
import { CONSTANTS } from '../config/constants';
import type { ReviewFinding, CIFailureSummary, FixPatch, TestSkeleton } from '../github/types';

const prisma = new PrismaClient();

// ============================================
// Prompt Templates
// ============================================

const SYSTEM_PROMPTS = {
  'pr-review': `You are an expert code reviewer acting as an AI CI/CD Agent. You analyze pull request diffs and identify issues.

For each issue found, respond with a JSON array of findings with this exact structure:
[
  {
    "filePath": "path/to/file.ts",
    "lineNumber": 42,
    "category": "security|logic|performance|null-check|naming|dry|test-coverage|deprecated-api",
    "summary": "Brief description (max 3 sentences)",
    "recommendation": "Specific actionable fix",
    "codeSnippet": "Code snippet implementing the recommendation. Output only if the fix is obvious and deterministic.",
    "confidence": "high|medium|low"
  }
]

Rules:
- Only flag real issues, not style preferences
- Be specific about line numbers and file paths
- Keep summaries concise (≤3 sentences)
- Mark uncertain findings as "low" confidence
- Low confidence findings are labeled as suggestions, not issues
- Do NOT flag issues in generated files, lockfiles, or vendor code
- If no issues found, return an empty array []
- Prioritize: security > logic > performance > everything else`,

  'ci-analysis': `You are an expert CI/CD debugging agent. You analyze CI failure logs and provide root cause analysis.

Respond with a JSON object:
{
  "rootCause": "1-2 sentence plain English explanation of what failed and why",
  "category": "test-failure|lint-failure|type-error|build-failure|dependency-issue|environment-issue",
  "logSnippet": "The most relevant 5-10 lines from the log",
  "recommendation": "Clear next step to fix this",
  "technicalDetail": "Full technical explanation with relevant stack trace",
  "confidence": "high|medium|low"
}

Rules:
- State the root cause FIRST, then supporting evidence
- If you cannot determine the root cause, say so explicitly — do NOT guess
- Truncate log snippets to the most relevant lines
- Always end with a clear recommended next step
- Category MUST be one of the listed options`,

  'fix-generation': `You are an expert code fixer. Given a CI failure and its root cause, generate patches to fix the issue.

Respond with a JSON array of patches:
[
  {
    "filePath": "path/to/file.ts",
    "startLine": 10,
    "endLine": 15,
    "originalCode": "the original broken code",
    "fixedCode": "the corrected code",
    "description": "What this patch fixes",
    "autoFixable": true,
    "confidenceScore": 0.95
  }
]

Rules:
- Only generate patches for deterministic, clearly fixable issues
- For lint/formatting: autoFixable = true
- For logic/security: autoFixable = false  
- Include enough context lines for the patch to apply cleanly
- Assign a confidenceScore between 0.0 and 1.0 (only score >= 0.9 will be auto-applied)
- If you cannot generate a reliable fix, return an empty array []`,

  'test-generation': `You are a test generation expert. Given new code without tests, generate test skeletons.

Respond with a JSON array:
[
  {
    "targetFunction": "functionName",
    "testFilePath": "suggested/test/path.test.ts",
    "framework": "jest|vitest|pytest",
    "language": "typescript|javascript|python",
    "code": "full test code with imports",
    "description": "What this test covers"
  }
]

Rules:
- Import the correct module
- Include at least one happy-path test
- Include at least one edge-case test
- Use the detected framework (or generic assertions if unknown)
- Test code must be copyable and runnable`,
};

// ============================================
// Model Router
// ============================================

interface RouteResult {
  findings: ReviewFinding[];
  ciSummary: CIFailureSummary;
  fixes: FixPatch[];
  tests: TestSkeleton[];
  usage: UsageRecord;
}

/**
 * Route a task to the appropriate provider/model and execute it.
 * Implements cost-aware routing and automatic fallback.
 */
export async function routeAndExecute(
  taskType: string,
  input: {
    task: string;
    context: string;
    intensity?: string;
    patterns?: any[];
    repoLanguage?: string | null;
    workflowName?: string;
    rootCause?: string;
    failureCategory?: string;
  },
  repoId?: string
): Promise<RouteResult> {
  // 1. Determine model tier for this task
  const tier = TASK_MODEL_TIERS[taskType] || 'mid';

  // 2. Get configured providers
  const { primary, fallback } = await getProviders(repoId);

  if (!primary) {
    throw new ProviderError('No LLM provider configured. Please add an API key.', 'none', false);
  }

  // 3. Select model based on tier
  const primaryModel = selectModel(primary, tier);

  // 4. Build messages
  const messages = buildMessages(taskType, input);

  // 5. Try primary provider
  let response: LLMResponse;

  try {
    response = await primary.chatWithRetry(messages, {
      model: primaryModel,
      maxTokens: CONSTANTS.MAX_COMPLETION_TOKENS,
      temperature: 0.3,
    }, CONSTANTS.PROVIDER_RETRY_ATTEMPTS);
  } catch (error) {
    // 6. Fallback to secondary provider on timeout
    if (error instanceof ProviderTimeoutError && fallback) {
      logger.warn({ primary: primary.name }, 'Primary provider timed out — falling back');

      const fallbackModel = selectModel(fallback, tier);
      response = await fallback.chatWithRetry(messages, {
        model: fallbackModel,
        maxTokens: CONSTANTS.MAX_COMPLETION_TOKENS,
        temperature: 0.3,
      }, 2);
    } else {
      throw error;
    }
  }

  // 7. Parse response
  const parsed = parseResponse(taskType, response.content);

  // 8. Calculate cost
  const provider = response.provider === primary.name ? primary : fallback!;
  const cost = provider.estimateCost(
    response.tokenUsage.promptTokens,
    response.tokenUsage.completionTokens,
    response.model
  );

  return {
    ...parsed,
    usage: {
      provider: response.provider,
      model: response.model,
      promptTokens: response.tokenUsage.promptTokens,
      completionTokens: response.tokenUsage.completionTokens,
      totalTokens: response.tokenUsage.totalTokens,
      costUsd: cost,
      taskType,
    },
  };
}

// ============================================
// Helpers
// ============================================

/**
 * Get configured provider instances for a repo (or global fallback).
 */
async function getProviders(repoId?: string): Promise<{ primary: BaseLLMProvider | null; fallback: BaseLLMProvider | null }> {
  // Try to get user-configured keys from DB
  const providers = await prisma.modelProvider.findMany({ where: { isActive: true } });
  const keys = await prisma.apiKeyVaultEntry.findMany({
    where: { isActive: true },
    include: { provider: true },
  });

  let primary: BaseLLMProvider | null = null;
  let fallback: BaseLLMProvider | null = null;

  // Check repo settings for preferred provider
  let preferredProvider: string | null = null;
  let fallbackProviderName: string | null = null;

  if (repoId) {
    const settings = await prisma.repoSettings.findUnique({ where: { repositoryId: repoId } });
    preferredProvider = settings?.preferredProvider || null;
    fallbackProviderName = settings?.fallbackProvider || null;
  }

  for (const keyEntry of keys) {
    try {
      const decryptedKey = decrypt(keyEntry.encryptedKey, env.ENCRYPTION_KEY);
      const providerName = keyEntry.provider.name;

      const instance = createProviderInstance(providerName, decryptedKey);
      if (!instance) continue;

      if (providerName === preferredProvider || (!primary && !preferredProvider)) {
        primary = instance;
      } else if (providerName === fallbackProviderName || (!fallback && instance !== primary)) {
        fallback = instance;
      }
    } catch (err) {
      logger.warn({ provider: keyEntry.provider.name }, 'Failed to initialize provider');
    }
  }

  // Fallback to env var keys
  if (!primary) {
    const envOpenAI = process.env.OPENAI_API_KEY;
    const envAnthropic = process.env.ANTHROPIC_API_KEY;

    if (envAnthropic) {
      primary = new AnthropicProvider(envAnthropic);
      if (envOpenAI) fallback = new OpenAIProvider(envOpenAI);
    } else if (envOpenAI) {
      primary = new OpenAIProvider(envOpenAI);
    }
  }

  return { primary, fallback };
}

function createProviderInstance(name: string, apiKey: string): BaseLLMProvider | null {
  switch (name) {
    case 'openai':
      return new OpenAIProvider(apiKey);
    case 'anthropic':
      return new AnthropicProvider(apiKey);
    default:
      return null;
  }
}

/**
 * Select the best model for a given tier from a provider.
 */
function selectModel(provider: BaseLLMProvider, tier: string): string {
  const models = provider.getModels();

  // Try exact tier match
  const match = models.find((m) => m.tier === tier);
  if (match) return match.id;

  // Fallback to any available model
  return models[0]?.id || 'gpt-4o';
}

/**
 * Build messages for a specific task type.
 */
function buildMessages(taskType: string, input: any): Message[] {
  const systemPrompt = SYSTEM_PROMPTS[taskType as keyof typeof SYSTEM_PROMPTS] || SYSTEM_PROMPTS['pr-review'];

  let userContent = '';

  switch (taskType) {
    case 'pr-review':
      userContent = `Review the following PR diff. Review intensity: ${input.intensity || 'standard'}.
${input.repoLanguage ? `Primary language: ${input.repoLanguage}` : ''}
${input.patterns?.length ? `\nLearned patterns for this repo (adjust your review based on these):\n${JSON.stringify(input.patterns.slice(0, 10))}` : ''}

--- DIFF START ---
${input.context}
--- DIFF END ---`;
      break;

    case 'ci-analysis':
      userContent = `Analyze the following CI failure logs from workflow "${input.workflowName || 'CI'}".
${input.repoLanguage ? `Primary language: ${input.repoLanguage}` : ''}

--- LOGS START ---
${input.context}
--- LOGS END ---`;
      break;

    case 'fix-generation':
      userContent = `Generate fixes for the following CI failure.

Root cause: ${input.rootCause || 'Unknown'}
Failure category: ${input.failureCategory || 'Unknown'}

--- RELEVANT LOGS ---
${input.context}
--- END LOGS ---`;
      break;

    case 'test-generation':
      userContent = `Generate test skeletons for the new/modified functions in this diff.
${input.repoLanguage ? `Primary language: ${input.repoLanguage}` : ''}

--- DIFF ---
${input.context}
--- END DIFF ---`;
      break;

    default:
      userContent = input.context;
  }

  return [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userContent },
  ];
}

/**
 * Parse LLM response based on task type.
 */
function parseResponse(taskType: string, content: string): Omit<RouteResult, 'usage'> {
  const defaults: Omit<RouteResult, 'usage'> = {
    findings: [],
    ciSummary: {
      rootCause: 'Unable to determine root cause',
      category: 'unknown',
      logSnippet: '',
      recommendation: 'Manual investigation required',
      technicalDetail: '',
      confidence: 'low',
    },
    fixes: [],
    tests: [],
  };

  try {
    // Extract JSON from response (handle markdown code blocks)
    const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, content];
    const jsonStr = jsonMatch[1]?.trim() || content.trim();
    const parsed = JSON.parse(jsonStr);

    switch (taskType) {
      case 'pr-review':
        defaults.findings = Array.isArray(parsed) ? parsed : [];
        break;
      case 'ci-analysis':
        defaults.ciSummary = { ...defaults.ciSummary, ...parsed };
        break;
      case 'fix-generation':
        defaults.fixes = Array.isArray(parsed) ? parsed : [];
        break;
      case 'test-generation':
        defaults.tests = Array.isArray(parsed) ? parsed : [];
        break;
    }
  } catch (error) {
    logger.warn({ taskType, error }, 'Failed to parse LLM response as JSON');
  }

  return defaults;
}
