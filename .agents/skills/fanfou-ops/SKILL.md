---
name: fanfou-ops
description: >-
  Standard operating runbook for Fanfou (meal-meet.com) production operations,
  deployments, event publishing, user data collection, Resend email broadcasts,
  and Feishu operational digests. Use whenever operating the live site, publishing
  or editing events, checking registrations/orders/reviews/emails, sending user
  broadcasts, or pushing releases to GitHub and Vercel.
---

# Fanfou (meal-meet.com) Agent Operations Runbook

This skill enables any AI agent working in this repository to safely deploy code
and run daily operations for **饭否 (`https://meal-meet.com`)**.

## 1. Release Pipeline (Local -> GitHub -> Vercel)

- **Git Remote**: `origin` -> `https://github.com/Obamacs/fanfou-push.git` (`main` branch).
- **Hosting**: Vercel project `obamacs-projects/timelefts`, aliased to `https://meal-meet.com`.
- **Standard Deployment Steps**:
  1. Verify locally before pushing: `npx tsc --noEmit && npm run lint && npm run build`.
  2. If `prisma/schema.prisma` changed, run `npm run migrate:deploy` **separately** (database migrations are intentionally decoupled from `npm run build` to avoid Supabase connection pool saturation).
  3. Commit and push to `origin main` -> Vercel automatically triggers a Production deployment.
  4. Smoke test live health after Vercel marks the deployment `Ready`:
     ```bash
     npm run ops -- health
     ```
  5. If only Vercel environment variables changed (no code diff), redeploy Production via `vercel redeploy <latest-prod-url> --target production`.

## 2. Authentication & Security Rules

- Production operational APIs accept either an Admin browser session or `Authorization: Bearer <OPS_API_KEY>` (implemented in `lib/api-helpers.ts` via `requireAdminOrOpsKey`).
- `scripts/ops.ts` automatically loads `OPS_API_KEY` and optional `OPS_BASE_URL` (defaults to `https://meal-meet.com`) from local `.env` or shell environment variables.
- **NEVER** commit `.env`, print raw secrets (`OPS_API_KEY`, `DATABASE_URL`, `CRON_SECRET`, `RESEND_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`), or hardcode keys in source files or docs.
- All mutating operations executed via `OPS_API_KEY` are automatically recorded in `AdminAuditLog` with `actor: "ops-api"`.

## 3. Safety Tiers (Mandatory Human-in-the-Loop)

Always classify every operational request into one of three tiers:

| Tier | Actions | Policy |
| :--- | :--- | :--- |
| **Green (Read-only)** | `health`, `summary`, `emails`, `events` | Execute directly and report concise findings. |
| **Yellow (Internal notify)** | `summary --feishu`, drafting event/email payloads | Execute or prepare draft, summarize results. |
| **Red (External / Public / Financial)** | Publishing live events (`event-create --execute`, `pool-generate --execute`), updating live event status, sending user emails (`broadcast --execute`), confirming/refunding orders, banning users | **MUST run `dryRun` first**, present exact preview (recipient count, event details, date/price/city) to the user, and wait for explicit confirmation before passing `--execute`. |

## 4. Operations CLI Reference (`npm run ops`)

`scripts/ops.ts` defaults mutating commands to `dryRun: true` unless `--execute` is explicitly provided.

### 4.1 Collect Operational Intelligence (`GET /api/admin/ops-summary`)

```bash
# 7-day operational snapshot (users, upcoming events, orders, reports, reviews, Resend stats)
npm run ops -- summary --days 7

# Collect 7-day snapshot and push a concise digest to Feishu
npm run ops -- summary --days 7 --feishu

# Skip Resend API call for faster DB-only check
npm run ops -- summary --days 14 --no-emails
```

### 4.2 Check Email Delivery History (`GET /api/admin/broadcast-email`)

```bash
# Summary for a specific Asia/Shanghai calendar date (YYYY-MM-DD)
npm run ops -- emails --date 2026-11-28

# Summary for the last 14 days (add --items to include per-recipient records)
npm run ops -- emails --days 14
```

### 4.3 List & Publish Events (`GET /api/admin/events`, `POST /api/admin/events/create`, `PUT /api/admin/events/[eventId]/update`)

Valid `type` values (from `lib/constants.ts`):
`聚餐晚宴`, `饮品小聚`, `运动健身`, `文化娱乐`, `户外探索`, `学习分享`, `创意手工`, `其他`

Primary operating `city` values:
`长沙`, `北京`, `上海`, `广州`, `深圳`, `成都`, `杭州`, `武汉`, `南京`, `宜春`

```bash
# List upcoming events (optional --status UPCOMING|ONGOING|COMPLETED|CANCELLED, --city)
npm run ops -- events --status UPCOMING --city 长沙

# Step 1: Write payload JSON (e.g. /tmp/event.json) and preview with dryRun (default)
npm run ops -- event-create --file /tmp/event.json

# Step 2: Only after user explicitly confirms preview, publish live
npm run ops -- event-create --file /tmp/event.json --execute

# Update existing event fields or status
npm run ops -- event-update --id <eventId> --file /tmp/event-patch.json
```

Example `/tmp/event.json`:
```json
{
  "title": "长沙周四晚 · 6人湘菜盲盒晚餐",
  "description": "6位同城新朋友围坐一桌，下班后轻松破冰。",
  "type": "聚餐晚宴",
  "city": "长沙",
  "address": "揭晓前可填写具体餐厅地址（活动前24小时自动对已报名用户揭晓）",
  "date": "2026-12-17T11:30:00.000Z",
  "maxAttendees": 6,
  "priceAmount": 15,
  "estimatedSpend": "￥80-120/人",
  "estimatedCuisine": "湘菜",
  "estimatedSpicy": "微辣",
  "alcoholPolicy": "自由饮酒"
}
```
Note: `date` is ISO 8601 UTC (`11:30:00.000Z` = `19:30` Asia/Shanghai, `12:00:00.000Z` = `20:00` Asia/Shanghai).

### 4.4 Generate Weekly Thursday Pool Events (`POST /api/admin/events/generate`)

```bash
# Dry-run preview for specific cities (omit --cities for default 7 operating cities)
npm run ops -- pool-generate --cities 长沙,北京

# Execute after user confirmation
npm run ops -- pool-generate --cities 长沙,北京 --execute
```

### 4.5 Targeted User Email Broadcast (`POST /api/admin/broadcast-email`)

```bash
# Step 1: Dry-run to inspect exact recipient count and skipped accounts
npm run ops -- broadcast --file /tmp/broadcast.json

# Step 2: Only after user explicitly confirms subject, body, link, and recipient count
npm run ops -- broadcast --file /tmp/broadcast.json --execute
```

Example `/tmp/broadcast.json`:
```json
{
  "subject": "饭否本周四晚餐席位开放报名！🍚",
  "paragraphs": [
    "饭否的老朋友，你好！",
    "本周四晚长沙 6 人盲盒晚餐已开放报名，欢迎点击下方按钮锁定席位。"
  ],
  "ctaText": "立即查看活动并报名",
  "ctaUrl": "https://meal-meet.com/events",
  "filter": {
    "city": "长沙",
    "onlyOnboarded": false,
    "onlyNoPhone": false,
    "excludeEventId": ""
  }
}
```
Omit unused keys inside `filter` (or omit `filter` altogether to target all active, non-banned registered email users excluding test/admin domains).

## 5. Weekly Operations Playbook (Standard SOP)

Reusable templates live in `.agents/skills/fanfou-ops/examples/`:
- [event-thursday-dinner.json](./examples/event-thursday-dinner.json) — Weekly Thursday 6-seat dinner template
- [broadcast-event-invite.json](./examples/broadcast-event-invite.json) — New event launch invitation email
- [broadcast-seat-fill.json](./examples/broadcast-seat-fill.json) — Targeted seat-fill reminder excluding already-registered users

Standard weekly cadence (Asia/Shanghai):
1. **Daily 09:30 (Automated via GitHub Actions -> Feishu)**:
   - `.github/workflows/ops-automation.yml` checks `/api/health` and triggers `GET /api/cron/ops-digest?mode=daily`, pushing new signups, open seats, pending orders/refunds, reports, and email stats to Feishu.
   - Manual equivalent: `npm run ops -- digest --mode daily` (add `--dry-run` to preview without sending).
2. **Monday 10:00 (Weekly Review & Thursday Launch)**:
   - Automated weekly digest runs `GET /api/cron/ops-digest?mode=weekly`.
   - Agent checks `npm run ops -- events --status UPCOMING`. If no Thursday event exists yet, prepare an event payload from `event-thursday-dinner.json`, run `npm run ops -- event-create --file <json>` (`dryRun`), present preview to the user, and publish with `--execute` once confirmed.
   - Follow up with a `dryRun` preview of `broadcast-event-invite.json` targeting the event city; send with `--execute` after user approval.
3. **Wednesday 18:00 (Seat-Fill Check)**:
   - Run `npm run ops -- summary --days 3 --no-emails`.
   - If any Thursday event has `seatsRemaining > 0`, draft `broadcast-seat-fill.json` with `filter.excludeEventId` set to that event ID, run `dryRun`, and send after user approval.
4. **Thursday (Event Day)**:
   - Existing cron `/api/cron/notify-events` handles 24h restaurant reveal emails and 3h reminders automatically.
5. **Friday 12:00 (Post-Event Wrap-Up)**:
   - Run `npm run ops -- summary --days 7` to review attendance, `EventReview` scores/comments, and `eligibleRefundOrders`. Present refund checklist to the user for approval.

## 6. Verification Checklist

After any operational write or release:
1. Confirm HTTP `200`/`201` output from `npm run ops`.
2. For event publishing, verify the event appears in `npm run ops -- events --status UPCOMING`.
3. For email broadcasts, verify `sentCount` and `errors: []`, and optionally re-check delivery status via `npm run ops -- emails --days 1`.
4. Clean up any temporary `/tmp/*.json` payload files if no longer needed.
