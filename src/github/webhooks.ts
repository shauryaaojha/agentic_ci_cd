import { Request, Response, Router } from 'express';
import { verifyWebhookSignature } from '../security/encryption';
import { env } from '../config/env';
import { logger } from '../utils/logger';
import { WebhookError } from '../utils/errors';
import { enqueuePRReview, enqueueCIAnalysis } from '../queue/producers';
import type { PullRequestPayload, WorkflowRunPayload } from './types';

export const webhookRouter = Router();

/**
 * Middleware to validate GitHub webhook HMAC-SHA256 signatures.
 * All incoming webhooks MUST pass this check (PRD §9.1 AC3).
 */
function validateSignature(req: Request, _res: Response, next: Function) {
  const signature = req.headers['x-hub-signature-256'] as string;
  const event = req.headers['x-github-event'] as string;
  const deliveryId = req.headers['x-github-delivery'] as string;

  if (!signature) {
    logger.warn({ deliveryId }, 'Webhook received without signature');
    throw new WebhookError('Missing webhook signature');
  }

  // req.body is the raw buffer when using express.raw()
  const rawBody = (req as any).rawBody;
  if (!rawBody) {
    logger.warn({ deliveryId }, 'Webhook received without raw body');
    throw new WebhookError('Missing request body');
  }

  const isValid = verifyWebhookSignature(rawBody, signature, env.GITHUB_WEBHOOK_SECRET);
  if (!isValid) {
    logger.warn({ deliveryId, event }, 'Invalid webhook signature — rejecting');
    throw new WebhookError('Invalid webhook signature');
  }

  logger.info({ deliveryId, event }, 'Webhook signature verified');
  next();
}

/**
 * Main webhook endpoint.
 * Routes events to the appropriate job queue.
 */
webhookRouter.post('/github', validateSignature, async (req: Request, res: Response) => {
  const event = req.headers['x-github-event'] as string;
  const deliveryId = req.headers['x-github-delivery'] as string;
  const payload = req.body;

  logger.info({ event, deliveryId, action: payload.action }, 'Webhook received');

  try {
    switch (event) {
      case 'pull_request':
        await handlePullRequest(payload as PullRequestPayload, deliveryId);
        break;

      case 'workflow_run':
        await handleWorkflowRun(payload as WorkflowRunPayload, deliveryId);
        break;

      case 'installation':
        await handleInstallation(payload, deliveryId);
        break;

      case 'ping':
        logger.info({ deliveryId }, 'Ping event received — GitHub App is connected');
        break;

      default:
        logger.debug({ event, deliveryId }, 'Unhandled webhook event');
    }

    res.status(200).json({ status: 'ok', deliveryId });
  } catch (error) {
    if (error instanceof WebhookError) {
      res.status(401).json({ error: error.message });
      return;
    }
    logger.error({ error, event, deliveryId }, 'Webhook processing error');
    res.status(500).json({ error: 'Internal processing error' });
  }
});

/**
 * Handle pull_request events.
 * Trigger events: opened, synchronize, ready_for_review, reopened
 */
async function handlePullRequest(payload: PullRequestPayload, deliveryId: string) {
  const validActions = ['opened', 'synchronize', 'ready_for_review', 'reopened'];

  if (!validActions.includes(payload.action)) {
    logger.debug({ action: payload.action, deliveryId }, 'Skipping non-trigger PR action');
    return;
  }

  // Skip draft PRs unless they become ready
  if (payload.pull_request.draft && payload.action !== 'ready_for_review') {
    logger.debug({ deliveryId, pr: payload.number }, 'Skipping draft PR');
    return;
  }

  const jobData = {
    deliveryId,
    installationId: payload.installation!.id,
    repositoryId: payload.repository!.id,
    repositoryFullName: payload.repository!.full_name,
    repositoryOwner: payload.repository!.owner.login,
    repositoryName: payload.repository!.name,
    prNumber: payload.pull_request.number,
    prTitle: payload.pull_request.title,
    headSha: payload.pull_request.head.sha,
    baseSha: payload.pull_request.base.sha,
    action: payload.action,
    changedFiles: payload.pull_request.changed_files,
    senderLogin: payload.sender?.login || 'unknown',
  };

  await enqueuePRReview(jobData);
  logger.info(
    { pr: jobData.prNumber, repo: jobData.repositoryFullName, deliveryId },
    'PR review job enqueued'
  );
}

/**
 * Handle workflow_run events.
 * Only process completed runs with a 'failure' conclusion.
 */
async function handleWorkflowRun(payload: WorkflowRunPayload, deliveryId: string) {
  if (payload.action !== 'completed') {
    return;
  }

  if (payload.workflow_run.conclusion !== 'failure') {
    logger.debug(
      { conclusion: payload.workflow_run.conclusion, deliveryId },
      'Skipping non-failure workflow run'
    );
    return;
  }

  // Find associated PR number if any
  const prNumber = payload.workflow_run.pull_requests?.[0]?.number;

  const jobData = {
    deliveryId,
    installationId: payload.installation!.id,
    repositoryId: payload.repository!.id,
    repositoryFullName: payload.repository!.full_name,
    repositoryOwner: payload.repository!.owner.login,
    repositoryName: payload.repository!.name,
    workflowRunId: payload.workflow_run.id,
    workflowName: payload.workflow_run.name,
    headSha: payload.workflow_run.head_sha,
    headBranch: payload.workflow_run.head_branch,
    conclusion: payload.workflow_run.conclusion,
    logsUrl: payload.workflow_run.logs_url,
    htmlUrl: payload.workflow_run.html_url,
    prNumber,
    senderLogin: payload.sender?.login || 'unknown',
  };

  await enqueueCIAnalysis(jobData);
  logger.info(
    { workflowRunId: jobData.workflowRunId, repo: jobData.repositoryFullName, deliveryId },
    'CI analysis job enqueued'
  );
}

/**
 * Handle installation events (app installed/uninstalled).
 */
async function handleInstallation(payload: any, deliveryId: string) {
  logger.info(
    { action: payload.action, installationId: payload.installation?.id, deliveryId },
    'Installation event received'
  );
  // Installation management handled by settings API
}
