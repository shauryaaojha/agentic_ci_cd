import { Request, Response, NextFunction } from 'express';
import { logger } from '../../utils/logger';

import jwt from 'jsonwebtoken';
import { env } from '../../config/env';

/**
 * Auth middleware verifying GitHub OAuth JWTs.
 * For testing/development, it falls back to API_TOKEN.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    res.status(401).json({ error: 'Authorization header required' });
    return;
  }

  const token = authHeader.replace('Bearer ', '');

  const apiToken = process.env.API_TOKEN;
  if (apiToken && token === apiToken) {
    // Development pass
    (req as any).userId = 'system';
    return next();
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as any;
    (req as any).userId = decoded.userId;
    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Optional auth — doesn't block but attaches user info if available.
 */
export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (authHeader) {
    (req as any).userId = 'system'; // Would decode OAuth token
  }

  next();
}
