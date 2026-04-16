import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env';
import { logger } from './utils/logger';
import { AppError } from './utils/errors';

// Routes
import { webhookRouter } from './github/webhooks';
import { healthRouter } from './api/routes/health';
import { authRouter } from './api/routes/auth';
import { settingsRouter } from './api/routes/settings';
import { keysRouter } from './api/routes/keys';
import { auditRouter } from './api/routes/audit';
import { analyticsRouter } from './api/routes/analytics';

// Rate limiting
import { ipRateLimiter, installationRateLimiter } from './security/rate-limiter';

const app = express();

// ============================================
// Middleware
// ============================================

// Security headers
app.use(helmet());

// CORS
app.use(cors({
  origin: process.env.DASHBOARD_URL || 'http://localhost:5173',
  credentials: true,
}));

// Body parsing — we need raw body for webhook signature verification
app.use('/api/webhooks', express.json({
  limit: '10mb',
  verify: (req: any, _res, buf) => {
    req.rawBody = buf;
  },
}));

// JSON parsing for all other routes
app.use(express.json({ limit: '5mb' }));

// Request logging
app.use((req, _res, next) => {
  if (req.path !== '/api/health') {
    logger.info({ method: req.method, path: req.path, ip: req.ip }, 'Request');
  }
  next();
});

// ============================================
// Routes
// ============================================

// Health check (no rate limit)
app.use('/api/health', healthRouter);

// Webhook endpoint (installation rate limit)
app.use('/api/webhooks', installationRateLimiter, webhookRouter);

// API routes (IP rate limit)
app.use('/api/settings', ipRateLimiter, settingsRouter);
app.use('/api/keys', ipRateLimiter, keysRouter);
app.use('/api/audit', ipRateLimiter, auditRouter);
app.use('/api/analytics', ipRateLimiter, analyticsRouter);

// ============================================
// Error Handling
// ============================================

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Global error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof AppError) {
    logger.warn({ code: err.code, status: err.statusCode }, err.message);
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...('details' in err ? { details: (err as any).details } : {}),
    });
    return;
  }

  logger.error({ error: err }, 'Unhandled error');
  res.status(500).json({ error: 'Internal server error' });
});

// ============================================
// Start Server
// ============================================

const PORT = env.PORT;

app.listen(PORT, () => {
  logger.info({ port: PORT, env: env.NODE_ENV }, '🚀 AI CI/CD Agent API server started');
  logger.info(`   Health:   http://localhost:${PORT}/api/health`);
  logger.info(`   Webhooks: http://localhost:${PORT}/api/webhooks/github`);
  logger.info(`   Settings: http://localhost:${PORT}/api/settings`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received — shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received — shutting down gracefully');
  process.exit(0);
});

export default app;
