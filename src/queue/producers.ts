import { getPRReviewQueue, getCIAnalysisQueue, getAutoFixQueue } from './connection';
import { logger } from '../utils/logger';
import { CONSTANTS } from '../config/constants';

// ============================================
// Job Data Interfaces
// ============================================

export interface PRReviewJobData {
  deliveryId: string;
  installationId: number;
  repositoryId: number;
  repositoryFullName: string;
  repositoryOwner: string;
  repositoryName: string;
  prNumber: number;
  prTitle: string;
  headSha: string;
  baseSha: string;
  action: string;
  changedFiles: number;
  senderLogin: string;
}

export interface CIAnalysisJobData {
  deliveryId: string;
  installationId: number;
  repositoryId: number;
  repositoryFullName: string;
  repositoryOwner: string;
  repositoryName: string;
  workflowRunId: number;
  workflowName: string;
  headSha: string;
  headBranch: string;
  conclusion: string;
  logsUrl: string;
  htmlUrl: string;
  prNumber?: number;
  senderLogin: string;
}

export interface AutoFixJobData {
  installationId: number;
  repositoryOwner: string;
  repositoryName: string;
  repositoryFullName: string;
  prNumber: number;
  headSha: string;
  branch: string;
  failureCategory: string;
  logSnippet: string;
  rootCause: string;
  pipelineId: string;
  attempt: number;
}

// ============================================
// Job Producers
// ============================================

/**
 * Enqueue a PR review job.
 */
export async function enqueuePRReview(data: PRReviewJobData) {
  const queue = getPRReviewQueue();
  const jobId = `pr-${data.repositoryFullName}-${data.prNumber}-${data.headSha.substring(0, 7)}`;

  const job = await queue.add('review', data, {
    jobId,
    priority: data.changedFiles > CONSTANTS.MAX_FILES_PER_BATCH ? 2 : 1,
    delay: 0,
  });

  logger.info(
    { jobId: job.id, pr: data.prNumber, repo: data.repositoryFullName },
    'PR review job enqueued'
  );

  return job;
}

/**
 * Enqueue a CI analysis job.
 */
export async function enqueueCIAnalysis(data: CIAnalysisJobData) {
  const queue = getCIAnalysisQueue();
  const jobId = `ci-${data.repositoryFullName}-${data.workflowRunId}`;

  const job = await queue.add('analyze', data, {
    jobId,
    priority: 1,
    delay: 0,
  });

  logger.info(
    { jobId: job.id, workflowRunId: data.workflowRunId, repo: data.repositoryFullName },
    'CI analysis job enqueued'
  );

  return job;
}

/**
 * Enqueue an auto-fix job (part of the full loop).
 */
export async function enqueueAutoFix(data: AutoFixJobData) {
  const queue = getAutoFixQueue();
  const jobId = `fix-${data.repositoryFullName}-${data.prNumber}-attempt-${data.attempt}`;

  const job = await queue.add('auto-fix', data, {
    jobId,
    priority: 1,
    delay: 2000, // Small delay to let CI settle
  });

  logger.info(
    { jobId: job.id, pr: data.prNumber, attempt: data.attempt },
    'Auto-fix job enqueued'
  );

  return job;
}
