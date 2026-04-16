import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { validate } from '../middleware/validate';
import { requireAuth } from '../middleware/auth';
import { logAuditEvent } from '../../audit/logger';
import { logger } from '../../utils/logger';

const prisma = new PrismaClient();
export const settingsRouter = Router();

// All settings routes require auth
settingsRouter.use(requireAuth);

// --- Schemas ---

const updateSettingsSchema = z.object({
  prReviewEnabled: z.boolean().optional(),
  ciAnalysisEnabled: z.boolean().optional(),
  fixSuggestionsEnabled: z.boolean().optional(),
  testGenerationEnabled: z.boolean().optional(),
  autoFixEnabled: z.boolean().optional(),
  reviewIntensity: z.enum(['MINIMAL', 'STANDARD', 'THOROUGH']).optional(),
  commentStyle: z.enum(['INLINE_ONLY', 'SUMMARY_FIRST', 'MIXED']).optional(),
  maxCommentsPerPr: z.number().min(1).max(100).optional(),
  postEmptyReview: z.boolean().optional(),
  preferredProvider: z.string().nullable().optional(),
  fallbackProvider: z.string().nullable().optional(),
  preferredModel: z.string().nullable().optional(),
  maxCostPerTask: z.number().min(0).max(100).optional(),
  maxCostPerMonth: z.number().min(0).max(10000).optional(),
  excludedPatterns: z.array(z.string()).optional(),
  autoFixRequiresApproval: z.boolean().optional(),
  autoFixCategories: z.array(z.string()).optional(),
  autoFixMaxRetries: z.number().min(1).max(10).optional(),
});

// --- Routes ---

/**
 * List all repositories with their settings.
 */
settingsRouter.get('/repos', async (_req: Request, res: Response) => {
  const repos = await prisma.repository.findMany({
    include: {
      settings: true,
      installation: true,
      _count: {
        select: {
          pullRequestJobs: true,
          ciJobs: true,
        },
      },
    },
    orderBy: { updatedAt: 'desc' },
  });

  res.json({ repos });
});

/**
 * Get settings for a specific repository.
 */
settingsRouter.get('/repos/:repoId', async (req: Request, res: Response) => {
  const repoId = req.params.repoId as string;

  const repo = await prisma.repository.findUnique({
    where: { id: repoId },
    include: {
      settings: true,
      installation: true,
    },
  });

  if (!repo) {
    res.status(404).json({ error: 'Repository not found' });
    return;
  }

  res.json({ repo });
});

/**
 * Update settings for a repository.
 */
settingsRouter.put(
  '/repos/:repoId',
  validate(updateSettingsSchema),
  async (req: Request, res: Response) => {
    const repoId = req.params.repoId as string;

    const repo = await prisma.repository.findUnique({ where: { id: repoId } });
    if (!repo) {
      res.status(404).json({ error: 'Repository not found' });
      return;
    }

    const settings = await prisma.repoSettings.upsert({
      where: { repositoryId: repoId },
      update: req.body,
      create: { repositoryId: repoId, ...req.body },
    });

    // Audit log (PRD §9.8 AC3)
    await logAuditEvent({
      repositoryId: repoId,
      actionType: 'SETTINGS_CHANGE',
      actor: (req as any).userId || 'unknown',
      description: `Settings updated: ${Object.keys(req.body).join(', ')}`,
      payload: req.body,
    });

    res.json({ settings });
  }
);

/**
 * Get job history for a repository.
 */
settingsRouter.get('/repos/:repoId/jobs', async (req: Request, res: Response) => {
  const repoId = req.params.repoId as string;
  const limit = parseInt(req.query.limit as string || '20');
  const offset = parseInt(req.query.offset as string || '0');
  const type = req.query.type as string | undefined;

  let prJobs: any[] = [];
  let ciJobs: any[] = [];

  if (!type || type === 'pr') {
    prJobs = await prisma.pullRequestJob.findMany({
      where: { repositoryId: repoId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: offset,
      include: {
        reviewComments: { select: { id: true, category: true, confidence: true, accepted: true } },
      },
    });
  }

  if (!type || type === 'ci') {
    ciJobs = await prisma.ciJob.findMany({
      where: { repositoryId: repoId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: offset,
    });
  }

  res.json({ prJobs, ciJobs });
});
