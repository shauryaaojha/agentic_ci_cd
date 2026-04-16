import { minimatch } from 'minimatch';
import type { DiffFile } from '../github/types';
import { CONSTANTS } from '../config/constants';
import { logger } from '../utils/logger';

/**
 * Filter out excluded files from a PR diff based on glob patterns.
 * Uses both default exclusions and repo-specific patterns.
 */
export function filterExcludedFiles(
  files: DiffFile[],
  customPatterns: string[] = []
): DiffFile[] {
  const allPatterns = [...CONSTANTS.DEFAULT_EXCLUDED_PATTERNS, ...customPatterns];

  const filtered = files.filter((file) => {
    const excluded = allPatterns.some((pattern) =>
      minimatch(file.filename, pattern, { dot: true })
    );

    if (excluded) {
      logger.debug({ file: file.filename }, 'File excluded by pattern');
    }

    return !excluded;
  });

  logger.info(
    { total: files.length, included: filtered.length, excluded: files.length - filtered.length },
    'Files filtered by exclusion patterns'
  );

  return filtered;
}

/**
 * Check if a single file matches any exclusion pattern.
 */
export function isExcluded(filename: string, customPatterns: string[] = []): boolean {
  const allPatterns = [...CONSTANTS.DEFAULT_EXCLUDED_PATTERNS, ...customPatterns];
  return allPatterns.some((pattern) => minimatch(filename, pattern, { dot: true }));
}
