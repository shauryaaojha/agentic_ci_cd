// ============================================
// AI CI/CD Agent — Application Constants
// ============================================

export const CONSTANTS = {
  // --- PR Review ---
  MAX_COMMENTS_PER_PR: 15,
  MAX_FILES_PER_BATCH: 50,
  CONTEXT_LINES_AROUND_CHANGE: 20,
  MAX_FILE_SIZE_BYTES: 100_000, // 100KB — larger files get summarized
  
  // --- CI Analysis ---
  MAX_LOG_LINES: 50,
  MAX_LOG_SIZE_BYTES: 500_000, // 500KB
  
  // --- Model ---
  MAX_PROMPT_TOKENS: 128_000,
  MAX_COMPLETION_TOKENS: 4_096,
  PROVIDER_TIMEOUT_MS: 30_000,
  PROVIDER_RETRY_ATTEMPTS: 3,
  PROVIDER_FALLBACK_TIMEOUT_MS: 5_000,
  
  // --- Cost ---
  DEFAULT_MONTHLY_COST_CAP_USD: 50.0,
  DEFAULT_PER_TASK_COST_CAP_USD: 2.0,
  
  // --- Queue ---
  JOB_TIMEOUT_MS: 300_000, // 5 minutes
  JOB_RETRY_ATTEMPTS: 3,
  JOB_RETRY_DELAY_MS: 5_000,
  
  // --- Rate Limiting ---
  RATE_LIMIT_WINDOW_MS: 15 * 60 * 1000, // 15 minutes
  RATE_LIMIT_MAX_PER_IP: 100,
  RATE_LIMIT_MAX_PER_INSTALLATION: 200,
  
  // --- File Exclusions (defaults) ---
  DEFAULT_EXCLUDED_PATTERNS: [
    '**/node_modules/**',
    '**/vendor/**',
    '**/dist/**',
    '**/build/**',
    '**/.next/**',
    '**/coverage/**',
    '**/*.min.js',
    '**/*.min.css',
    '**/*.map',
    '**/*.lock',
    '**/package-lock.json',
    '**/yarn.lock',
    '**/pnpm-lock.yaml',
    '**/Pipfile.lock',
    '**/poetry.lock',
    '**/*.generated.*',
    '**/*.g.dart',
    '**/__generated__/**',
  ],
  
  // --- Review Intensity Presets ---
  REVIEW_INTENSITY: {
    minimal: {
      maxComments: 5,
      categories: ['security', 'logic'],
      confidenceThreshold: 'high' as const,
    },
    standard: {
      maxComments: 15,
      categories: ['security', 'logic', 'performance', 'null-check', 'naming', 'dry'],
      confidenceThreshold: 'medium' as const,
    },
    thorough: {
      maxComments: 30,
      categories: ['security', 'logic', 'performance', 'null-check', 'naming', 'dry', 'test-coverage', 'deprecated-api'],
      confidenceThreshold: 'low' as const,
    },
  },

  // --- Confidence Levels ---
  CONFIDENCE: {
    HIGH: 'high' as const,
    MEDIUM: 'medium' as const,
    LOW: 'low' as const,
  },

  // --- Failure Categories ---
  FAILURE_CATEGORIES: [
    'test-failure',
    'lint-failure',
    'type-error',
    'build-failure',
    'dependency-issue',
    'environment-issue',
  ] as const,

  // --- Learning System ---
  LEARNING: {
    MIN_FEEDBACK_FOR_ADAPTATION: 10,
    PATTERN_DECAY_DAYS: 90,
    MAX_PATTERNS_PER_REPO: 500,
  },

  // --- Auto-Fix ---
  AUTOFIX: {
    MAX_RETRIES: 3,
    ALLOWED_CATEGORIES: ['lint-failure', 'type-error', 'test-failure'],
    REQUIRE_APPROVAL: true,
  },
} as const;

export type ReviewIntensity = keyof typeof CONSTANTS.REVIEW_INTENSITY;
export type ConfidenceLevel = typeof CONSTANTS.CONFIDENCE[keyof typeof CONSTANTS.CONFIDENCE];
export type FailureCategory = typeof CONSTANTS.FAILURE_CATEGORIES[number];
