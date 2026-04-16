import type { ReviewFinding } from '../github/types';
import type { ReviewCommentPayload } from '../github/types';

const CATEGORY_EMOJI: Record<string, string> = {
  security: '🔒',
  logic: '🧠',
  performance: '⚡',
  'null-check': '❓',
  naming: '📝',
  dry: '🔄',
  'test-coverage': '🧪',
  'deprecated-api': '⚠️',
};

const CONFIDENCE_LABEL: Record<string, string> = {
  high: '🔴 **Issue**',
  medium: '🟡 **Warning**',
  low: '🔵 **Suggestion**',
};

/**
 * Format review findings as GitHub inline review comments.
 */
export function formatReviewComments(findings: ReviewFinding[]): ReviewCommentPayload[] {
  return findings.map((finding) => {
    const emoji = CATEGORY_EMOJI[finding.category] || '📋';
    const label = CONFIDENCE_LABEL[finding.confidence] || '📋 Info';

    let body = `${label} ${emoji} **${capitalize(finding.category)}**\n\n`;
    body += `${finding.summary}\n\n`;
    
    if (finding.codeSnippet) {
      body += `**Recommendation:** ${finding.recommendation}\n\n`;
      body += `\`\`\`suggestion\n${finding.codeSnippet}\n\`\`\`\n\n`;
    } else {
      body += `**Recommendation:** ${finding.recommendation}\n\n`;
    }

    body += `---\n`;
    body += `<sub>🤖 AI CI/CD Agent • Confidence: ${finding.confidence}`;

    if (finding.confidence === 'low') {
      body += ` • This is a suggestion — feel free to dismiss`;
    }

    body += `</sub>`;

    return {
      path: finding.filePath,
      line: finding.lineNumber,
      side: 'RIGHT' as const,
      body,
    };
  });
}

/**
 * Format a summary comment listing all findings.
 */
export function formatReviewSummary(
  findings: ReviewFinding[],
  prNumber: number,
  prTitle: string
): string {
  if (findings.length === 0) {
    return `## ✅ AI CI/CD Agent — Review Complete\n\nNo issues found in PR #${prNumber}. This PR looks good!`;
  }

  const highCount = findings.filter((f) => f.confidence === 'high').length;
  const medCount = findings.filter((f) => f.confidence === 'medium').length;
  const lowCount = findings.filter((f) => f.confidence === 'low').length;

  let summary = `## 🤖 AI CI/CD Agent — Review Summary\n\n`;
  summary += `**PR #${prNumber}**: ${prTitle}\n\n`;
  summary += `| Severity | Count |\n|----------|-------|\n`;

  if (highCount > 0) summary += `| 🔴 Issues | ${highCount} |\n`;
  if (medCount > 0) summary += `| 🟡 Warnings | ${medCount} |\n`;
  if (lowCount > 0) summary += `| 🔵 Suggestions | ${lowCount} |\n`;

  summary += `\n### Findings\n\n`;

  // Group by file
  const byFile = new Map<string, ReviewFinding[]>();
  for (const f of findings) {
    const list = byFile.get(f.filePath) || [];
    list.push(f);
    byFile.set(f.filePath, list);
  }

  for (const [file, fileFindings] of byFile) {
    summary += `#### \`${file}\`\n`;
    for (const f of fileFindings) {
      const emoji = CATEGORY_EMOJI[f.category] || '📋';
      const conf = f.confidence === 'high' ? '🔴' : f.confidence === 'medium' ? '🟡' : '🔵';
      summary += `- ${conf} ${emoji} **L${f.lineNumber}** — ${f.summary}\n`;
    }
    summary += `\n`;
  }

  summary += `---\n`;
  summary += `<sub>🤖 AI CI/CD Agent • ${findings.length} finding(s) • `;
  summary += `[Dismiss findings you disagree with to help the AI learn]</sub>`;

  return summary;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, ' ');
}
