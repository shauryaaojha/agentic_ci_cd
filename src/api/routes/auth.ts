import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';

const prisma = new PrismaClient();
export const authRouter = Router();

authRouter.post('/github/callback', async (req: Request, res: Response) => {
  const { code } = req.body;

  if (!code) {
    res.status(400).json({ error: 'Authorization code is required' });
    return;
  }

  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    res.status(500).json({ error: 'GitHub OAuth not configured on server' });
    return;
  }

  try {
    // 1. Exchange code for access token
    const tokenResponse = await axios.post(
      'https://github.com/login/oauth/access_token',
      {
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
      },
      {
        headers: { Accept: 'application/json' },
      }
    );

    const accessToken = tokenResponse.data.access_token;
    if (!accessToken) {
      throw new Error('Failed to obtain access token');
    }

    // 2. Fetch User Profile
    const userResponse = await axios.get('https://api.github.com/user', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    const githubUser = userResponse.data;

    // 3. Sync User in DB
    const user = await prisma.user.upsert({
      where: { githubUserId: githubUser.id },
      update: {
        username: githubUser.login,
        avatarUrl: githubUser.avatar_url,
      },
      create: {
        githubUserId: githubUser.id,
        username: githubUser.login,
        avatarUrl: githubUser.avatar_url,
      },
    });

    // 4. Generate JWT
    const token = jwt.sign(
      { userId: user.id, githubId: user.githubUserId, role: 'admin' },
      env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({ token, user: { id: user.id, username: user.username, avatarUrl: user.avatarUrl } });
  } catch (error: any) {
    logger.error({ error: error.message }, 'OAuth callback failed');
    res.status(500).json({ error: 'Authentication failed' });
  }
});

authRouter.get('/me', async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    res.status(401).json({ error: 'No token provided' });
    return;
  }

  const token = authHeader.replace('Bearer ', '');

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as any;
    const user = await prisma.user.findUnique({ where: { id: decoded.userId } });

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    res.json({ user: { id: user.id, username: user.username, avatarUrl: user.avatarUrl } });
  } catch (error) {
    res.status(401).json({ error: 'Invalid token' });
  }
});
