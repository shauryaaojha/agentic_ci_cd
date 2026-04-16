import { describe, it, expect } from 'vitest';
import { deduplicateFindings } from '../../../src/policy/deduplication';
import type { ReviewFinding } from '../../../src/github/types';

describe('Finding Deduplication', () => {
  it('should keep unique findings', () => {
    const findings: ReviewFinding[] = [
      { filePath: 'a.ts', lineNumber: 1, category: 'security', summary: 'SQL injection', recommendation: 'Use parameterized queries', confidence: 'high' },
      { filePath: 'b.ts', lineNumber: 5, category: 'performance', summary: 'N+1 query', recommendation: 'Use batch loading', confidence: 'medium' },
    ];
    expect(deduplicateFindings(findings)).toHaveLength(2);
  });

  it('should collapse exact duplicates (same file, line, category)', () => {
    const findings: ReviewFinding[] = [
      { filePath: 'a.ts', lineNumber: 10, category: 'security', summary: 'Issue A', recommendation: 'Fix A', confidence: 'medium' },
      { filePath: 'a.ts', lineNumber: 10, category: 'security', summary: 'Issue A duplicate', recommendation: 'Fix A again', confidence: 'high' },
    ];
    const result = deduplicateFindings(findings);
    expect(result).toHaveLength(1);
    // Should keep the higher confidence one
    expect(result[0].confidence).toBe('high');
  });

  it('should collapse near-duplicates (same file, category, similar summary)', () => {
    const findings: ReviewFinding[] = [
      { filePath: 'a.ts', lineNumber: 10, category: 'naming', summary: 'Variable name is not clear', recommendation: 'Rename', confidence: 'low' },
      { filePath: 'a.ts', lineNumber: 15, category: 'naming', summary: 'Variable name is not clear here', recommendation: 'Rename it', confidence: 'low' },
    ];
    const result = deduplicateFindings(findings);
    expect(result).toHaveLength(1);
  });

  it('should return empty array for empty input', () => {
    expect(deduplicateFindings([])).toHaveLength(0);
  });

  it('should return single finding as-is', () => {
    const findings: ReviewFinding[] = [
      { filePath: 'a.ts', lineNumber: 1, category: 'logic', summary: 'Off by one', recommendation: 'Fix loop', confidence: 'high' },
    ];
    expect(deduplicateFindings(findings)).toHaveLength(1);
  });
});
