import { Queue, Worker, QueueEvents } from 'bullmq';
import IORedis from 'ioredis';
import { env } from '../config/env';
import { logger } from '../utils/logger';

let _connection: IORedis | null = null;

/**
 * Get or create the shared Redis connection for BullMQ.
 */
export function getRedisConnection(): IORedis {
  if (!_connection) {
    _connection = new IORedis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      retryStrategy(times: number) {
        const delay = Math.min(times * 200, 5000);
        logger.warn({ attempt: times, delay }, 'Redis reconnecting...');
        return delay;
      },
    });

    _connection.on('connect', () => {
      logger.info('Redis connected');
    });

    _connection.on('error', (err) => {
      logger.error({ error: err }, 'Redis connection error');
    });
  }
  return _connection;
}

/**
 * Queue names.
 */
export const QUEUE_NAMES = {
  PR_REVIEW: 'pr-review',
  CI_ANALYSIS: 'ci-analysis',
  AUTO_FIX: 'auto-fix',
} as const;

/**
 * Create a BullMQ queue instance.
 */
export function createQueue(name: string): Queue {
  const connection = getRedisConnection();
  const queue = new Queue(name, {
    connection,
    defaultJobOptions: {
      removeOnComplete: { count: 1000, age: 7 * 24 * 3600 }, // Keep 1000 or 7 days
      removeOnFail: { count: 5000, age: 30 * 24 * 3600 }, // Keep 5000 or 30 days
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 5000,
      },
    },
  });

  logger.info({ queue: name }, 'Queue created');
  return queue;
}

/**
 * Create queue event listeners for monitoring.
 */
export function createQueueEvents(name: string): QueueEvents {
  const connection = getRedisConnection();
  return new QueueEvents(name, { connection });
}

// Pre-created queue instances
let _prReviewQueue: Queue | null = null;
let _ciAnalysisQueue: Queue | null = null;
let _autoFixQueue: Queue | null = null;

export function getPRReviewQueue(): Queue {
  if (!_prReviewQueue) _prReviewQueue = createQueue(QUEUE_NAMES.PR_REVIEW);
  return _prReviewQueue;
}

export function getCIAnalysisQueue(): Queue {
  if (!_ciAnalysisQueue) _ciAnalysisQueue = createQueue(QUEUE_NAMES.CI_ANALYSIS);
  return _ciAnalysisQueue;
}

export function getAutoFixQueue(): Queue {
  if (!_autoFixQueue) _autoFixQueue = createQueue(QUEUE_NAMES.AUTO_FIX);
  return _autoFixQueue;
}

/**
 * Gracefully close all queues and Redis connection.
 */
export async function closeConnections() {
  logger.info('Closing queue connections...');
  if (_prReviewQueue) await _prReviewQueue.close();
  if (_ciAnalysisQueue) await _ciAnalysisQueue.close();
  if (_autoFixQueue) await _autoFixQueue.close();
  if (_connection) {
    _connection.disconnect();
    _connection = null;
  }
  logger.info('All queue connections closed');
}
