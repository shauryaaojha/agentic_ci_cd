import { logger } from './utils/logger';
import { createPRReviewWorker, createCIAnalysisWorker, createAutoFixWorker } from './queue/workers';
import { closeConnections } from './queue/connection';

/**
 * Worker process entry point.
 * Runs BullMQ workers for PR review, CI analysis, and auto-fix jobs.
 * This runs as a separate process from the API server.
 */
async function main() {
  logger.info('🔧 Starting AI CI/CD Agent workers...');

  const prWorker = createPRReviewWorker();
  const ciWorker = createCIAnalysisWorker();
  const fixWorker = createAutoFixWorker();

  logger.info('✅ All workers started:');
  logger.info('   - PR Review Worker (concurrency: 5)');
  logger.info('   - CI Analysis Worker (concurrency: 5)');
  logger.info('   - Auto-Fix Worker (concurrency: 2)');

  // Graceful shutdown
  const shutdown = async () => {
    logger.info('Shutting down workers...');

    await prWorker.close();
    await ciWorker.close();
    await fixWorker.close();
    await closeConnections();

    logger.info('All workers stopped');
    process.exit(0);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((error) => {
  logger.error({ error }, 'Worker process failed to start');
  process.exit(1);
});
