import type { ReviewFinding } from '../github/types';
import { logger } from '../utils/logger';

/**
 * Deduplicate review findings to prevent comment noise.
 * PRD §9.2 AC3: Duplicate or near-duplicate findings across the PR are collapsed into one comment.
 */
export function deduplicateFindings(findings: ReviewFinding[]): ReviewFinding[] {
  if (findings.length <= 1) return findings;

  const unique: ReviewFinding[] = [];
  const seen = new Map<string, ReviewFinding>();

  for (const finding of findings) {
    // Generate a dedup key based on similar characteristics
    const key = generateDedupKey(finding);

    if (!seen.has(key)) {
      seen.set(key, finding);
      unique.push(finding);
    } else {
      // Keep the higher-confidence finding
      const existing = seen.get(key)!;
      if (confidenceRank(finding.confidence) > confidenceRank(existing.confidence)) {
        const idx = unique.indexOf(existing);
        unique[idx] = finding;
        seen.set(key, finding);
      }
      logger.debug(
        { file: finding.filePath, category: finding.category },
        'Duplicate finding collapsed'
      );
    }
  }

  // Also check for near-duplicates (same file + similar summary)
  const finalUnique: ReviewFinding[] = [];
  for (const finding of unique) {
    const isDuplicate = finalUnique.some(
      (existing) =>
        existing.filePath === finding.filePath &&
        existing.category === finding.category &&
        similarity(existing.summary, finding.summary) > 0.7
    );

    if (!isDuplicate) {
      finalUnique.push(finding);
    }
  }

  if (findings.length !== finalUnique.length) {
    logger.info(
      { original: findings.length, deduplicated: finalUnique.length },
      'Findings deduplicated'
    );
  }

  return finalUnique;
}

/**
 * Generate a dedup key for a finding.
 */
function generateDedupKey(finding: ReviewFinding): string {
  // Same file, same line, same category = definite duplicate
  return `${finding.filePath}:${finding.lineNumber}:${finding.category}`;
}

/**
 * Simple string similarity (Jaccard index on words).
 */
function similarity(a: string, b: string): number {
  const wordsA = new Set(a.toLowerCase().split(/\s+/));
  const wordsB = new Set(b.toLowerCase().split(/\s+/));

  let intersection = 0;
  for (const word of wordsA) {
    if (wordsB.has(word)) intersection++;
  }

  const union = new Set([...wordsA, ...wordsB]).size;
  return union > 0 ? intersection / union : 0;
}

function confidenceRank(confidence: string): number {
  switch (confidence) {
    case 'high': return 3;
    case 'medium': return 2;
    case 'low': return 1;
    default: return 0;
  }
}
