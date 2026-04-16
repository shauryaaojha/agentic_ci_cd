import type { FixPatch } from '../github/types';

/**
 * Format a fix patch as a copyable GitHub comment.
 */
export function formatPatch(fix: FixPatch): string {
  const badge = fix.autoFixable
    ? '🟢 **Auto-fixable**'
    : '🟡 **Manual review required**';

  let comment = `### 🔧 Fix: \`${fix.filePath}\`\n\n`;
  comment += `${badge}\n\n`;
  comment += `**Description:** ${fix.description}\n\n`;

  // Unified diff
  comment += `\`\`\`diff\n`;
  comment += fix.unifiedDiff || generateInlineDiff(fix);
  comment += `\n\`\`\`\n\n`;

  // Copyable fixed code
  const extension = fix.filePath.split('.').pop() || '';
  const language = extensionToLanguage(extension);

  comment += `<details>\n<summary>📋 Copy fixed code</summary>\n\n`;
  comment += `\`\`\`${language}\n`;
  comment += fix.fixedCode;
  comment += `\n\`\`\`\n\n`;
  comment += `</details>\n`;

  if (!fix.autoFixable) {
    comment += `\n> ⚠️ This patch modifies logic and requires manual review before applying.\n`;
  }

  return comment;
}

function generateInlineDiff(fix: FixPatch): string {
  let diff = `--- a/${fix.filePath}\n+++ b/${fix.filePath}\n`;
  diff += `@@ -${fix.startLine},${(fix.originalCode || '').split('\n').length} +${fix.startLine},${(fix.fixedCode || '').split('\n').length} @@\n`;

  if (fix.originalCode) {
    for (const line of fix.originalCode.split('\n')) {
      diff += `-${line}\n`;
    }
  }
  if (fix.fixedCode) {
    for (const line of fix.fixedCode.split('\n')) {
      diff += `+${line}\n`;
    }
  }

  return diff;
}

function extensionToLanguage(ext: string): string {
  const map: Record<string, string> = {
    ts: 'typescript',
    tsx: 'typescript',
    js: 'javascript',
    jsx: 'javascript',
    py: 'python',
    rs: 'rust',
    go: 'go',
    java: 'java',
    rb: 'ruby',
    css: 'css',
    html: 'html',
    json: 'json',
    yaml: 'yaml',
    yml: 'yaml',
    md: 'markdown',
    sh: 'bash',
    sql: 'sql',
  };
  return map[ext] || ext;
}
