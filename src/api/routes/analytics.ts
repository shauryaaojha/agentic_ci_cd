import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { getCostAnalytics, getCostRecommendations } from '../../policy/cost';
import { getLearningStats, recordFeedback } from '../../engine/learning';
import { validate } from '../middleware/validate';
import { z } from 'zod';

export const analyticsRouter = Router();

analyticsRouter.use(requireAuth);

/**
 * Get cost analytics for a repository.
 */
analyticsRouter.get('/cost/:repoId', async (req: Request, res: Response) => {
  const repoId = req.params.repoId as string;
  const days = parseInt(req.query.days as string || '30');

  const analytics = await getCostAnalytics(repoId, days);
  const recommendations = await getCostRecommendations(repoId);

  res.json({ analytics, recommendations });
});

/**
 * Get learning statistics for a repository.
 */
analyticsRouter.get('/learning/:repoId', async (req: Request, res: Response) => {
  const repoId = req.params.repoId as string;
  const stats = await getLearningStats(repoId);
  res.json({ stats });
});

/**
 * Submit feedback on a review comment (for the learning system).
 */
const feedbackSchema = z.object({
  reviewCommentId: z.string(),
  feedbackType: z.enum(['ACCEPTED', 'REJECTED', 'DISMISSED', 'MODIFIED']),
  modifiedContent: z.string().optional(),
});

analyticsRouter.post('/feedback', validate(feedbackSchema), async (req: Request, res: Response) => {
  await recordFeedback(req.body);
  res.json({ message: 'Feedback recorded' });
});
