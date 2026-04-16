import type { CIFailureSummary } from '../github/types';
import { routeAndExecute } from '../providers/router';
import { buildLogContext } from './context-builder';
import { scanAndRedact } from '../security/secret-scanner';
import { CONSTANTS } from '../config/constants';
import { logger } from '../utils/logger';

/**
 * CI Failure Analyzer.
 * Processes CI logs and produces a root cause analysis with recommended next steps.
 */
export async function analyzeCIFailure(
  rawLogs: string,
  options: {
    workflowName: string;
    repoLanguage?: string | null;
    repoId: string;
  }
): Promise<{ summary: CIFailureSummary; usage: any }> {
  const log = logger.child({ engine: 'ci-analyzer', workflow: options.workflowName });
  log.info('Starting CI failure analysis');

  // 1. Redact secrets from logs
  const { redactedText, detectedTypes } = scanAndRedact(rawLogs);
  if (detectedTypes.length > 0) {
    log.warn({ detectedTypes }, 'Secrets redacted from CI logs before LLM processing');
  }

  // 2. Build optimized log context
  const logContext = buildLogContext(redactedText);

  // 3. Run analysis via model router
  const result = await routeAndExecute('ci-analysis', {
    task: 'ci-analysis',
    context: logContext,
    workflowName: options.workflowName,
    repoLanguage: options.repoLanguage,
  }, options.repoId);

  const summary = result.ciSummary;

  // 4. Validate and clean output
  // Ensure log snippet doesn't exceed max lines
  if (summary.logSnippet) {
    const snippetLines = summary.logSnippet.split('\n');
    if (snippetLines.length > CONSTANTS.MAX_LOG_LINES) {
      summary.logSnippet = snippetLines.slice(0, CONSTANTS.MAX_LOG_LINES).join('\n') + '\n... (truncated)';
    }

    // Double-check for secrets in the snippet
    const { redactedText: cleanSnippet } = scanAndRedact(summary.logSnippet);
    summary.logSnippet = cleanSnippet;
  }

  // 5. Validate category
  const validCategories = CONSTANTS.FAILURE_CATEGORIES as readonly string[];
  if (!validCategories.includes(summary.category)) {
    log.warn({ category: summary.category }, 'Invalid failure category from LLM — defaulting to unknown');
    summary.category = 'unknown';
  }

  log.info({ category: summary.category, confidence: summary.confidence }, 'CI analysis complete');

  return {
    summary,
    usage: result.usage,
  };
}
