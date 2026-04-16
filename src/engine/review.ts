import type { DiffFile, ReviewFinding } from '../github/types';
import { routeAndExecute } from '../providers/router';
import { logger } from '../utils/logger';

/**
 * PR Review Engine.
 * Analyzes changed files and detects issues across configured categories.
 */
export async function reviewPR(
  files: DiffFile[],
  context: { prompt: string },
  options: {
    intensity: string;
    patterns?: any[];
    repoLanguage?: string | null;
    repoId: string;
  }
): Promise<{ findings: ReviewFinding[]; usage: any }> {
  const log = logger.child({ engine: 'pr-review', fileCount: files.length });
  log.info('Starting PR review');

  const result = await routeAndExecute('pr-review', {
    task: 'pr-review',
    context: context.prompt,
    intensity: options.intensity,
    patterns: options.patterns,
    repoLanguage: options.repoLanguage,
  }, options.repoId);

  // Validate findings against actual diff files
  const validFindings = result.findings.filter((finding) => {
    const fileExists = files.some((f) => f.filename === finding.filePath);
    if (!fileExists) {
      log.debug({ filePath: finding.filePath }, 'Finding references non-existent file — filtering');
      return false;
    }
    return true;
  });

  log.info({ total: result.findings.length, valid: validFindings.length }, 'PR review findings validated');

  return {
    findings: validFindings,
    usage: result.usage,
  };
}
