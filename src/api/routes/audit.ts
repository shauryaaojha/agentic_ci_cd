import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { queryAuditLogs } from '../../audit/logger';

export const auditRouter = Router();

auditRouter.use(requireAuth);

/**
 * Get paginated audit logs with filters.
 */
auditRouter.get('/:repoId?', async (req: Request, res: Response) => {
  const repoId = req.params.repoId as string | undefined;
  const actionType = req.query.actionType as string | undefined;
  const actor = req.query.actor as string | undefined;
  const from = req.query.from as string | undefined;
  const to = req.query.to as string | undefined;
  const limit = req.query.limit as string | undefined;
  const offset = req.query.offset as string | undefined;

  const result = await queryAuditLogs({
    repositoryId: repoId,
    actionType,
    actor,
    from: from ? new Date(from) : undefined,
    to: to ? new Date(to) : undefined,
    limit: limit ? parseInt(limit) : 50,
    offset: offset ? parseInt(offset) : 0,
  });

  res.json(result);
});
