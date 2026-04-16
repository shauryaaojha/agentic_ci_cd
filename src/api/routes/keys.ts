import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { validate } from '../middleware/validate';
import { requireAuth } from '../middleware/auth';
import { encrypt, maskKey, getKeyPrefix } from '../../security/encryption';
import { env } from '../../config/env';
import { logAuditEvent } from '../../audit/logger';
import { sensitiveRateLimiter } from '../../security/rate-limiter';
import { logger } from '../../utils/logger';

const prisma = new PrismaClient();
export const keysRouter = Router();

keysRouter.use(requireAuth);
keysRouter.use(sensitiveRateLimiter);

// --- Schemas ---

const addKeySchema = z.object({
  providerId: z.string(),
  apiKey: z.string().min(10),
});

// --- Routes ---

/**
 * List all API keys (masked).
 * PRD §9.7 AC1: Keys are masked immediately.
 */
keysRouter.get('/', async (req: Request, res: Response) => {
  const userId = (req as any).userId as string;

  const keys = await prisma.apiKeyVaultEntry.findMany({
    where: { userId, isActive: true },
    include: { provider: true },
    orderBy: { createdAt: 'desc' },
  });

  // Never return the actual encrypted key
  const maskedKeys = keys.map((k) => ({
    id: k.id,
    provider: k.provider.displayName,
    providerId: k.providerId,
    keyPrefix: k.keyPrefix,
    maskedKey: k.keyPrefix + '•'.repeat(16),
    lastUsedAt: k.lastUsedAt,
    createdAt: k.createdAt,
  }));

  res.json({ keys: maskedKeys });
});

/**
 * Add a new API key.
 * PRD §9.7: Keys stored encrypted at rest, never logged.
 */
keysRouter.post('/', validate(addKeySchema), async (req: Request, res: Response) => {
  const userId = (req as any).userId as string;
  const { providerId, apiKey } = req.body;

  // Verify provider exists
  const provider = await prisma.modelProvider.findUnique({ where: { id: providerId } });
  if (!provider) {
    res.status(404).json({ error: 'Provider not found' });
    return;
  }

  // Encrypt the key
  const encryptedKey = encrypt(apiKey, env.ENCRYPTION_KEY);
  const prefix = getKeyPrefix(apiKey);

  // Upsert (one key per user per provider)
  const entry = await prisma.apiKeyVaultEntry.upsert({
    where: {
      userId_providerId: { userId, providerId },
    },
    update: {
      encryptedKey,
      keyPrefix: prefix,
      isActive: true,
      updatedAt: new Date(),
    },
    create: {
      userId,
      providerId,
      encryptedKey,
      keyPrefix: prefix,
    },
  });

  // Audit log
  await logAuditEvent({
    actionType: 'KEY_UPDATE',
    actor: userId,
    description: `API key updated for provider: ${provider.name}`,
  });

  logger.info({ userId, provider: provider.name }, 'API key stored (encrypted)');

  res.status(201).json({
    id: entry.id,
    provider: provider.displayName,
    keyPrefix: prefix,
    maskedKey: prefix + '•'.repeat(16),
  });
});

/**
 * Delete (revoke) an API key.
 * PRD §9.7 AC3: Revoking a key stops all provider requests immediately.
 */
keysRouter.delete('/:keyId', async (req: Request, res: Response) => {
  const userId = (req as any).userId as string;
  const keyId = req.params.keyId as string;

  const key = await prisma.apiKeyVaultEntry.findFirst({
    where: { id: keyId, userId },
    include: { provider: true },
  });

  if (!key) {
    res.status(404).json({ error: 'Key not found' });
    return;
  }

  // Soft-delete (deactivate)
  await prisma.apiKeyVaultEntry.update({
    where: { id: keyId },
    data: { isActive: false },
  });

  // Audit log
  await logAuditEvent({
    actionType: 'KEY_REVOKE',
    actor: userId,
    description: `API key revoked for provider: ${key.provider.name}`,
  });

  logger.info({ userId, provider: key.provider.name }, 'API key revoked');

  res.json({ message: 'Key revoked successfully' });
});

/**
 * List available providers.
 */
keysRouter.get('/providers', async (_req: Request, res: Response) => {
  const providers = await prisma.modelProvider.findMany({
    where: { isActive: true },
    select: {
      id: true,
      name: true,
      displayName: true,
      models: true,
    },
  });

  res.json({ providers });
});
