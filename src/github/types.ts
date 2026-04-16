// ============================================
// GitHub Type Definitions
// ============================================

export interface WebhookPayload {
  action: string;
  installation?: {
    id: number;
    account: {
      login: string;
      id: number;
      type: string;
    };
  };
  repository?: {
    id: number;
    name: string;
    full_name: string;
    owner: {
      login: string;
      id: number;
    };
    default_branch: string;
    language: string | null;
    private: boolean;
  };
  sender?: {
    login: string;
    id: number;
    avatar_url: string;
  };
}

export interface PullRequestPayload extends WebhookPayload {
  action: 'opened' | 'synchronize' | 'ready_for_review' | 'reopened' | 'closed';
  number: number;
  pull_request: {
    id: number;
    number: number;
    title: string;
    body: string | null;
    state: string;
    head: {
      sha: string;
      ref: string;
      repo: {
        full_name: string;
      };
    };
    base: {
      sha: string;
      ref: string;
      repo: {
        full_name: string;
      };
    };
    user: {
      login: string;
      id: number;
    };
    draft: boolean;
    changed_files: number;
    additions: number;
    deletions: number;
  };
}

export interface WorkflowRunPayload extends WebhookPayload {
  action: 'completed' | 'requested' | 'in_progress';
  workflow_run: {
    id: number;
    name: string;
    head_sha: string;
    head_branch: string;
    status: string;
    conclusion: 'success' | 'failure' | 'cancelled' | 'timed_out' | 'action_required' | null;
    html_url: string;
    pull_requests: Array<{
      number: number;
      head: { sha: string };
      base: { sha: string };
    }>;
    logs_url: string;
  };
}

export interface CheckRunPayload extends WebhookPayload {
  action: 'completed' | 'created' | 'rerequested';
  check_run: {
    id: number;
    name: string;
    head_sha: string;
    status: string;
    conclusion: string | null;
    output: {
      title: string | null;
      summary: string | null;
      text: string | null;
    };
    pull_requests: Array<{
      number: number;
    }>;
  };
}

// --- Diff Types ---

export interface DiffFile {
  filename: string;
  status: 'added' | 'removed' | 'modified' | 'renamed' | 'copied';
  additions: number;
  deletions: number;
  changes: number;
  patch?: string;
  previousFilename?: string;
  hunks: DiffHunk[];
}

export interface DiffHunk {
  header: string;
  startLine: number;
  endLine: number;
  changes: DiffChange[];
  context: string;
}

export interface DiffChange {
  type: 'add' | 'delete' | 'context';
  lineNumber: number;
  content: string;
}

// --- Review Comment Types ---

export interface ReviewCommentPayload {
  path: string;
  line: number;
  side: 'RIGHT';
  body: string;
}

export interface StatusCheckPayload {
  state: 'pending' | 'success' | 'failure' | 'error';
  target_url?: string;
  description: string;
  context: string;
}

// --- Analysis Result Types ---

export interface ReviewFinding {
  filePath: string;
  lineNumber: number;
  category: string;
  summary: string;
  recommendation: string;
  confidence: 'high' | 'medium' | 'low';
  codeSnippet?: string;
}

export interface CIFailureSummary {
  rootCause: string;
  category: string;
  logSnippet: string;
  recommendation: string;
  technicalDetail: string;
  confidence: 'high' | 'medium' | 'low';
}

export interface FixPatch {
  filePath: string;
  startLine: number;
  endLine: number;
  originalCode: string;
  fixedCode: string;
  unifiedDiff: string;
  description: string;
  autoFixable: boolean;
  confidenceScore?: number;
}

export interface TestSkeleton {
  filePath: string;
  testFilePath: string;
  framework: string;
  language: string;
  code: string;
  description: string;
  targetFunction: string;
}
