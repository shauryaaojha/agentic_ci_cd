import type { CIFailureSummary } from '../github/types';

const CATEGORY_EMOJI: Record<string, string> = {
  'test-failure': '🧪',
  'lint-failure': '📏',
  'type-error': '🔤',
  'build-failure': '🏗️',
  'dependency-issue': '📦',
  'environment-issue': '⚙️',
  'unknown': '❓',
};

/**
 * Format a CI failure summary as a GitHub PR comment.
 * Root cause first, supporting evidence below, collapsible technical detail.
 */
export function formatCISummary(
  summary: CIFailureSummary,
  workflowName: string,
  workflowUrl?: string
): string {
  const emoji = CATEGORY_EMOJI[summary.category] || '❓';
  const confidenceLabel = summary.confidence === 'high' ? '🟢 High confidence'
    : summary.confidence === 'medium' ? '🟡 Medium confidence'
    : '🔴 Low confidence';

  let comment = `## ${emoji} AI CI/CD Agent — CI Failure Analysis\n\n`;
  comment += `**Workflow:** ${workflowUrl ? `[${workflowName}](${workflowUrl})` : workflowName}\n`;
  comment += `**Category:** \`${summary.category}\` | **Confidence:** ${confidenceLabel}\n\n`;

  // Root cause first (PRD §11)
  comment += `### 🎯 Root Cause\n\n`;
  comment += `${summary.rootCause}\n\n`;

  // Recommended next step
  comment += `### ✅ Recommended Next Step\n\n`;
  comment += `${summary.recommendation}\n\n`;

  // Log snippet (collapsed by default)
  if (summary.logSnippet) {
    comment += `<details>\n<summary>📋 Relevant Log Snippet</summary>\n\n`;
    comment += `\`\`\`\n${summary.logSnippet}\n\`\`\`\n\n`;
    comment += `</details>\n\n`;
  }

  // Technical detail (collapsed)
  if (summary.technicalDetail) {
    comment += `<details>\n<summary>🔍 Technical Details</summary>\n\n`;
    comment += `${summary.technicalDetail}\n\n`;
    comment += `</details>\n\n`;
  }

  comment += `---\n`;
  comment += `<sub>🤖 AI CI/CD Agent • This analysis was generated automatically. `;

  if (summary.confidence === 'low') {
    comment += `⚠️ **Low confidence** — the agent was unable to determine the root cause with certainty. Manual investigation recommended.`;
  }

  comment += `</sub>`;

  return comment;
}
