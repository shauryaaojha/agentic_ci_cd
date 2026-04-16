import { Worker, Job } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import { getRedisConnection, QUEUE_NAMES } from './connection';
import type { PRReviewJobData, CIAnalysisJobData, AutoFixJobData } from './producers';
import { logger } from '../utils/logger';
import { CONSTANTS } from '../config/constants';

// GitHub API
import { fetchPRDiff, fetchWorkflowLogs, postReviewComments, postPRComment, createStatusCheck, createFixCommit } from '../github/api';

// Engines
import { buildContext } from '../engine/context-builder';
import { reviewPR } from '../engine/review';
import { analyzeCIFailure } from '../engine/ci-analyzer';
import { suggestFixes } from '../engine/fix-suggester';
import { generateTests } from '../engine/test-generator';
import { recordFeedback, getRepoPatterns } from '../engine/learning';

// Providers
import { routeAndExecute } from '../providers/router';

// Policy
import { checkCostCap, recordCost } from '../policy/cost';
import { filterExcludedFiles } from '../policy/exclusions';
import { deduplicateFindings } from '../policy/deduplication';

// Formatters
import { formatReviewComments, formatReviewSummary } from '../formatter/review-comment';
import { formatCISummary } from '../formatter/ci-summary';
import { formatPatch } from '../formatter/patch';

// Security
import { scanAndRedact } from '../security/secret-scanner';

// Audit
import { logAuditEvent } from '../audit/logger';

const prisma = new PrismaClient();

// ============================================
// PR Review Worker
// ============================================

export function createPRReviewWorker() {
  const worker = new Worker<PRReviewJobData>(
    QUEUE_NAMES.PR_REVIEW,
    async (job: Job<PRReviewJobData>) => {
      const data = job.data;
      const log = logger.child({ jobId: job.id, pr: data.prNumber, repo: data.repositoryFullName });

      log.info('Starting PR review job');

      // 1. Ensure repo exists in DB
      const repo = await ensureRepository(data);
      const settings = await getRepoSettings(repo.id);

      if (!settings.prReviewEnabled) {
        log.info('PR review disabled for this repo — skipping');
        return { skipped: true, reason: 'disabled' };
      }

      // 2. Create job record
      const prJob = await prisma.pullRequestJob.create({
        data: {
          repositoryId: repo.id,
          prNumber: data.prNumber,
          prTitle: data.prTitle,
          headSha: data.headSha,
          baseSha: data.baseSha,
          status: 'PROCESSING',
          startedAt: new Date(),
        },
      });

      // 3. Post pending status check
      await createStatusCheck(data.installationId, data.repositoryOwner, data.repositoryName, data.headSha, {
        state: 'pending',
        description: 'AI review in progress...',
        context: 'AI CI/CD Agent / Review',
      });

      try {
        // 4. Check cost cap
        await checkCostCap(repo.id, settings.maxCostPerTask, settings.maxCostPerMonth);

        // 5. Fetch and filter diff
        const allFiles = await fetchPRDiff(data.installationId, data.repositoryOwner, data.repositoryName, data.prNumber);
        const files = filterExcludedFiles(allFiles, settings.excludedPatterns);

        if (files.length === 0) {
          log.info('No reviewable files after exclusions');
          await completeJob(prJob.id, data, 'No reviewable files found.', settings);
          return { findings: 0 };
        }

        // 6. Build context
        const context = buildContext(files, {
          maxTokens: CONSTANTS.MAX_PROMPT_TOKENS,
          contextLines: CONSTANTS.CONTEXT_LINES_AROUND_CHANGE,
          maxFileSize: CONSTANTS.MAX_FILE_SIZE_BYTES,
        });

        // 7. Get learning patterns for this repo
        const patterns = await getRepoPatterns(repo.id);

        // 8. Run PR review via model router
        const reviewResult = await routeAndExecute('pr-review', {
          task: 'pr-review',
          context: context.prompt,
          intensity: settings.reviewIntensity,
          patterns,
          repoLanguage: repo.language,
        }, repo.id);

        // 9. Parse and deduplicate findings
        let findings = reviewResult.findings;
        findings = deduplicateFindings(findings);

        // 10. Enforce max comment threshold
        const maxComments = settings.maxCommentsPerPr || CONSTANTS.MAX_COMMENTS_PER_PR;
        if (findings.length > maxComments) {
          findings = findings.slice(0, maxComments);
        }

        // 11. Format comments
        const comments = formatReviewComments(findings);
        const summary = formatReviewSummary(findings, data.prNumber, data.prTitle || '');

        // 12. Determine Review State & Post to GitHub
        // If there are high confidence issues, block the PR merge via REQUEST_CHANGES
        const reviewEvent = findings.some((f) => f.confidence === 'high') 
          ? 'REQUEST_CHANGES' 
          : 'COMMENT';

        await postReviewComments(
          data.installationId,
          data.repositoryOwner,
          data.repositoryName,
          data.prNumber,
          data.headSha,
          comments,
          summary,
          reviewEvent
        );

        // 13. Post empty review if configured
        if (findings.length === 0 && settings.postEmptyReview) {
          await postPRComment(
            data.installationId,
            data.repositoryOwner,
            data.repositoryName,
            data.prNumber,
            '✅ **AI CI/CD Agent** — No issues found. This PR looks good!'
          );
        }

        // 14. Generate test suggestions if enabled
        if (settings.testGenerationEnabled && files.length > 0) {
          try {
            const tests = await generateTests(files, context, repo.id);
            if (tests.length > 0) {
              const testComment = tests.map((t) =>
                `### 🧪 Suggested test for \`${t.targetFunction}\`\n\n\`\`\`${t.language}\n${t.code}\n\`\`\``
              ).join('\n\n---\n\n');

              await postPRComment(
                data.installationId,
                data.repositoryOwner,
                data.repositoryName,
                data.prNumber,
                `## 🧪 AI CI/CD Agent — Test Suggestions\n\n${testComment}`
              );
            }
          } catch (err) {
            log.warn({ error: err }, 'Test generation failed — continuing');
          }
        }

        // 15. Record cost
        await recordCost(repo.id, reviewResult.usage);

        // 16. Update job record
        await prisma.pullRequestJob.update({
          where: { id: prJob.id },
          data: {
            status: 'COMPLETED',
            provider: reviewResult.usage.provider,
            model: reviewResult.usage.model,
            tokenCount: reviewResult.usage.totalTokens,
            promptTokens: reviewResult.usage.promptTokens,
            completionTokens: reviewResult.usage.completionTokens,
            costUsd: reviewResult.usage.costUsd,
            completedAt: new Date(),
          },
        });

        // 17. Save review comments to DB
        for (const finding of findings) {
          await prisma.reviewComment.create({
            data: {
              prJobId: prJob.id,
              filePath: finding.filePath,
              lineNumber: finding.lineNumber,
              category: finding.category,
              body: finding.summary,
              suggestion: finding.recommendation,
              confidence: finding.confidence.toUpperCase() as any,
            },
          });
        }

        // 18. Update status check
        await createStatusCheck(data.installationId, data.repositoryOwner, data.repositoryName, data.headSha, {
          state: findings.some((f) => f.confidence === 'high') ? 'failure' : 'success',
          description: `${findings.length} finding(s) — ${findings.filter((f) => f.confidence === 'high').length} high confidence`,
          context: 'AI CI/CD Agent / Review',
        });

        // 19. Audit log
        await logAuditEvent({
          repositoryId: repo.id,
          actionType: 'PR_REVIEW',
          actor: 'ai-agent',
          description: `Reviewed PR #${data.prNumber}: ${findings.length} findings`,
          costUsd: reviewResult.usage.costUsd,
          tokenCount: reviewResult.usage.totalTokens,
        });

        log.info({ findings: findings.length, cost: reviewResult.usage.costUsd }, 'PR review completed');
        return { findings: findings.length, cost: reviewResult.usage.costUsd };

      } catch (error: any) {
        log.error({ error }, 'PR review job failed');

        await prisma.pullRequestJob.update({
          where: { id: prJob.id },
          data: {
            status: 'FAILED',
            errorMessage: error.message,
            completedAt: new Date(),
          },
        });

        await createStatusCheck(data.installationId, data.repositoryOwner, data.repositoryName, data.headSha, {
          state: 'error',
          description: 'AI review encountered an error',
          context: 'AI CI/CD Agent / Review',
        });

        throw error;
      }
    },
    {
      connection: getRedisConnection(),
      concurrency: 5,
      limiter: { max: 10, duration: 60000 },
    }
  );

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, error: err }, 'PR review worker: job failed');
  });

  worker.on('completed', (job) => {
    logger.info({ jobId: job.id }, 'PR review worker: job completed');
  });

  return worker;
}

// ============================================
// CI Analysis Worker
// ============================================

export function createCIAnalysisWorker() {
  const worker = new Worker<CIAnalysisJobData>(
    QUEUE_NAMES.CI_ANALYSIS,
    async (job: Job<CIAnalysisJobData>) => {
      const data = job.data;
      const log = logger.child({ jobId: job.id, workflowRunId: data.workflowRunId, repo: data.repositoryFullName });

      log.info('Starting CI analysis job');

      const repo = await ensureRepository(data);
      const settings = await getRepoSettings(repo.id);

      if (!settings.ciAnalysisEnabled) {
        log.info('CI analysis disabled for this repo — skipping');
        return { skipped: true, reason: 'disabled' };
      }

      const ciJob = await prisma.ciJob.create({
        data: {
          repositoryId: repo.id,
          workflowRunId: data.workflowRunId,
          workflowName: data.workflowName,
          prNumber: data.prNumber,
          status: 'PROCESSING',
          startedAt: new Date(),
        },
      });

      try {
        // 1. Check cost cap
        await checkCostCap(repo.id, settings.maxCostPerTask, settings.maxCostPerMonth);

        // 2. Fetch and redact logs
        const rawLogs = await fetchWorkflowLogs(data.installationId, data.repositoryOwner, data.repositoryName, data.workflowRunId);
        const { redactedText: logs, detectedTypes } = scanAndRedact(rawLogs);

        if (detectedTypes.length > 0) {
          log.warn({ detectedTypes }, 'Secrets redacted from CI logs');
        }

        // 3. Analyze failure
        const result = await routeAndExecute('ci-analysis', {
          task: 'ci-analysis',
          context: logs,
          workflowName: data.workflowName,
          repoLanguage: repo.language,
        }, repo.id);

        const summary = result.ciSummary;

        // 4. Format and post
        const formattedSummary = formatCISummary(summary, data.workflowName || 'CI', data.htmlUrl);

        if (data.prNumber) {
          await postPRComment(
            data.installationId,
            data.repositoryOwner,
            data.repositoryName,
            data.prNumber,
            formattedSummary
          );
        }

        // 5. Generate fix suggestions if enabled
        if (settings.fixSuggestionsEnabled && summary.category) {
          try {
            const fixes = await suggestFixes(summary, logs, repo.id);
            if (fixes.length > 0) {
              const patchComment = fixes.map((f) => formatPatch(f)).join('\n\n---\n\n');
              if (data.prNumber) {
                await postPRComment(
                  data.installationId,
                  data.repositoryOwner,
                  data.repositoryName,
                  data.prNumber,
                  `## 🔧 AI CI/CD Agent — Suggested Fixes\n\n${patchComment}`
                );
              }

              // 6. Auto-fix loop if enabled
              if (settings.autoFixEnabled && data.prNumber) {
                const { enqueueAutoFix } = await import('./producers');
                await enqueueAutoFix({
                  installationId: data.installationId,
                  repositoryOwner: data.repositoryOwner,
                  repositoryName: data.repositoryName,
                  repositoryFullName: data.repositoryFullName,
                  prNumber: data.prNumber,
                  headSha: data.headSha,
                  branch: data.headBranch,
                  failureCategory: summary.category,
                  logSnippet: summary.logSnippet,
                  rootCause: summary.rootCause,
                  pipelineId: ciJob.id,
                  attempt: 1,
                });
              }
            }
          } catch (err) {
            log.warn({ error: err }, 'Fix suggestion generation failed');
          }
        }

        // 7. Record cost and update job
        await recordCost(repo.id, result.usage);

        await prisma.ciJob.update({
          where: { id: ciJob.id },
          data: {
            status: 'COMPLETED',
            failureCategory: mapFailureCategory(summary.category),
            rootCause: summary.rootCause,
            recommendation: summary.recommendation,
            logSnippet: summary.logSnippet.substring(0, 5000),
            provider: result.usage.provider,
            model: result.usage.model,
            tokenCount: result.usage.totalTokens,
            promptTokens: result.usage.promptTokens,
            completionTokens: result.usage.completionTokens,
            costUsd: result.usage.costUsd,
            completedAt: new Date(),
          },
        });

        // 8. Audit log
        await logAuditEvent({
          repositoryId: repo.id,
          actionType: 'CI_ANALYSIS',
          actor: 'ai-agent',
          description: `Analyzed CI failure: ${summary.category} — ${summary.rootCause.substring(0, 100)}`,
          costUsd: result.usage.costUsd,
          tokenCount: result.usage.totalTokens,
        });

        log.info({ category: summary.category, cost: result.usage.costUsd }, 'CI analysis completed');
        return { category: summary.category, cost: result.usage.costUsd };

      } catch (error: any) {
        log.error({ error }, 'CI analysis job failed');

        await prisma.ciJob.update({
          where: { id: ciJob.id },
          data: {
            status: 'FAILED',
            errorMessage: error.message,
            completedAt: new Date(),
          },
        });

        throw error;
      }
    },
    {
      connection: getRedisConnection(),
      concurrency: 5,
      limiter: { max: 10, duration: 60000 },
    }
  );

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, error: err }, 'CI analysis worker: job failed');
  });

  return worker;
}

// ============================================
// Auto-Fix Worker (Full Loop)
// ============================================

export function createAutoFixWorker() {
  const worker = new Worker<AutoFixJobData>(
    QUEUE_NAMES.AUTO_FIX,
    async (job: Job<AutoFixJobData>) => {
      const data = job.data;
      const log = logger.child({ jobId: job.id, pr: data.prNumber, attempt: data.attempt });

      log.info('Starting auto-fix job');

      if (data.attempt > CONSTANTS.AUTOFIX.MAX_RETRIES) {
        log.warn('Max auto-fix attempts reached — stopping');
        return { stopped: true, reason: 'max_attempts' };
      }

      try {
        // 1. Generate fix via LLM
        const fixResult = await routeAndExecute('fix-generation', {
          task: 'fix-generation',
          context: data.logSnippet,
          rootCause: data.rootCause,
          failureCategory: data.failureCategory,
        }, undefined);

        if (!fixResult.fixes || fixResult.fixes.length === 0) {
          log.info('No auto-fixable patches generated');
          return { fixed: false };
        }

        // 2. Apply fix via commit
        const filesToCommit = fixResult.fixes.map((f: any) => ({
          path: f.filePath,
          content: f.fixedCode,
        }));

        const commitSha = await createFixCommit(
          data.installationId,
          data.repositoryOwner,
          data.repositoryName,
          data.branch,
          filesToCommit,
          `🤖 AI CI/CD Agent: Auto-fix for ${data.failureCategory}\n\nRoot cause: ${data.rootCause}\nAttempt: ${data.attempt}`
        );

        // 3. Post comment about the fix
        await postPRComment(
          data.installationId,
          data.repositoryOwner,
          data.repositoryName,
          data.prNumber,
          `## 🤖 AI CI/CD Agent — Auto-Fix Applied\n\n**Attempt ${data.attempt}** | Commit: \`${commitSha.substring(0, 7)}\`\n\n**Root cause:** ${data.rootCause}\n\n**Files fixed:** ${filesToCommit.map((f: any) => `\`${f.path}\``).join(', ')}\n\n> ⚠️ This fix was generated by AI. Please review the changes carefully before merging.`
        );

        // 4. Audit log
        await logAuditEvent({
          actionType: 'FIX_COMMIT',
          actor: 'ai-agent',
          description: `Auto-fix commit ${commitSha.substring(0, 7)} for PR #${data.prNumber}: ${data.failureCategory}`,
          costUsd: fixResult.usage?.costUsd,
          tokenCount: fixResult.usage?.totalTokens,
        });

        log.info({ commitSha, files: filesToCommit.length }, 'Auto-fix applied');
        return { fixed: true, commitSha };

      } catch (error: any) {
        log.error({ error }, 'Auto-fix job failed');
        throw error;
      }
    },
    {
      connection: getRedisConnection(),
      concurrency: 2,
    }
  );

  return worker;
}

// ============================================
// Helpers
// ============================================

async function ensureRepository(data: { repositoryId: number; repositoryFullName: string; repositoryOwner: string; repositoryName: string; installationId: number }) {
  let repo = await prisma.repository.findUnique({
    where: { githubRepoId: data.repositoryId },
  });

  if (!repo) {
    repo = await prisma.repository.create({
      data: {
        githubRepoId: data.repositoryId,
        owner: data.repositoryOwner,
        name: data.repositoryName,
        fullName: data.repositoryFullName,
      },
    });

    // Create default settings
    await prisma.repoSettings.create({
      data: { repositoryId: repo.id },
    });

    // Create installation record
    await prisma.installation.create({
      data: {
        repositoryId: repo.id,
        githubInstallationId: data.installationId,
      },
    });
  }

  return repo;
}

async function getRepoSettings(repoId: string) {
  let settings = await prisma.repoSettings.findUnique({
    where: { repositoryId: repoId },
  });

  if (!settings) {
    settings = await prisma.repoSettings.create({
      data: { repositoryId: repoId },
    });
  }

  return settings;
}

function mapFailureCategory(category: string): any {
  const map: Record<string, string> = {
    'test-failure': 'TEST_FAILURE',
    'lint-failure': 'LINT_FAILURE',
    'type-error': 'TYPE_ERROR',
    'build-failure': 'BUILD_FAILURE',
    'dependency-issue': 'DEPENDENCY_ISSUE',
    'environment-issue': 'ENVIRONMENT_ISSUE',
  };
  return map[category] || 'UNKNOWN';
}

async function completeJob(jobId: string, data: PRReviewJobData, message: string, settings: any) {
  await prisma.pullRequestJob.update({
    where: { id: jobId },
    data: { status: 'COMPLETED', completedAt: new Date() },
  });

  if (settings.postEmptyReview) {
    await postPRComment(
      data.installationId,
      data.repositoryOwner,
      data.repositoryName,
      data.prNumber,
      `✅ **AI CI/CD Agent** — ${message}`
    );
  }

  await createStatusCheck(data.installationId, data.repositoryOwner, data.repositoryName, data.headSha, {
    state: 'success',
    description: message,
    context: 'AI CI/CD Agent / Review',
  });
}
