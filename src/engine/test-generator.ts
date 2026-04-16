import type { DiffFile, TestSkeleton } from '../github/types';
import type { BuiltContext } from './context-builder';
import { routeAndExecute } from '../providers/router';
import { logger } from '../utils/logger';

/**
 * Test Generator Engine.
 * Identifies newly added functions without tests and generates test skeletons.
 * 
 * Supported: JavaScript/TypeScript (Jest, Vitest), Python (pytest)
 * Output: copyable code blocks — not committed files
 */
export async function generateTests(
  files: DiffFile[],
  context: BuiltContext,
  repoId: string
): Promise<TestSkeleton[]> {
  const log = logger.child({ engine: 'test-generator' });
  log.info('Generating test suggestions');

  // Filter to only files that might need tests (source files, not test files)
  const sourceFiles = files.filter((f) => {
    const fn = f.filename.toLowerCase();
    return (
      !fn.includes('.test.') &&
      !fn.includes('.spec.') &&
      !fn.includes('__tests__') &&
      !fn.includes('__mocks__') &&
      !fn.includes('test/') &&
      !fn.includes('tests/') &&
      f.status !== 'removed' &&
      (fn.endsWith('.ts') || fn.endsWith('.tsx') || fn.endsWith('.js') || fn.endsWith('.jsx') || fn.endsWith('.py'))
    );
  });

  if (sourceFiles.length === 0) {
    log.info('No source files needing tests');
    return [];
  }

  const result = await routeAndExecute('test-generation', {
    task: 'test-generation',
    context: context.prompt,
    repoLanguage: detectLanguage(sourceFiles),
  }, repoId);

  const tests = result.tests || [];

  // Validate test skeletons
  const validTests = tests.filter((t) => {
    if (!t.code || !t.targetFunction) {
      log.debug({ test: t }, 'Invalid test skeleton — filtering');
      return false;
    }
    return true;
  });

  log.info({ testCount: validTests.length }, 'Test suggestions generated');
  return validTests;
}

/**
 * Detect the primary language from changed files.
 */
function detectLanguage(files: DiffFile[]): string {
  const extensions: Record<string, number> = {};

  for (const file of files) {
    const ext = file.filename.split('.').pop()?.toLowerCase() || '';
    extensions[ext] = (extensions[ext] || 0) + 1;
  }

  const sorted = Object.entries(extensions).sort((a, b) => b[1] - a[1]);
  const topExt = sorted[0]?.[0];

  switch (topExt) {
    case 'ts':
    case 'tsx':
      return 'typescript';
    case 'js':
    case 'jsx':
      return 'javascript';
    case 'py':
      return 'python';
    default:
      return topExt || 'unknown';
  }
}
