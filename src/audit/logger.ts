import { PrismaClient, ActionType } from '@prisma/client';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

interface AuditEvent {
  repositoryId?: string;
  actionType: keyof typeof ActionType;
  actor: string;
  description?: string;
  payload?: unknown;
  costUsd?: number;
  tokenCount?: number;
}

/**
 * Log a structured audit event.
 * All AI actions are logged with timestamp, actor, and payload hash.
 */
export async function logAuditEvent(event: AuditEvent): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        repositoryId: event.repositoryId || null,
        actionType: event.actionType as ActionType,
        actor: event.actor,
        description: event.description,
        payloadJson: event.payload ? JSON.parse(JSON.stringify(event.payload)) : null,
        costUsd: event.costUsd,
        tokenCount: event.tokenCount,
      },
    });

    logger.debug(
      { action: event.actionType, actor: event.actor, repoId: event.repositoryId },
      'Audit event logged'
    );
  } catch (error) {
    // Audit logging should never crash the app
    logger.error({ error, event: event.actionType }, 'Failed to log audit event');
  }
}

/**
 * Query audit logs with filters.
 */
export async function queryAuditLogs(options: {
  repositoryId?: string;
  actionType?: string;
  actor?: string;
  from?: Date;
  to?: Date;
  limit?: number;
  offset?: number;
}) {
  const where: any = {};

  if (options.repositoryId) where.repositoryId = options.repositoryId;
  if (options.actionType) where.actionType = options.actionType;
  if (options.actor) where.actor = options.actor;
  if (options.from || options.to) {
    where.createdAt = {};
    if (options.from) where.createdAt.gte = options.from;
    if (options.to) where.createdAt.lte = options.to;
  }

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: options.limit || 50,
      skip: options.offset || 0,
    }),
    prisma.auditLog.count({ where }),
  ]);

  return { logs, total };
}
