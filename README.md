# 🤖 AI CI/CD Agent

**Ship faster without fear of breaking things.**

An open-source AI-powered CI/CD assistant that reviews pull requests, explains CI failures, auto-fixes issues, generates tests, and learns from your team's feedback — all through your own LLM API keys.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-20+-green)](https://nodejs.org/)
[![License](https://img.shields.io/badge/License-MIT-yellow)](LICENSE)

---

## 🔥 What Makes This Different

| Feature | AI CI/CD Agent | Other Tools |
|---------|---------------|-------------|
| **Auto-Fix Engine** | Generates patches + optional auto-commit | Comments only |
| **Learning System** | Adapts to your team's coding style | Static prompts |
| **Full Loop Ownership** | Review → Fix → Retest → Merge | Just comments |
| **Cost Intelligence** | Token tracking, optimization tips | No visibility |
| **BYOK** | Your keys, your costs, your data | Per-seat pricing |
| **Self-Hosted** | Docker Compose, nothing leaves your infra | Cloud-only |

---

## 🚀 Quick Start

### Prerequisites
- Node.js 20+
- PostgreSQL 16+
- Redis 7+
- GitHub App credentials

### 1. Clone & Install

```bash
git clone https://github.com/your-org/ai-cicd-agent.git
cd ai-cicd-agent
npm install
cd dashboard && npm install && cd ..
```

### 2. Configure Environment

```bash
cp .env.example .env
# Edit .env with your GitHub App credentials, database URL, etc.
```

### 3. Setup Database

```bash
npx prisma migrate dev --name init
npx prisma db seed
```

### 4. Run (Development)

```bash
# Terminal 1: API Server
npm run dev

# Terminal 2: Worker
npm run dev:worker

# Terminal 3: Dashboard
cd dashboard && npm run dev
```

### 5. Run (Docker)

```bash
docker compose up -d
```

---

## 🏗️ Architecture

```
GitHub Event
  → Webhook Receiver (HMAC-SHA256 validation)
  → Job Queue (Redis + BullMQ)
  → Job Worker
      → Diff Fetcher (GitHub API)
      → Context Builder (smart truncation, token optimization)
      → Model Router (cost-aware provider selection)
      → Provider Adapter (OpenAI / Anthropic)
      → Policy Engine (cost caps, exclusions, deduplication)
      → Learning System (adapts based on feedback)
      → Result Formatter (comments, diffs, patches)
  → GitHub Publisher (inline comments, status checks)
  → Audit Logger (every action recorded)
```

### Services

| Service | Port | Description |
|---------|------|-------------|
| API Server | 3000 | Express webhook receiver + REST API |
| Worker | — | BullMQ job processors |
| Dashboard | 5173 | React admin UI |
| PostgreSQL | 5432 | Primary database |
| Redis | 6379 | Job queue |

---

## ✨ Features

### 🔍 PR Review Engine
- Analyzes diffs across 8 categories: security, logic, performance, null-checks, naming, DRY, test coverage, deprecated APIs
- Confidence-based labeling (high = issue, low = suggestion)
- Comment deduplication and max threshold enforcement
- File exclusion patterns (lockfiles, generated code, vendor)

### 🔧 CI Failure Analyzer
- Root cause analysis with plain-English explanations
- 6 failure categories: test, lint, type, build, dependency, environment
- Secret redaction before any content reaches an LLM
- Collapsible log snippets and technical details

### 🤖 Auto-Fix Engine
- Generates unified diff patches for deterministic failures
- Optional auto-commit for lint/type errors (human-gated)
- Full loop: Review → Fix → Retest → Merge
- Max retry limits and safety guards

### 🧪 Test Generator
- Detects untested functions in PR diffs
- Generates test skeletons for Jest, Vitest, and pytest
- Happy-path + edge-case scenarios
- Copyable code blocks (never auto-committed)

### 🧠 Learning System
- Tracks accepted/rejected/dismissed suggestions
- Adapts review behavior per repository
- Pattern strength scoring (0.0–1.0)
- Minimum feedback threshold before adaptation

### 💰 Cost Intelligence
- Per-job, per-repo, per-month token tracking
- Cost cap enforcement with admin notifications
- Provider and model cost breakdowns
- Optimization recommendations

### 🔒 Security
- AES-256-GCM encrypted API keys at rest
- HMAC-SHA256 webhook signature validation
- Regex-based secret scanning (AWS, GitHub, OpenAI, Stripe, etc.)
- Rate limiting (per-IP and per-installation)
- Keys never logged, displayed, or included in errors

---

## 📊 Dashboard

The admin dashboard provides:
- **Overview** — Connected repos, job counts, system health
- **Repo Settings** — Feature toggles, review intensity, model selection, cost caps
- **API Keys** — BYOK management with encrypted storage
- **Job History** — PR review and CI analysis detail tables
- **Cost Intelligence** — Spending analytics, daily charts, optimization tips
- **Audit Log** — Complete record of all AI agent actions

---

## 🔌 LLM Provider Support

### Phase 1 (Current)
| Provider | Models | Use Case |
|----------|--------|----------|
| **Anthropic** | Claude Sonnet 4, Claude 3.5 Haiku | Security review, complex reasoning |
| **OpenAI** | GPT-4o, GPT-4o Mini | General review, CI summaries |

### Smart Routing
- Task complexity → model tier selection
- Cost cap → automatic downgrade to cheaper model
- Timeout → automatic fallback to secondary provider
- Per-repo overrides via settings

---

## 📁 Project Structure

```
├── src/
│   ├── index.ts              # Express API server
│   ├── worker.ts             # BullMQ worker process
│   ├── config/               # Environment + constants
│   ├── github/               # App auth, webhooks, API client
│   ├── queue/                # Redis connection, producers, workers
│   ├── engine/               # Review, CI analysis, fix, test gen, learning
│   ├── providers/            # OpenAI, Anthropic adapters + router
│   ├── policy/               # Cost caps, exclusions, deduplication
│   ├── formatter/            # Comment, summary, patch formatting
│   ├── security/             # Encryption, secret scanning, rate limiting
│   ├── audit/                # Structured audit logger
│   ├── api/                  # REST routes + middleware
│   └── utils/                # Logger, error classes
├── dashboard/                # React/Vite admin UI
├── prisma/                   # Database schema + seed
├── docker-compose.yml        # Full stack deployment
└── Dockerfile                # Multi-stage build
```

---

## 🛣️ Roadmap

- [ ] VS Code extension (shift-left analysis)
- [ ] Pre-commit hooks
- [ ] Slack/Discord notifications
- [ ] PR risk scoring
- [ ] Multi-repo dashboard with org analytics
- [ ] Plugin architecture for additional providers
- [ ] GitLab and Bitbucket support

---

## 📄 License

MIT — Free for personal and commercial use.

---

Built with ❤️ to make CI/CD less painful.
