# Product Requirements Document (PRD)

## Product Name
**AI CI/CD Agent**

**Version:** 2.0  
**Status:** Draft  
**Author:** Product Team  
**Last Updated:** April 2026

---

## One-line Summary
An open-source CI/CD assistant that reviews pull requests, explains failures, suggests fixes, generates tests, and supports multiple LLM providers through a user-supplied API key.

---

## 1. Product Vision

Engineering teams spend too much time reviewing repetitive PR changes, diagnosing CI failures, and manually resolving issues that an AI can help with. This product adds an AI layer directly into the developer workflow — not to replace engineers, but to handle the interpretive work that pipelines cannot.

The goal: reduce review time, accelerate merge cycles, and make pipelines more self-healing, without replacing existing CI/CD infrastructure.

**North Star Metric:** Average time-to-merge reduced by ≥20% for teams using the agent for 30+ days.

---

## 2. Problem Statement

Current CI/CD pipelines excel at execution but fail at interpretation.

They can run tests, build code, and deploy artifacts. They cannot understand *why* a test failed, explain risky code changes, suggest meaningful fixes, generate missing tests, or choose the best LLM for a given task.

The result: developers manually inspect diffs, logs, stack traces, and test failures — creating delays, review fatigue, and repeated work across every team and every sprint.

**The gap this product closes:** the distance between "something failed" and "here's what to do next."

---

## 3. Target Users

### Primary
- Small engineering teams (2–20 engineers) shipping code frequently
- Startups with high PR velocity and limited review bandwidth
- Open-source maintainers managing community contributions
- DevTool teams with GitHub-heavy workflows

### Secondary
- Agencies managing multiple client repositories
- Individual developers seeking better code review support
- DevOps engineers dealing with repeated CI failure patterns

### Out of Scope (for MVP)
- Teams using GitLab, Bitbucket, or non-GitHub version control systems
- Non-developer roles (PMs, designers)

---

## 4. User Stories

### Developer
- As a developer, I want the AI agent to comment on my PR automatically so that I receive feedback without waiting for a human reviewer.
- As a developer, I want CI failure summaries in plain English so that I don't have to parse raw logs to understand what broke.
- As a developer, I want suggested patches for simple failures so I can fix issues faster.
- As a developer, I want generated test skeletons for new code so I don't miss coverage.

### Team Lead / Maintainer
- As a team lead, I want to configure review intensity per repository so that comment volume is appropriate for the codebase.
- As a maintainer, I want to choose which LLM provider to use so that I control cost and quality trade-offs.
- As a maintainer, I want to see an audit log of AI actions so that I can understand what the agent did and why.

### Platform / DevOps Engineer
- As a DevOps engineer, I want to supply my own API keys so that costs stay in my control.
- As a DevOps engineer, I want to self-host the agent so that no code or logs leave my infrastructure.
- As a DevOps engineer, I want webhook signature validation so that only GitHub can trigger analysis jobs.

---

## 5. Product Goals

| Goal | Metric | MVP Target |
|------|--------|------------|
| Faster PR review | Avg time-to-first-review-comment | < 3 minutes post-push |
| CI failure clarity | % of failures with an AI summary | ≥ 90% for common failure types |
| Developer adoption | % of PRs with at least one accepted comment | ≥ 30% after 2 weeks |
| Retention | Repos still active at day 30 | ≥ 60% |
| Setup speed | Time from install to first comment | < 10 minutes |

---

## 6. Non-Goals

- Replacing CI/CD platforms (GitHub Actions, Jenkins, GitLab CI)
- Fully autonomous deployment without human approval
- Training or fine-tuning proprietary foundation models
- Building a general-purpose chat assistant
- Supporting every LLM provider in the first release
- Supporting non-GitHub VCS platforms in MVP

---

## 7. Product Principles

- **Assist, do not surprise.** AI should suggest and explain before acting.
- **Trust through transparency.** Every AI action must show its context, reasoning, and confidence level.
- **BYOK-first.** Users control their own API keys and costs.
- **Provider-agnostic.** The system should work with multiple LLM providers without lock-in.
- **Human override always exists.** No AI action should be irreversible without explicit approval.
- **Low-noise output.** One useful comment beats five redundant ones. Deduplication is a first-class concern.
- **Fail gracefully.** When uncertain, the agent should say so — not guess.

---

## 8. MVP Scope

### In Scope
- GitHub App integration
- PR diff ingestion and analysis
- Inline AI review comments on PRs
- CI failure summarization (GitHub Actions)
- Fix suggestions for common lint, type, and test failures
- Model abstraction layer with provider switching
- Support for OpenAI and Anthropic (Phase 1)
- BYOK API key setup
- Basic admin/settings UI per repository

### Post-MVP (Roadmap)
- Auto-generated test suggestions with framework detection
- Automatic fix commits (human-gated)
- PR risk scoring (churn, file sensitivity, reviewer load)
- Multi-repo dashboard with org-level analytics
- Team-wide review policies
- Slack/Discord notifications
- Self-hosted deployment mode (Docker)
- Audit log and compliance exports
- GitLab and Bitbucket integration

---

## 9. Functional Requirements

### 9.1 GitHub Integration

**Events to handle:**
- `pull_request`: opened, synchronize, ready_for_review, reopened
- `check_run` / `workflow_run`: completed (for CI failure analysis)

**Actions:**
- Authenticate as a GitHub App with per-installation tokens
- Fetch PR diff, file metadata, base/head SHAs, existing comments
- Post inline review comments and top-level PR comments
- Create and update status checks (`pending`, `success`, `failure`)
- Validate all incoming webhook payloads using HMAC-SHA256 signatures

**Acceptance Criteria:**
- AC1: A PR opened on a connected repo triggers a review job within 30 seconds
- AC2: Review comments appear as inline annotations on the correct file and line
- AC3: Invalid webhook signatures return 401 and are not processed
- AC4: Status check is posted before analysis begins (pending) and updated on completion

---

### 9.2 PR Review Engine

**Capabilities:**
- Analyze changed files in the PR diff
- Detect issues across these categories:
  - Logic errors and off-by-one conditions
  - Missing null / undefined checks
  - Performance anti-patterns
  - Unclear naming (variables, functions, classes)
  - Duplicated logic (DRY violations)
  - Missing or insufficient test coverage
  - Security concerns (injection, hardcoded secrets, unsafe deserialization)
  - Deprecated API usage

**Comment format (per finding):**
- File path and line number
- Issue category (e.g., "Security", "Performance")
- Plain-language summary (≤3 sentences)
- Actionable recommendation
- Confidence level: `high` / `medium` / `low`

**Acceptance Criteria:**
- AC1: Each comment is tied to a specific file and line in the diff
- AC2: Comments with `low` confidence are labeled as suggestions, not issues
- AC3: Duplicate or near-duplicate findings across the PR are collapsed into one comment
- AC4: Files in an exclusion list (generated files, lockfiles, `vendor/`, `dist/`) are skipped
- AC5: No more than 15 comments posted per PR (configurable threshold)

---

### 9.3 CI Failure Analyzer

**Input sources:**
- GitHub Actions workflow run logs (via API)
- Webhook payloads from `workflow_run` events

**Failure categories to detect:**
- Test failure (assertion errors, timeout)
- Lint failure (style violations)
- Type error (TypeScript, mypy, etc.)
- Build failure (compilation errors)
- Dependency issue (missing package, version conflict)
- Environment / config issue (missing env var, wrong Node version)

**Output format:**
- Root cause summary (1–2 sentences, plain English)
- Failure category label
- Relevant log snippet (redacted of secrets)
- Recommended next step
- Expandable technical detail (full stack trace or log block)

**Acceptance Criteria:**
- AC1: Failure summary is posted as a PR comment within 2 minutes of a failed workflow
- AC2: Log snippets are truncated to ≤50 lines and never include detected secrets
- AC3: If root cause cannot be determined, the agent says so explicitly rather than guessing
- AC4: Category label is present on every summary

---

### 9.4 Fix Suggestion Engine

- Produce suggested patches for deterministic failures (lint, formatting, simple type errors)
- Output patches in unified diff format
- Patches are displayed inline — never applied automatically in MVP
- Human must explicitly approve any code change

**Acceptance Criteria:**
- AC1: Patches include file path, line range, and context lines
- AC2: No patch is committed without an explicit user action
- AC3: Patch quality is flagged as `auto-fixable` vs `manual-review-required`

---

### 9.5 Test Generator

- Identify newly added functions or logic paths with no associated test
- Suggest unit test skeletons in the project's detected language and framework
- Output as a comment with a copyable code block — not a committed file

**Supported languages (MVP):** JavaScript/TypeScript, Python  
**Framework detection:** Jest, Vitest, pytest (by package.json / pyproject.toml inspection)

**Acceptance Criteria:**
- AC1: Generated tests import the correct module and call the function with example inputs
- AC2: Test skeletons include at least one happy-path and one edge-case scenario
- AC3: If framework cannot be detected, output generic assertions with a note

---

### 9.6 Model Abstraction Layer

- Common request/response interface across providers
- Per-task model selection (simple vs. complex reasoning)
- Retry with exponential backoff (3 attempts, max 30s per attempt)
- Timeout handling with graceful fallback to secondary provider
- Token usage tracked per job

**Acceptance Criteria:**
- AC1: Switching providers requires only a config change — no code change
- AC2: If the primary provider times out, the secondary provider is used automatically within 5s
- AC3: Token usage and estimated cost are recorded for every job

---

### 9.7 BYOK Support

- Users supply their own API keys per provider
- Keys stored as environment variables (local) or encrypted at rest (hosted)
- Keys are never logged, echoed in UI, or included in error messages
- Keys can be updated or revoked from the settings UI

**Acceptance Criteria:**
- AC1: A key entered in the UI is masked immediately after input
- AC2: No API key appears in application logs, webhook payloads, or error responses
- AC3: Revoking a key stops all provider requests immediately

---

### 9.8 Settings and Policy Controls

Per-repository controls:
- Enable/disable PR review, CI failure analysis, fix suggestions, test generation independently
- Configure review intensity: `minimal` / `standard` / `thorough`
- Configure comment style: `inline-only` / `summary-first` / `mixed`
- Set preferred model provider and fallback provider
- Set maximum token cost per task and per month
- Define file exclusion patterns (glob format)

**Acceptance Criteria:**
- AC1: Changes to settings take effect on the next triggered event (no restart required)
- AC2: Cost cap, when reached, stops new jobs and notifies the admin
- AC3: All settings changes are recorded in the audit log

---

## 10. Model Support Strategy

### Phase 1 Providers (MVP)
| Provider | Use Case |
|----------|----------|
| Anthropic Claude | Complex code reasoning, security review |
| OpenAI GPT-4o | General review, CI summaries |

### Phase 2 Providers (Post-MVP)
- Google Gemini
- Ollama / local models (for self-hosted deployments)
- Additional adapters via plugin interface

### Routing Strategy

| Task | Model Tier |
|------|-----------|
| Simple lint summary | Smaller / cheaper model |
| PR review comments | Mid-tier model |
| Security analysis | Highest-confidence available |
| Test generation | Mid-tier model |

**Routing rules:**
- Task classification determines initial model selection
- Cost cap can override model tier to a lower-cost option
- Fallback to secondary provider on timeout or policy rejection
- Users can manually override model selection per repo

---

## 11. User Experience Requirements

### First-Time Setup (Target: < 10 minutes)
1. Install GitHub App from marketplace
2. Authorize repository access
3. Enter provider API key in settings
4. Select preferred model provider
5. Enable desired features (PR review, CI analysis, etc.)
6. Merge a test PR to verify the agent is working

### PR Review Experience
- First comment appears within 3 minutes of the PR being opened or synchronized
- Comments are concise: max 3 sentences per finding
- Similar findings are clustered, not repeated
- High-confidence issues are visually distinct from low-confidence suggestions
- A summary comment at the top of the PR lists all findings with links to each

### CI Failure Analysis Experience
- Failure summary is posted as a reply to the failed status check, not a new top-level comment
- Root cause is stated first, supporting evidence below
- Log snippets are collapsed by default (expandable)
- Every summary ends with a clear recommended next step

### Empty States
- If no issues are found in a PR: post a brief confirmation comment (configurable; can be disabled)
- If analysis fails: post a transparent error message explaining what happened

---

## 12. Technical Architecture

### High-Level Flow

```
GitHub Event
  → Webhook Receiver (validates signature, enqueues job)
  → Job Queue (Redis + BullMQ / Celery)
  → Job Worker
      → Diff Fetcher (GitHub API)
      → Context Builder (selects relevant files, trims noise)
      → Model Router (classifies task, selects provider)
      → Provider Adapter (OpenAI / Anthropic / etc.)
      → Policy Engine (enforces cost caps, exclusions)
      → Result Formatter (generates comments, diffs)
  → GitHub Publisher (posts comments, updates status checks)
  → Audit Logger (records action, cost, timestamp)
```

### Services

| Service | Responsibility |
|---------|---------------|
| Webhook API | Receives and validates GitHub events |
| Job Queue | Decouples event receipt from processing |
| Job Worker | Orchestrates analysis pipeline per event |
| Diff Fetcher | Retrieves PR diffs and CI logs from GitHub API |
| Context Builder | Filters, truncates, and structures input for the model |
| Model Router | Selects provider and model based on task classification |
| Provider Adapters | Normalize request/response per provider (OpenAI, Anthropic, etc.) |
| Policy Engine | Enforces cost caps, file exclusions, comment thresholds |
| Result Formatter | Translates model output into GitHub comment format |
| GitHub Publisher | Posts comments and status checks via GitHub API |
| Audit Logger | Persists structured records of every AI action |
| Settings API | CRUD for per-repo configuration |
| Storage Layer | Persists repos, configs, job history, audit logs |

### Suggested Tech Stack

| Layer | Choice | Rationale |
|-------|--------|-----------|
| Backend | Node.js (TypeScript) or Python | Strong GitHub SDK ecosystem in both |
| Queue | Redis + BullMQ (Node) or Celery (Python) | Proven for job retry / concurrency |
| Database | PostgreSQL | Relational integrity for audit logs and configs |
| Auth | GitHub App installation flow + OAuth | First-party GitHub integration |
| Secret Storage | Encrypted column (AES-256) + env vars | Flexible for self-hosted and hosted |
| Hosting (MVP) | Self-hosted Docker Compose | No cloud dependency for alpha |

### Context Window Management

Large PRs can exceed model context limits. The Context Builder must:
- Prioritize changed files over unchanged context
- Truncate large files to relevant hunks (±20 lines around each change)
- Exclude binary files, lockfiles, and generated code
- Summarize long CI logs before passing to the model

---

## 13. Data Model

### Core Entities

| Entity | Key Fields |
|--------|-----------|
| User | id, github_user_id, email, created_at |
| Organization | id, github_org_id, name, plan |
| Repository | id, org_id, github_repo_id, name, settings_json, enabled |
| Installation | id, repo_id, github_installation_id, status |
| PullRequestJob | id, repo_id, pr_number, status, provider, model, token_count, cost_usd, started_at, completed_at |
| CiJob | id, repo_id, workflow_run_id, failure_category, status, provider, model, token_count, cost_usd |
| ReviewComment | id, pr_job_id, file_path, line_number, category, body, confidence, accepted |
| ModelProvider | id, name, adapter_class, is_active |
| ApiKeyVaultEntry | id, user_id, provider_id, encrypted_key, created_at, last_used_at |
| AuditLog | id, repo_id, action_type, actor, payload_json, created_at |

---

## 14. Safety and Guardrails

- No auto-merge in MVP under any circumstances
- No auto-deploy in MVP under any circumstances
- No API keys exposed in logs, webhooks, or UI responses
- Secrets detected in CI logs are redacted before passing to the model
- Prompt size is capped (max tokens configurable per task type)
- File size is capped — files over a threshold are summarized, not passed verbatim
- Generated files, lockfiles, and `vendor/` paths excluded by default
- Human approval required before any code-changing action
- Agent explicitly communicates uncertainty rather than producing low-confidence output silently

---

## 15. Security Requirements

| Requirement | Implementation |
|-------------|---------------|
| API keys encrypted at rest | AES-256 encrypted column; key never returned after storage |
| Webhook authentication | HMAC-SHA256 signature validation on every request |
| Rate limiting | Per-IP and per-installation rate limits on public endpoints |
| Repository allowlists | Admins can restrict which repos the agent can access |
| Audit trail | All AI actions logged with timestamp, actor, and payload hash |
| Minimal data sent to providers | Only relevant diff hunks and logs — not full repo content |
| Secret scanning | Regex-based secret detection before any log snippet is passed to a model |

---

## 16. Performance Requirements

| Scenario | Target |
|----------|--------|
| PR review comment (typical PR, <50 files changed) | First comment within 3 minutes of trigger |
| CI failure summary (log < 10,000 lines) | Summary posted within 2 minutes of workflow completion |
| Concurrent repo events | Support ≥ 50 simultaneous analysis jobs |
| Large PR (50–200 files) | Batch processing with partial results posted incrementally |
| Token efficiency | Diff filtering reduces average prompt size by ≥ 40% vs. naive full-diff approach |

---

## 17. Quality Metrics

### Product Metrics (Tracked Weekly)
- PR review adoption rate (% of eligible PRs with an AI review)
- Comment acceptance rate (% of AI comments accepted or acted on by the developer)
- CI failures explained (absolute count per week)
- Average estimated time saved per PR (self-reported)
- Weekly active repositories
- 30-day repository retention rate

### Technical Metrics (Tracked per Job)
- Job success rate (target: ≥ 98%)
- Provider timeout rate (target: < 2%)
- False positive review comment rate (tracked via comment dismissals)
- Average token cost per task type
- P95 analysis latency per task type
- Webhook delivery success rate

---

## 18. MVP Success Criteria

The MVP is considered successful when:

1. A team can install and configure the agent in under 10 minutes with no engineering support
2. PR review comments are posted reliably for ≥ 98% of triggered events
3. CI failures are summarized correctly for the five most common failure types (test, lint, type, build, dependency)
4. At least two providers (OpenAI, Anthropic) are supported and switchable via config
5. 60% of alpha repos remain active after 30 days
6. At least 5 alpha testers report measurable time saved during PR review or CI debugging

---

## 19. Monetization Strategy

### Open Source Core (Free, Forever)
- GitHub App integration
- BYOK key support
- Basic PR review comments
- Basic CI failure analysis
- OpenAI and Anthropic provider adapters

### Paid Add-Ons (Post-MVP)

| Tier | Audience | Features |
|------|----------|----------|
| Team | Small teams | Hosted dashboard, token cost reporting, Slack notifications |
| Growth | Growing startups | Multi-repo views, team analytics, PR risk scoring, advanced routing |
| Enterprise | Orgs and agencies | Self-hosted Docker support, org-level policies, audit/compliance exports, SSO, SLA |

This model keeps the core free for individual developers and open-source communities, while creating a path to revenue through convenience, collaboration, and enterprise controls.

---

## 20. Competitive Positioning

**Position:** An open-source AI engineer for CI/CD workflows that works with your own LLM key and your preferred model provider.

| Differentiator | Description |
|---------------|-------------|
| Open source | Full source available; community can audit and extend |
| Self-hostable | No data leaves your infrastructure |
| BYOK | No per-seat LLM costs; use your own keys |
| Model-agnostic | Swap providers without code changes |
| GitHub-native | Deep integration with existing PR and CI workflows |
| Actionable output | Inline comments, suggested patches, and plain-English CI summaries — not just generic feedback |

---

## 21. Risks and Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Too many comments create fatigue | High | High | Comment deduplication, configurable thresholds, cluster similar findings |
| Provider inconsistency across models | Medium | Medium | Provider-specific adapters, output normalization layer |
| API costs surprise users | Medium | High | Cost estimates per job, monthly cost caps, alerts on threshold approach |
| Prompting brittle across languages/frameworks | High | Medium | Start with JS/TS and Python only; instrument false positive rate; iterate prompts |
| Security incident: key or code exposure | Low | Critical | AES-256 at rest, secret scanning, no key in logs, minimal data sent to providers |
| Over-automation reduces engineer trust | Medium | High | Human-gated actions only, transparent reasoning, easy opt-out per repo |

---

## 22. Launch Plan

### Phase 1 — Internal Prototype (Month 1–2)
- GitHub App skeleton with webhook receiver
- PR diff parsing and basic review comments
- Single provider integration (Anthropic)
- Local testing environment

### Phase 2 — Public Open Source Alpha (Month 3–4)
- BYOK setup with encrypted key storage
- Second provider (OpenAI)
- CI failure summarization
- Documentation and setup guide

### Phase 3 — Community Beta (Month 5–6)
- Plugin architecture for additional providers
- Improved model routing
- Test generation for JS/TS and Python
- GitHub issue tracker integration

### Phase 4 — Monetization Layer (Month 7+)
- Hosted dashboard and billing
- Team analytics
- Enterprise self-hosting support

---

## 23. Milestones

| Month | Milestone |
|-------|-----------|
| Month 1 | Repo setup, GitHub App skeleton, webhook receiver, PR diff parsing |
| Month 2 | Provider adapter layer, review comments (Anthropic), CI failure summarization |
| Month 3 | BYOK settings UI, model routing, OpenAI adapter, local self-host testing |
| Month 4 | UX polish, documentation, demo video, alpha launch to 10 teams |
| Month 5 | Plugin architecture, community feedback integration, beta launch |

---

## 24. Open Questions

| Question | Owner | Decision Deadline |
|----------|-------|------------------|
| Which languages/frameworks should be supported first? | Engineering | Month 1 |
| Should API keys be stored locally only, or optionally in cloud? | Security + Product | Month 2 |
| Default comment volume threshold — how many comments per PR? | Product | Month 2 |
| Default model routing strategy (cost-first vs. quality-first)? | Engineering | Month 2 |
| Should MVP prioritize PR review or CI failure analysis? | Product | Month 1 |
| What is the minimum viable self-hosting experience (Docker Compose)? | Engineering | Month 3 |

---

## 25. Appendix: Definition of Terms

| Term | Definition |
|------|-----------|
| BYOK | Bring Your Own Key — users supply their own LLM provider API key |
| Diff | The set of file changes in a pull request (additions, deletions, modifications) |
| Adapter | A provider-specific module that normalizes input/output to the model abstraction layer |
| Job | A unit of async work triggered by a GitHub event (PR review job, CI analysis job) |
| Hunk | A contiguous block of changed lines within a diff |
| Review intensity | A configuration setting controlling how aggressively the agent surfaces findings |
| Token | A unit of text processed by an LLM; used to estimate cost |
| Status check | A GitHub CI status (pending/success/failure) posted by the agent on a PR |