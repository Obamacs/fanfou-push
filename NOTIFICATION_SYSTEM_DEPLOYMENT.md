# 消息通知系统 - 部署与配置指南

## 概述

本文档说明如何部署和配置新的消息通知系统。系统包含：
- 应用内通知（Notification）
- 通知偏好设置（NotificationSettings）
- 邮件发送日志（MessageEmailLog）
- 消息提醒 Cron 任务
- 前端通知组件

---

## 1️⃣ 数据库迁移

### 步骤 1: 检查 DATABASE_URL

确保你的环境中配置了 `DATABASE_URL`。对于 Supabase：

```bash
export DATABASE_URL="postgresql://[user]:[password]@[host]:5432/[database]"
```

### 步骤 2: 执行 Migration

```bash
# 开发环境
npx prisma migrate dev

# 生产环境（Supabase）
npx prisma migrate deploy
```

### 步骤 3: 验证表创建

```bash
npx prisma studio  # 打开 Prisma Studio 查看新表
```

应该看到三个新表：
- ✅ `Notification` - 通知记录
- ✅ `NotificationSettings` - 用户通知偏好
- ✅ `MessageEmailLog` - 邮件发送日志

---

## 2️⃣ 环境变量配置

### 必需的环境变量

创建或更新 `.env.local`（开发）或 `.env.production`（生产）：

```bash
# 1. 数据库连接
DATABASE_URL="postgresql://..."

# 2. NextAuth 配置
NEXTAUTH_SECRET="至少32个字符的随机字符串"
NEXTAUTH_URL="https://你的域名"

# 3. 邮件服务（Resend）
RESEND_API_KEY="re_xxx..."  # 从 https://resend.com 获取
EMAIL_FROM="饭否 <noreply@mail.meal-meet.com>"

# 4. Cron 认证
CRON_SECRET="你的cron秘钥"  # 用于保护 /api/cron/* 路由
```

### 生成安全的随机密钥

```bash
# 生成 NEXTAUTH_SECRET
openssl rand -base64 32

# 生成 CRON_SECRET
openssl rand -hex 32
```

---

## 3️⃣ Cron 任务配置

### 配置方案 A: Vercel Cron（推荐）

✅ **已自动配置在 `vercel.json` 中**

```json
{
  "crons": [
    {
      "path": "/api/cron/notify-events",
      "schedule": "*/5 * * * *"  // 每 5 分钟运行一次
    },
    {
      "path": "/api/cron/notify-messages",
      "schedule": "*/5 * * * *"  // 每 5 分钟运行一次（新增）
    }
  ]
}
```

**部署到 Vercel 时自动生效，无需额外配置。**

### 配置方案 B: 外部 Cron 服务

如果不使用 Vercel，可用其他服务（如 EasyCron、IFTTT）：

**URL**:
```
https://your-domain.com/api/cron/notify-messages?Authorization=Bearer%20YOUR_CRON_SECRET
```

**请求头**:
```
Authorization: Bearer YOUR_CRON_SECRET
```

**频率**: 每 5 分钟

### 配置方案 C: GitHub Actions（可选）

创建 `.github/workflows/cron-jobs.yml`:

```yaml
name: Cron Jobs

on:
  schedule:
    - cron: '*/5 * * * *'  # 每 5 分钟

jobs:
  notify-messages:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger message notifications
        run: |
          curl -H "Authorization: Bearer ${{ secrets.CRON_SECRET }}" \
            https://your-domain.com/api/cron/notify-messages
```

---

## 4️⃣ 前端集成（可选）

如果需要在 UI 中显示通知铃铛，编辑你的 Header 组件：

```typescript
// app/(main)/components/header.tsx
import { NotificationBell } from '@/app/(main)/components/notification-bell';
import { NotificationsPanel } from '@/app/(main)/components/notifications-panel';

export function Header() {
  return (
    <header className="flex items-center justify-between">
      {/* ... 其他内容 ... */}
      
      {/* 在 Header 右侧添加通知铃铛 */}
      <NotificationBell />
    </header>
  );
}
```

---

## 5️⃣ 本地测试

### 测试 1: 验证数据库连接

```bash
npx prisma studio
# 应该能打开 Prisma Studio 并看到新表
```

### 测试 2: 手动触发 Cron 任务

```bash
# 在开发环境测试
curl -H "Authorization: Bearer your-cron-secret" \
  http://localhost:3000/api/cron/notify-messages

# 预期响应：
# {
#   "success": true,
#   "emailsSent": 0,
#   "notificationsCreated": 0,
#   "totalMessagesProcessed": 0
# }
```

### 测试 3: 完整消息流程

1. **创建配对用户**
   - 创建两个用户账号
   - 进行一次配对

2. **发送消息**
   ```bash
   curl -X POST http://localhost:3000/api/messages/send \
     -H "Content-Type: application/json" \
     -H "Authorization: Bearer [token]" \
     -d '{
       "receiverId": "user_id",
       "content": "你好，很高兴认识你！"
     }'
   ```

3. **检查通知创建**
   ```bash
   curl http://localhost:3000/api/notifications \
     -H "Authorization: Bearer [receiver_token]"
   
   # 应该看到新通知：
   # {
   #   "type": "NEW_MESSAGE",
   #   "title": "发送者名字 发来了新消息",
   #   "content": "你好，很高兴认识你！"
   # }
   ```

4. **测试 Cron 邮件发送**
   ```bash
   curl -H "Authorization: Bearer your-cron-secret" \
     http://localhost:3000/api/cron/notify-messages
   
   # 检查邮件是否通过 Resend 发送
   ```

---

## 6️⃣ 生产部署检查清单

### 部署前

- [ ] 所有环境变量已配置
  - [ ] `DATABASE_URL`
  - [ ] `NEXTAUTH_SECRET`
  - [ ] `CRON_SECRET`
  - [ ] `RESEND_API_KEY`

- [ ] Prisma Migration 已执行
  ```bash
  npx prisma migrate deploy
  ```

- [ ] `vercel.json` 中 Cron 配置已添加

- [ ] 前端通知组件已集成（如需要）

### 部署

```bash
# 1. 生成 Prisma Client
npm run build

# 2. 推送到 Git
git add .
git commit -m "feat: add notification system with cron jobs"
git push

# 3. Vercel 自动部署（如果配置了自动部署）
# 或在 Vercel Dashboard 点击 "Deploy"
```

### 部署后验证

- [ ] 访问 `/api/notifications` 验证 API 可访问
- [ ] 检查 Vercel Logs 中 Cron 任务执行
- [ ] 在管理员面板观察消息 → 通知 → 邮件流程
- [ ] 验证数据库中有 `MessageEmailLog` 记录

---

## 7️⃣ 监控与告警

### Vercel 中查看 Cron 日志

1. 登录 Vercel Dashboard
2. 选择项目
3. 进入 "Deployments" → "Cron Jobs"
4. 查看执行历史和错误

### 本地日志

在 `/api/cron/notify-messages` 中已包含：

```typescript
console.log(`[Cron] 发送了 ${sentMessageIds.length} 条邮件`);
console.error(`[Cron] 失败: ${errors}`);
```

在生产环境中，这些日志会出现在：
- **Vercel Logs**: Vercel Dashboard → Logs
- **Supabase Logs**: 如果使用 Supabase Functions

### 告警配置（可选）

如果希望在 Cron 任务失败时收到通知，可配置：

```bash
# .env.production
FEISHU_APP_ID="xxx"
FEISHU_APP_SECRET="xxx"
FEISHU_RECEIVE_ID="xxx"
```

然后在 `/api/cron/notify-messages` 中使用 `sendAlert()` 函数（如 `/lib/alert.ts` 所定义）。

---

## 8️⃣ 常见问题

### Q: Cron 任务没有执行？

**A**: 检查以下几点：
1. ✅ Vercel 部署是否完成
2. ✅ `vercel.json` 中 Cron 路径是否正确
3. ✅ 环境变量 `CRON_SECRET` 是否配置
4. ✅ 检查 Vercel Logs 中是否有错误

### Q: 邮件没有发送？

**A**: 检查以下几点：
1. ✅ `RESEND_API_KEY` 是否正确
2. ✅ 收件人邮箱是否有效
3. ✅ Resend Dashboard 中是否显示发送失败
4. ✅ `NotificationSettings.emailNewMessage` 是否为 `true`

### Q: 通知没有创建？

**A**: 检查以下几点：
1. ✅ 两个用户是否在 `Match` 中或有共同参加的活动
2. ✅ 消息发送是否成功（检查 `/api/messages/send` 响应）
3. ✅ 数据库迁移是否完成

### Q: 重复发送邮件怎么办？

**A**: 系统已有防重复机制：
- `MessageEmailLog` 表中有 `UNIQUE([messageId, userId])` 约束
- 每个 Cron 周期检查此表，避免重复发送

如果仍有重复，可以：
```sql
-- 清理重复的日志
DELETE FROM "MessageEmailLog" 
WHERE id NOT IN (
  SELECT DISTINCT ON (messageId, userId) id 
  FROM "MessageEmailLog"
);
```

---

## 9️⃣ 性能优化

### 数据库查询优化

已添加必要的索引：
```sql
CREATE INDEX "Notification_userId_isRead_createdAt_idx" 
  ON "Notification"("userId", "isRead", "createdAt");
CREATE INDEX "MessageEmailLog_sentAt_idx" ON "MessageEmailLog"("sentAt");
```

### 邮件发送优化

- ✅ 分批发送（chunkSize=5）
- ✅ 并发控制（Promise.all）
- ✅ 错误重试（下一个 Cron 周期）

### Cron 任务优化

建议调整 Cron 频率：

| 场景 | 频率 | 说明 |
|------|------|------|
| 高活跃 | `*/2 * * * *` | 每 2 分钟（邮件更及时） |
| 正常 | `*/5 * * * *` | 每 5 分钟（平衡） |
| 低活跃 | `*/15 * * * *` | 每 15 分钟（节省资源） |

---

## 🔟 回滚指南

如果需要回滚通知系统：

```bash
# 1. 回滚 Prisma Migration
npx prisma migrate resolve --rolled-back 20261207232457_add_notification_system

# 2. 删除新增的 API 路由
rm -rf app/api/notifications
rm -rf app/api/cron/notify-messages

# 3. 删除前端组件
rm -rf app/'(main)'/components/notification-bell.tsx
rm -rf app/'(main)'/components/notifications-panel.tsx

# 4. 恢复 vercel.json
# 删除 "crons" 部分

# 5. 重新部署
npm run build
git add .
git commit -m "revert: remove notification system"
git push
```

---

## 📞 支持

遇到问题？

1. 检查上方 "常见问题" 章节
2. 查看 Vercel Logs：`vercel logs`
3. 检查数据库：`npx prisma studio`
4. 查看邮件服务：Resend Dashboard

---

**祝部署顺利！** 🚀
