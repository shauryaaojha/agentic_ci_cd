import { describe, it, expect } from 'vitest';
import { buildContext, buildLogContext } from '../../../src/engine/context-builder';
import type { DiffFile } from '../../../src/github/types';

describe('Context Builder', () => {
  const createMockFile = (filename: string, patch: string, additions = 5, deletions = 2): DiffFile => ({
    filename,
    status: 'modified',
    additions,
    deletions,
    changes: additions + deletions,
    patch,
    hunks: [],
  });

  it('should build context from files with patches', () => {
    const files = [
      createMockFile('src/index.ts', '@@ -1,3 +1,5 @@\n+import foo from "bar";\n const x = 1;\n-const y = 2;\n+const y = 3;\n+const z = 4;'),
    ];
    const result = buildContext(files);
    expect(result.fileCount).toBe(1);
    expect(result.prompt).toContain('src/index.ts');
    expect(result.estimatedTokens).toBeGreaterThan(0);
  });

  it('should skip binary files', () => {
    const files = [
      createMockFile('image.png', ''),
      createMockFile('src/app.ts', '@@ -1,1 +1,2 @@\n+new line'),
    ];
    const result = buildContext(files);
    expect(result.prompt).not.toContain('image.png');
    expect(result.fileCount).toBe(1);
  });

  it('should sort files by change count (most changes first)', () => {
    const files = [
      createMockFile('small.ts', '+line', 1, 0),
      createMockFile('big.ts', '+line\n+line\n+line', 3, 0),
    ];
    const result = buildContext(files);
    expect(result.prompt.indexOf('big.ts')).toBeLessThan(result.prompt.indexOf('small.ts'));
  });
});

describe('Log Context Builder', () => {
  it('should return full logs if short enough', () => {
    const logs = 'Line 1\nLine 2\nLine 3';
    expect(buildLogContext(logs, 10)).toBe(logs);
  });

  it('should extract error-relevant sections from long logs', () => {
    const lines = Array.from({ length: 200 }, (_, i) => `Log line ${i}`);
    lines[100] = 'ERROR: Something failed here';
    const logs = lines.join('\n');
    const result = buildLogContext(logs, 50);
    expect(result).toContain('ERROR: Something failed here');
  });
});
