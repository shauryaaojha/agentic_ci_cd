import { PrismaClient } from '@prisma/client';
import type { UsageRecord } from '../providers/base';
import { CostCapError } from '../utils/errors';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

/**
 * Cost Intelligence System — Enhancement #4.
 * Tracks token usage, estimates cost, and enforces caps.
 */

/**
 * Check if a repo has exceeded cost caps before starting a job.
 */
export async function checkCostCap(
  repoId: string,
  maxPerTask: number,
  maxPerMonth: number
): Promise<void> {
  // Check monthly cost
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const monthlyCosts = await prisma.costRecord.aggregate({
    where: {
      repositoryId: repoId,
      createdAt: { gte: startOfMonth },
    },
    _sum: { costUsd: true },
  });

  const currentMonthlyCost = monthlyCosts._sum.costUsd || 0;

  if (currentMonthlyCost >= maxPerMonth) {
    logger.warn({ repoId, currentCost: currentMonthlyCost, cap: maxPerMonth }, 'Monthly cost cap reached');
    throw new CostCapError(currentMonthlyCost, maxPerMonth, 'Monthly');
  }

  // Warn at 80% threshold
  if (currentMonthlyCost >= maxPerMonth * 0.8) {
    logger.warn(
      { repoId, currentCost: currentMonthlyCost, cap: maxPerMonth },
      'Approaching monthly cost cap (80%+)'
    );
  }
}

/**
 * Record cost after a job completes.
 */
export async function recordCost(repoId: string, usage: UsageRecord): Promise<void> {
  try {
    await prisma.costRecord.create({
      data: {
        repositoryId: repoId,
        provider: usage.provider,
        model: usage.model,
        taskType: usage.taskType,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        totalTokens: usage.totalTokens,
        costUsd: usage.costUsd,
      },
    });

    logger.debug(
      { repoId, provider: usage.provider, cost: usage.costUsd, tokens: usage.totalTokens },
      'Cost recorded'
    );
  } catch (error) {
    logger.error({ error, repoId }, 'Failed to record cost');
  }
}

/**
 * Get cost analytics for a repository.
 */
export async function getCostAnalytics(repoId: string, days: number = 30) {
  const since = new Date();
  since.setDate(since.getDate() - days);

  const records = await prisma.costRecord.findMany({
    where: {
      repositoryId: repoId,
      createdAt: { gte: since },
    },
    orderBy: { createdAt: 'desc' },
  });

  // Aggregate by provider
  const byProvider: Record<string, { cost: number; tokens: number; count: number }> = {};
  const byModel: Record<string, { cost: number; tokens: number; count: number }> = {};
  const byTask: Record<string, { cost: number; tokens: number; count: number }> = {};
  const daily: Record<string, number> = {};

  let totalCost = 0;
  let totalTokens = 0;

  for (const record of records) {
    totalCost += record.costUsd;
    totalTokens += record.totalTokens;

    // By provider
    if (!byProvider[record.provider]) byProvider[record.provider] = { cost: 0, tokens: 0, count: 0 };
    byProvider[record.provider].cost += record.costUsd;
    byProvider[record.provider].tokens += record.totalTokens;
    byProvider[record.provider].count++;

    // By model
    if (!byModel[record.model]) byModel[record.model] = { cost: 0, tokens: 0, count: 0 };
    byModel[record.model].cost += record.costUsd;
    byModel[record.model].tokens += record.totalTokens;
    byModel[record.model].count++;

    // By task type
    if (!byTask[record.taskType]) byTask[record.taskType] = { cost: 0, tokens: 0, count: 0 };
    byTask[record.taskType].cost += record.costUsd;
    byTask[record.taskType].tokens += record.totalTokens;
    byTask[record.taskType].count++;

    // Daily
    const day = record.createdAt.toISOString().split('T')[0];
    daily[day] = (daily[day] || 0) + record.costUsd;
  }

  return {
    totalCost: Math.round(totalCost * 100) / 100,
    totalTokens,
    totalJobs: records.length,
    averageCostPerJob: records.length > 0 ? Math.round((totalCost / records.length) * 1000) / 1000 : 0,
    byProvider,
    byModel,
    byTask,
    daily,
    period: { from: since, to: new Date(), days },
  };
}

/**
 * Get cost optimization recommendations.
 */
export async function getCostRecommendations(repoId: string): Promise<string[]> {
  const analytics = await getCostAnalytics(repoId, 30);
  const recommendations: string[] = [];

  // Check if using expensive models for simple tasks
  if (analytics.byTask['lint-summary'] && analytics.byModel['gpt-4o']) {
    const lintCostOnExpensiveModel = analytics.byTask['lint-summary'].cost;
    if (lintCostOnExpensiveModel > analytics.totalCost * 0.2) {
      recommendations.push(
        'Consider using GPT-4o-mini or Claude Haiku for lint summaries — could save ~60% on these tasks'
      );
    }
  }

  // Check daily spending trend
  const dailyValues = Object.values(analytics.daily);
  if (dailyValues.length > 7) {
    const recentAvg = dailyValues.slice(0, 7).reduce((a, b) => a + b, 0) / 7;
    const olderAvg = dailyValues.slice(7).reduce((a, b) => a + b, 0) / (dailyValues.length - 7);
    if (recentAvg > olderAvg * 1.5) {
      recommendations.push(
        `Daily spending increased by ${Math.round((recentAvg / olderAvg - 1) * 100)}% recently — consider reviewing review intensity settings`
      );
    }
  }

  if (analytics.totalJobs > 50 && analytics.averageCostPerJob > 0.5) {
    recommendations.push(
      'Average cost per job is above $0.50 — consider lowering review intensity to "standard" or "minimal"'
    );
  }

  return recommendations;
}
