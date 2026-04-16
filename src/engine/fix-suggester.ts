import type { CIFailureSummary, FixPatch } from '../github/types';
import { routeAndExecute } from '../providers/router';
import { logger } from '../utils/logger';

/**
 * Fix Suggestion Engine.
 * Generates patches for deterministic failures (lint, formatting, type errors).
 * - Output patches in unified diff format
 * - Tag as auto-fixable vs manual-review-required
 * - Never applied automatically without human approval (unless auto-fix is enabled)
 */
export async function suggestFixes(
  summary: CIFailureSummary,
  logs: string,
  repoId: string
): Promise<FixPatch[]> {
  const log = logger.child({ engine: 'fix-suggester', category: summary.category });
  log.info('Generating fix suggestions');

  const result = await routeAndExecute('fix-generation', {
    task: 'fix-generation',
    context: logs,
    rootCause: summary.rootCause,
    failureCategory: summary.category,
  }, repoId);

  const fixes = result.fixes || [];

  // Validate and enrich patches
  const validFixes = fixes.map((fix) => ({
    ...fix,
    unifiedDiff: generateUnifiedDiff(fix),
    autoFixable: isAutoFixable(fix, summary.category),
  }));

  log.info({ fixCount: validFixes.length }, 'Fix suggestions generated');
  return validFixes;
}

/**
 * Generate a unified diff string from a fix patch.
 */
function generateUnifiedDiff(fix: FixPatch): string {
  if (fix.unifiedDiff) return fix.unifiedDiff;

  const originalLines = (fix.originalCode || '').split('\n');
  const fixedLines = (fix.fixedCode || '').split('\n');

  let diff = `--- a/${fix.filePath}\n+++ b/${fix.filePath}\n`;
  diff += `@@ -${fix.startLine},${originalLines.length} +${fix.startLine},${fixedLines.length} @@\n`;

  for (const line of originalLines) {
    diff += `-${line}\n`;
  }
  for (const line of fixedLines) {
    diff += `+${line}\n`;
  }

  return diff;
}

/**
 * Determine if a fix can be auto-applied safely.
 */
function isAutoFixable(fix: FixPatch, category: string): boolean {
  // Only auto-fix deterministic categories
  const autoFixableCategories = ['lint-failure', 'type-error'];

  if (!autoFixableCategories.includes(category)) {
    return false;
  }

  // Check the model's confidence logic (Block less than 90% confidence)
  if (fix.confidenceScore !== undefined && fix.confidenceScore < 0.9) {
    return false;
  }

  // Check fix-level explicit flag from prompt
  if (fix.autoFixable === false) {
    return false;
  }

  return true;
}
