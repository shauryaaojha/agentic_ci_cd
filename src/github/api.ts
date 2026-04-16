import { getInstallationOctokit } from './app';
import { logger } from '../utils/logger';
import { GitHubApiError } from '../utils/errors';
import type { DiffFile, DiffHunk, DiffChange, ReviewCommentPayload, StatusCheckPayload } from './types';

// ============================================
// GitHub API Client
// ============================================

/**
 * Fetch the diff for a pull request as structured DiffFile objects.
 */
export async function fetchPRDiff(
  installationId: number,
  owner: string,
  repo: string,
  prNumber: number
): Promise<DiffFile[]> {
  try {
    const octokit = await getInstallationOctokit(installationId);

    const { data: files } = await octokit.rest.pulls.listFiles({
      owner,
      repo,
      pull_number: prNumber,
      per_page: 300,
    });

    return files.map((file: any) => ({
      filename: file.filename,
      status: file.status as DiffFile['status'],
      additions: file.additions,
      deletions: file.deletions,
      changes: file.changes,
      patch: file.patch,
      previousFilename: file.previous_filename,
      hunks: file.patch ? parsePatch(file.patch) : [],
    }));
  } catch (error: any) {
    logger.error({ error, owner, repo, prNumber }, 'Failed to fetch PR diff');
    throw new GitHubApiError(`Failed to fetch PR diff: ${error.message}`);
  }
}

/**
 * Fetch PR details.
 */
export async function fetchPRDetails(
  installationId: number,
  owner: string,
  repo: string,
  prNumber: number
) {
  try {
    const octokit = await getInstallationOctokit(installationId);
    const { data } = await octokit.rest.pulls.get({
      owner,
      repo,
      pull_number: prNumber,
    });
    return data;
  } catch (error: any) {
    logger.error({ error, owner, repo, prNumber }, 'Failed to fetch PR details');
    throw new GitHubApiError(`Failed to fetch PR details: ${error.message}`);
  }
}

/**
 * Fetch workflow run logs (compressed).
 */
export async function fetchWorkflowLogs(
  installationId: number,
  owner: string,
  repo: string,
  runId: number
): Promise<string> {
  try {
    const octokit = await getInstallationOctokit(installationId);

    // First try to get the failed jobs specifically
    const { data: jobs } = await octokit.rest.actions.listJobsForWorkflowRun({
      owner,
      repo,
      run_id: runId,
      filter: 'latest',
    });

    const failedJobs = jobs.jobs.filter((j: any) => j.conclusion === 'failure');
    const logParts: string[] = [];

    for (const job of failedJobs) {
      try {
        const { data: logData } = await octokit.rest.actions.downloadJobLogsForWorkflowRun({
          owner,
          repo,
          job_id: job.id,
        });
        logParts.push(`=== Job: ${job.name} ===\n${logData as string}`);
      } catch {
        // Fallback: include job step conclusions
        const failedSteps = job.steps?.filter((s: any) => s.conclusion === 'failure') || [];
        const stepInfo = failedSteps.map((s: any) => `Step "${s.name}": ${s.conclusion}`).join('\n');
        logParts.push(`=== Job: ${job.name} ===\n${stepInfo || 'No log data available'}`);
      }
    }

    return logParts.join('\n\n') || 'No failure logs could be retrieved.';
  } catch (error: any) {
    logger.error({ error, owner, repo, runId }, 'Failed to fetch workflow logs');
    throw new GitHubApiError(`Failed to fetch workflow logs: ${error.message}`);
  }
}

/**
 * Post inline review comments on a PR.
 */
export async function postReviewComments(
  installationId: number,
  owner: string,
  repo: string,
  prNumber: number,
  headSha: string,
  comments: ReviewCommentPayload[],
  summaryBody?: string,
  reviewEvent: 'COMMENT' | 'APPROVE' | 'REQUEST_CHANGES' = 'COMMENT'
) {
  try {
    const octokit = await getInstallationOctokit(installationId);

    if (comments.length > 0) {
      // Create a review with inline comments
      await octokit.rest.pulls.createReview({
        owner,
        repo,
        pull_number: prNumber,
        commit_id: headSha,
        event: reviewEvent,
        body: summaryBody || '🤖 **AI CI/CD Agent** — Review Complete',
        comments: comments.map((c) => ({
          path: c.path,
          line: c.line,
          side: c.side,
          body: c.body,
        })),
      });
    } else if (summaryBody) {
      // Post summary-only comment
      await octokit.rest.issues.createComment({
        owner,
        repo,
        issue_number: prNumber,
        body: summaryBody,
      });
    }

    logger.info(
      { owner, repo, prNumber, commentCount: comments.length },
      'Review comments posted'
    );
  } catch (error: any) {
    logger.error({ error, owner, repo, prNumber }, 'Failed to post review comments');
    throw new GitHubApiError(`Failed to post review comments: ${error.message}`);
  }
}

/**
 * Post a general comment on a PR (used for CI failure summaries).
 */
export async function postPRComment(
  installationId: number,
  owner: string,
  repo: string,
  prNumber: number,
  body: string
) {
  try {
    const octokit = await getInstallationOctokit(installationId);

    await octokit.rest.issues.createComment({
      owner,
      repo,
      issue_number: prNumber,
      body,
    });

    logger.info({ owner, repo, prNumber }, 'PR comment posted');
  } catch (error: any) {
    logger.error({ error, owner, repo, prNumber }, 'Failed to post PR comment');
    throw new GitHubApiError(`Failed to post PR comment: ${error.message}`);
  }
}

/**
 * Create or update a commit status check.
 */
export async function createStatusCheck(
  installationId: number,
  owner: string,
  repo: string,
  sha: string,
  status: StatusCheckPayload
) {
  try {
    const octokit = await getInstallationOctokit(installationId);

    await octokit.rest.repos.createCommitStatus({
      owner,
      repo,
      sha,
      state: status.state,
      target_url: status.target_url,
      description: status.description.substring(0, 140), // GitHub limit
      context: status.context || 'AI CI/CD Agent',
    });

    logger.info({ owner, repo, sha, state: status.state }, 'Status check created');
  } catch (error: any) {
    logger.error({ error, owner, repo, sha }, 'Failed to create status check');
    throw new GitHubApiError(`Failed to create status check: ${error.message}`);
  }
}

/**
 * Create a commit on a branch (used for auto-fix).
 */
export async function createFixCommit(
  installationId: number,
  owner: string,
  repo: string,
  branch: string,
  files: Array<{ path: string; content: string }>,
  message: string
): Promise<string> {
  try {
    const octokit = await getInstallationOctokit(installationId);

    // Get the current branch reference
    const { data: ref } = await octokit.rest.git.getRef({
      owner,
      repo,
      ref: `heads/${branch}`,
    });
    const baseSha = ref.object.sha;

    // Get the current commit and tree
    const { data: baseCommit } = await octokit.rest.git.getCommit({
      owner,
      repo,
      commit_sha: baseSha,
    });

    // Create blobs for each file
    const treeItems = await Promise.all(
      files.map(async (file) => {
        const { data: blob } = await octokit.rest.git.createBlob({
          owner,
          repo,
          content: Buffer.from(file.content).toString('base64'),
          encoding: 'base64',
        });
        return {
          path: file.path,
          mode: '100644' as const,
          type: 'blob' as const,
          sha: blob.sha,
        };
      })
    );

    // Create new tree
    const { data: newTree } = await octokit.rest.git.createTree({
      owner,
      repo,
      base_tree: baseCommit.tree.sha,
      tree: treeItems,
    });

    // Create commit
    const { data: newCommit } = await octokit.rest.git.createCommit({
      owner,
      repo,
      message,
      tree: newTree.sha,
      parents: [baseSha],
    });

    // Update branch reference
    await octokit.rest.git.updateRef({
      owner,
      repo,
      ref: `heads/${branch}`,
      sha: newCommit.sha,
    });

    logger.info(
      { owner, repo, branch, sha: newCommit.sha, fileCount: files.length },
      'Fix commit created'
    );

    return newCommit.sha;
  } catch (error: any) {
    logger.error({ error, owner, repo, branch }, 'Failed to create fix commit');
    throw new GitHubApiError(`Failed to create fix commit: ${error.message}`);
  }
}

/**
 * Fetch existing bot comments on a PR (for deduplication).
 */
export async function fetchExistingBotComments(
  installationId: number,
  owner: string,
  repo: string,
  prNumber: number
): Promise<Array<{ id: number; body: string }>> {
  try {
    const octokit = await getInstallationOctokit(installationId);

    const { data: comments } = await octokit.rest.issues.listComments({
      owner,
      repo,
      issue_number: prNumber,
      per_page: 100,
    });

    // Filter for comments posted by the bot
    return comments
      .filter((c: any) => c.user?.type === 'Bot' && c.body?.includes('AI CI/CD Agent'))
      .map((c: any) => ({ id: c.id, body: c.body || '' }));
  } catch (error: any) {
    logger.warn({ error, owner, repo, prNumber }, 'Failed to fetch existing comments');
    return [];
  }
}

/**
 * Fetch file content from a specific SHA.
 */
export async function fetchFileContent(
  installationId: number,
  owner: string,
  repo: string,
  path: string,
  ref: string
): Promise<string | null> {
  try {
    const octokit = await getInstallationOctokit(installationId);
    const { data } = await octokit.rest.repos.getContent({
      owner,
      repo,
      path,
      ref,
    });

    if ('content' in data && data.encoding === 'base64') {
      return Buffer.from(data.content, 'base64').toString('utf-8');
    }
    return null;
  } catch {
    return null;
  }
}

// ============================================
// Helpers
// ============================================

/**
 * Parse a unified diff patch into structured hunks.
 */
function parsePatch(patch: string): DiffHunk[] {
  const hunks: DiffHunk[] = [];
  const lines = patch.split('\n');
  let currentHunk: DiffHunk | null = null;
  let lineNumber = 0;

  for (const line of lines) {
    const hunkHeader = line.match(/^@@\s+-(\d+)(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s+@@(.*)/);

    if (hunkHeader) {
      if (currentHunk) hunks.push(currentHunk);
      lineNumber = parseInt(hunkHeader[2], 10);
      currentHunk = {
        header: line,
        startLine: lineNumber,
        endLine: lineNumber,
        changes: [],
        context: hunkHeader[3]?.trim() || '',
      };
      continue;
    }

    if (!currentHunk) continue;

    if (line.startsWith('+')) {
      currentHunk.changes.push({
        type: 'add',
        lineNumber,
        content: line.substring(1),
      });
      currentHunk.endLine = lineNumber;
      lineNumber++;
    } else if (line.startsWith('-')) {
      currentHunk.changes.push({
        type: 'delete',
        lineNumber,
        content: line.substring(1),
      });
    } else {
      currentHunk.changes.push({
        type: 'context',
        lineNumber,
        content: line.startsWith(' ') ? line.substring(1) : line,
      });
      lineNumber++;
    }
  }

  if (currentHunk) hunks.push(currentHunk);

  return hunks;
}
