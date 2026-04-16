import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

/**
 * Learning System — Enhancement #2.
 * Tracks which AI suggestions were accepted/rejected and adapts behavior per repo.
 * 
 * This is the moat: patterns learned per repo make the agent harder to replace.
 */

export interface FeedbackData {
  reviewCommentId: string;
  feedbackType: 'ACCEPTED' | 'REJECTED' | 'DISMISSED' | 'MODIFIED';
  modifiedContent?: string;
}

/**
 * Record feedback on a review comment.
 */
export async function recordFeedback(feedback: FeedbackData): Promise<void> {
  const log = logger.child({ engine: 'learning', commentId: feedback.reviewCommentId });

  try {
    // Save feedback
    await prisma.commentFeedback.upsert({
      where: { reviewCommentId: feedback.reviewCommentId },
      update: {
        feedbackType: feedback.feedbackType,
        modifiedContent: feedback.modifiedContent,
      },
      create: {
        reviewCommentId: feedback.reviewCommentId,
        feedbackType: feedback.feedbackType,
        modifiedContent: feedback.modifiedContent,
      },
    });

    // Get the review comment details for pattern learning
    const comment = await prisma.reviewComment.findUnique({
      where: { id: feedback.reviewCommentId },
      include: { prJob: true },
    });

    if (!comment) return;

    // Update or create learning pattern
    await updatePattern(comment.prJob.repositoryId, comment.category, feedback);

    log.info(
      { category: comment.category, feedbackType: feedback.feedbackType },
      'Feedback recorded and pattern updated'
    );
  } catch (error) {
    log.error({ error }, 'Failed to record feedback');
  }
}

/**
 * Update learning patterns based on feedback.
 */
async function updatePattern(
  repoId: string,
  category: string,
  feedback: FeedbackData
): Promise<void> {
  const existingPattern = await prisma.learningPattern.findFirst({
    where: { repositoryId: repoId, category },
  });

  const strengthDelta = feedback.feedbackType === 'ACCEPTED' ? 0.05
    : feedback.feedbackType === 'REJECTED' ? -0.1
    : feedback.feedbackType === 'DISMISSED' ? -0.03
    : 0; // MODIFIED is neutral — the suggestion was partially useful

  if (existingPattern) {
    const newStrength = Math.max(0, Math.min(1, existingPattern.strength + strengthDelta));

    await prisma.learningPattern.update({
      where: { id: existingPattern.id },
      data: {
        strength: newStrength,
        occurrences: existingPattern.occurrences + 1,
        lastSeenAt: new Date(),
      },
    });
  } else {
    await prisma.learningPattern.create({
      data: {
        repositoryId: repoId,
        category,
        pattern: `Auto-detected pattern for ${category} findings`,
        strength: 0.5 + strengthDelta,
        occurrences: 1,
      },
    });
  }
}

/**
 * Get learning patterns for a repository.
 * These are injected into the LLM prompt to adapt behavior.
 */
export async function getRepoPatterns(repoId: string): Promise<any[]> {
  const patterns = await prisma.learningPattern.findMany({
    where: {
      repositoryId: repoId,
      occurrences: { gte: 3 }, // Only use patterns with enough data
    },
    orderBy: { strength: 'desc' },
    take: 20,
  });

  return patterns.map((p) => ({
    category: p.category,
    strength: p.strength,
    occurrences: p.occurrences,
    instruction: p.strength < 0.3
      ? `REDUCE findings in category "${p.category}" — this team frequently rejects them`
      : p.strength > 0.7
      ? `PRIORITIZE findings in category "${p.category}" — this team finds them valuable`
      : `Category "${p.category}" has mixed feedback — use standard sensitivity`,
  }));
}

/**
 * Get a summary of the learning state for a repository.
 */
export async function getLearningStats(repoId: string) {
  const patterns = await prisma.learningPattern.findMany({
    where: { repositoryId: repoId },
    orderBy: { occurrences: 'desc' },
  });

  const totalFeedback = await prisma.commentFeedback.count({
    where: {
      reviewComment: {
        prJob: { repositoryId: repoId },
      },
    },
  });

  const acceptedCount = await prisma.commentFeedback.count({
    where: {
      feedbackType: 'ACCEPTED',
      reviewComment: {
        prJob: { repositoryId: repoId },
      },
    },
  });

  return {
    totalFeedback,
    acceptedCount,
    acceptanceRate: totalFeedback > 0 ? (acceptedCount / totalFeedback * 100).toFixed(1) : '0.0',
    patterns: patterns.map((p) => ({
      category: p.category,
      strength: p.strength,
      occurrences: p.occurrences,
      lastSeen: p.lastSeenAt,
    })),
    isAdapted: totalFeedback >= 10, // Min feedback threshold
  };
}
