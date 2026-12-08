<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

<!-- BEGIN:fanfou-ops-agent-rules -->
# Fanfou (`meal-meet.com`) Deployment & Operations Guide for All Agents

This repository powers **饭否 (`https://meal-meet.com`)**. Any AI agent (Antigravity, Claude Code, Codex, Cursor, etc.) can deploy updates and run site operations using the standardized interfaces below.

## 1. Deployment Workflow (Local -> GitHub -> Vercel)

- **Repository**: `origin` (`https://github.com/Obamacs/fanfou-push.git`, branch `main`).
- **Production Deployment**: Pushing to `origin main` automatically triggers Vercel Production deployment (`obamacs-projects/timelefts` -> `https://meal-meet.com`).
- **Pre-push Verification**: Run `npx tsc --noEmit && npm run lint && npm run build`.
- **Database Migrations**: `prisma migrate deploy` is intentionally decoupled from `npm run build`. Run `npm run migrate:deploy` separately whenever `prisma/schema.prisma` changes.
- **Post-deploy Smoke Test**: Run `npm run ops -- health` to verify live database connectivity (`GET https://meal-meet.com/api/health`).

## 2. Agent Operations (`npm run ops`)

Full operations runbook & API schemas live in `.agents/skills/fanfou-ops/SKILL.md`. Read it before executing operational tasks.

- **CLI Entrypoint**: `scripts/ops.ts` (`npm run ops -- <command>`), authenticated via `OPS_API_KEY` from local `.env` (must match Vercel Production `OPS_API_KEY`).
- **Key Endpoints** (all authenticated by `requireAdminOrOpsKey` in `lib/api-helpers.ts` and logged to `AdminAuditLog`):
  - `GET /api/admin/ops-summary` (`npm run ops -- summary [--days 7] [--feishu]`) — collect users, upcoming event seats, pending orders/refunds, reports, reviews, and Resend email stats.
  - `GET /api/cron/ops-digest` (`npm run ops -- digest [--mode daily|weekly] [--dry-run]`) — generate and push daily/weekly operational digests to Feishu (also scheduled via `.github/workflows/ops-automation.yml`).
  - `GET /api/admin/broadcast-email` (`npm run ops -- emails [--date YYYY-MM-DD | --days 14]`) — query Resend delivery statistics and audit history.
  - `POST /api/admin/broadcast-email` (`npm run ops -- broadcast --file <json> [--execute]`) — targeted user email broadcast (supports city, onboarding, no-phone, and event-exclusion filters).
  - `GET /api/admin/events` (`npm run ops -- events [--status UPCOMING] [--city 长沙]`) — list events.
  - `POST /api/admin/events/create` (`npm run ops -- event-create --file <json> [--execute]`) — publish events with full metadata.
  - `PUT /api/admin/events/[eventId]/update` (`npm run ops -- event-update --id <id> --file <json>`) — update event fields or status.
  - `POST /api/admin/events/generate` (`npm run ops -- pool-generate [--cities ...] [--execute]`) — generate next Thursday dinner pools.

## 3. Mandatory Safety Rules

1. **Always Preview Before High-Risk Writes**: For public event creation (`event-create`), pool generation (`pool-generate`), mass emails (`broadcast`), order confirmations/refunds, or user bans, **run `dryRun` first** (default behavior of `npm run ops`), show the user the exact preview/recipient count, and wait for explicit confirmation before passing `--execute`.
2. **Read-Only Checks Can Run Directly**: `health`, `summary`, `emails`, and `events` can be executed without prior confirmation.
3. **Protect Secrets**: Never commit `.env` or print raw values of `OPS_API_KEY`, `DATABASE_URL`, `CRON_SECRET`, `RESEND_API_KEY`, or Supabase keys into git history or user-facing documents.
<!-- END:fanfou-ops-agent-rules -->
