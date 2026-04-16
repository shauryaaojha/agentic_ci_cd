import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Seed model providers
  await prisma.modelProvider.upsert({
    where: { name: 'anthropic' },
    update: {},
    create: {
      name: 'anthropic',
      displayName: 'Anthropic',
      adapterClass: 'AnthropicProvider',
      isActive: true,
      models: JSON.parse(JSON.stringify([
        {
          id: 'claude-sonnet-4-20250514',
          name: 'Claude Sonnet 4',
          tier: 'high',
          inputCostPer1k: 0.003,
          outputCostPer1k: 0.015,
          maxTokens: 200000,
          useCases: ['security-review', 'complex-reasoning', 'pr-review'],
        },
        {
          id: 'claude-haiku-3-20250307',
          name: 'Claude 3.5 Haiku',
          tier: 'low',
          inputCostPer1k: 0.0008,
          outputCostPer1k: 0.004,
          maxTokens: 200000,
          useCases: ['lint-summary', 'simple-analysis'],
        },
      ])),
    },
  });

  await prisma.modelProvider.upsert({
    where: { name: 'openai' },
    update: {},
    create: {
      name: 'openai',
      displayName: 'OpenAI',
      adapterClass: 'OpenAIProvider',
      isActive: true,
      models: JSON.parse(JSON.stringify([
        {
          id: 'gpt-4o',
          name: 'GPT-4o',
          tier: 'mid',
          inputCostPer1k: 0.005,
          outputCostPer1k: 0.015,
          maxTokens: 128000,
          useCases: ['pr-review', 'ci-summary', 'test-generation'],
        },
        {
          id: 'gpt-4o-mini',
          name: 'GPT-4o Mini',
          tier: 'low',
          inputCostPer1k: 0.00015,
          outputCostPer1k: 0.0006,
          maxTokens: 128000,
          useCases: ['lint-summary', 'simple-analysis'],
        },
      ])),
    },
  });

  console.log('✅ Seeded model providers');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
