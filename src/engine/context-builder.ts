import type { DiffFile } from '../github/types';
import { CONSTANTS } from '../config/constants';
import { logger } from '../utils/logger';
import { extractASTDefinitions } from './ast-parser';

export interface ContextOptions {
  maxTokens: number;
  contextLines: number;
  maxFileSize: number;
}

export interface BuiltContext {
  prompt: string;
  fileCount: number;
  totalLines: number;
  truncated: boolean;
  estimatedTokens: number;
}

/**
 * Build optimized context from PR diff files for LLM consumption.
 * Implements PRD §12 Context Window Management:
 * - Prioritize changed files over unchanged context
 * - Truncate large files to relevant hunks
 * - Inject Semantic AST intelligence
 */
export function buildContext(
  files: DiffFile[],
  options: ContextOptions = {
    maxTokens: CONSTANTS.MAX_PROMPT_TOKENS,
    contextLines: CONSTANTS.CONTEXT_LINES_AROUND_CHANGE,
    maxFileSize: CONSTANTS.MAX_FILE_SIZE_BYTES,
  }
): BuiltContext {
  const contextParts: string[] = [];
  let totalLines = 0;
  let truncated = false;
  let estimatedTokens = 0;

  // Sort files by relevance: more changes = higher priority
  const sortedFiles = [...files].sort((a, b) => b.changes - a.changes);

  for (const file of sortedFiles) {
    if (isBinaryFile(file.filename)) {
      continue;
    }

    let fileContext = `\n### File: ${file.filename} (${file.status})\n`;
    fileContext += `+${file.additions} -${file.deletions}\n\n`;

    if (file.patch) {
      // 1. AST Semantic Extraction 
      // TS Parser is resilient enough to extract partial definitions from diff patches
      const semanticContext = extractASTDefinitions(file.patch, file.filename);
      if (semanticContext) {
        fileContext += semanticContext + '\n';
      }

      const patchSize = Buffer.byteLength(file.patch, 'utf-8');
      if (patchSize > options.maxFileSize) {
        fileContext += truncatePatch(file.patch, options.contextLines);
        truncated = true;
      } else {
        fileContext += file.patch;
      }
    } else if (file.hunks?.length > 0) {
      for (const hunk of file.hunks) {
        fileContext += `${hunk.header}\n`;
        for (const change of hunk.changes) {
          const prefix = change.type === 'add' ? '+' : change.type === 'delete' ? '-' : ' ';
          fileContext += `${prefix}${change.content}\n`;
          totalLines++;
        }
        fileContext += '\n';
      }
    }

    // Estimate tokens (~4 chars per token)
    const fileTokens = Math.ceil(fileContext.length / 4);

    if (estimatedTokens + fileTokens > options.maxTokens * 0.8) {
      truncated = true;
      contextParts.push(`\n... (${sortedFiles.length - contextParts.length} more files truncated due to context limit)`);
      break;
    }

    estimatedTokens += fileTokens;
    contextParts.push(fileContext);
  }

  return {
    prompt: contextParts.join('\n'),
    fileCount: contextParts.length,
    totalLines,
    truncated,
    estimatedTokens,
  };
}

/**
 * Build context from CI logs for failure analysis.
 */
export function buildLogContext(
  logs: string,
  maxLines: number = CONSTANTS.MAX_LOG_LINES * 10
): string {
  const lines = logs.split('\n');

  if (lines.length <= maxLines) {
    return logs;
  }

  // Try to find the most relevant section (error/failure markers)
  const errorMarkers = [
    'error', 'Error', 'ERROR',
    'FAIL', 'fail', 'Failed',
    'exception', 'Exception',
    'panic', 'PANIC',
    'assert', 'Assert',
    'TypeError', 'ReferenceError',
    'SyntaxError', 'ModuleNotFoundError',
  ];

  // Find lines with error markers and include surrounding context
  const relevantRanges: Array<[number, number]> = [];

  for (let i = 0; i < lines.length; i++) {
    if (errorMarkers.some((marker) => lines[i].includes(marker))) {
      const start = Math.max(0, i - 5);
      const end = Math.min(lines.length - 1, i + 20);
      relevantRanges.push([start, end]);
    }
  }

  if (relevantRanges.length === 0) {
    // Fallback: return last N lines
    return lines.slice(-maxLines).join('\n');
  }

  // Merge overlapping ranges
  const merged = mergeRanges(relevantRanges);

  // Build output
  const parts: string[] = [];
  for (const [start, end] of merged) {
    if (parts.length > 0) parts.push('...');
    parts.push(lines.slice(start, end + 1).join('\n'));
  }

  const result = parts.join('\n');

  // Final truncation if still too long
  const resultLines = result.split('\n');
  if (resultLines.length > maxLines) {
    return resultLines.slice(0, maxLines).join('\n') + '\n... (truncated)';
  }

  return result;
}

// ============================================
// Helpers
// ============================================

function isBinaryFile(filename: string): boolean {
  const binaryExtensions = [
    '.png', '.jpg', '.jpeg', '.gif', '.ico', '.svg', '.webp', '.bmp',
    '.woff', '.woff2', '.ttf', '.eot', '.otf',
    '.zip', '.tar', '.gz', '.rar', '.7z',
    '.pdf', '.doc', '.docx', '.xls', '.xlsx',
    '.exe', '.dll', '.so', '.dylib',
    '.mp3', '.mp4', '.avi', '.mov', '.wav',
    '.pyc', '.pyo', '.class',
    '.sqlite', '.db',
  ];

  return binaryExtensions.some((ext) => filename.toLowerCase().endsWith(ext));
}

function truncatePatch(patch: string, contextLines: number): string {
  const lines = patch.split('\n');
  const output: string[] = [];
  let inHunk = false;
  let changesSinceLastContext = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith('@@')) {
      output.push(line);
      inHunk = true;
      changesSinceLastContext = 0;
      continue;
    }

    if (line.startsWith('+') || line.startsWith('-')) {
      // Include context around changes
      const startCtx = Math.max(0, output.length - contextLines);
      output.push(line);
      changesSinceLastContext = 0;
    } else {
      changesSinceLastContext++;
      if (changesSinceLastContext <= contextLines) {
        output.push(line);
      }
    }
  }

  return output.join('\n');
}

function mergeRanges(ranges: Array<[number, number]>): Array<[number, number]> {
  if (ranges.length === 0) return [];

  const sorted = ranges.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const last = merged[merged.length - 1];
    if (sorted[i][0] <= last[1] + 1) {
      last[1] = Math.max(last[1], sorted[i][1]);
    } else {
      merged.push(sorted[i]);
    }
  }

  return merged;
}
