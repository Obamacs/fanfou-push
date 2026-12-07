# 消息通知系统 - 部署前检查清单

**版本**: 1.0.0  
**日期**: 2026-12-07  
**状态**: ✅ 准备部署

---

## 📋 部署前检查清单

### 环境变量配置

- [ ] `DATABASE_URL` - PostgreSQL 连接字符串
  ```bash
  # 验证
  npx prisma studio  # 应能打开数据库
  ```

- [ ] `NEXTAUTH_SECRET` - 32+ 字符随机密钥
  ```bash
  # 生成
  openssl rand -base64 32
  ```

- [ ] `CRON_SECRET` - 32 字符随机密钥
  ```bash
  # 生成
  openssl rand -hex 32
  ```

- [ ] `RESEND_API_KEY` - Resend 邮件 API 密钥
  - [ ] 从 https://resend.com 获取
  - [ ] 密钥格式: `re_...`

- [ ] `EMAIL_FROM` - 邮件发送地址
  - [ ] 格式: `饭否 <noreply@mail.meal-meet.com>`

- [ ] `NEXTAUTH_URL` - 应用域名
  - [ ] 生产: `https://meal-meet.com`
  - [ ] 测试: `https://staging.meal-meet.com`

### 代码检查

- [ ] `vercel.json` 已更新
  ```json
  {
    "crons": [
      {"path": "/api/cron/notify-messages", "schedule": "*/5 * * * *"}
    ]
  }
  ```

- [ ] `prisma/schema.prisma` 已修改
  - [ ] User 模型添加了 notifications 和 notificationSettings
  - [ ] DirectMessage 模型添加了 emailLogs

- [ ] 新增的 API 路由存在
  - [ ] `app/api/notifications/route.ts`
  - [ ] `app/api/notifications/[id]/route.ts`
  - [ ] `app/api/notifications/mark-all-read/route.ts`
  - [ ] `app/api/notifications/unread-count/route.ts`
  - [ ] `app/api/cron/notify-messages/route.ts`

- [ ] 邮件模板已添加
  - [ ] `lib/email.ts` 中有 `sendNewMessageEmail()`
  - [ ] `lib/email.ts` 中有 `sendMatchConfirmedEmail()`

- [ ] 前端组件已创建
  - [ ] `app/(main)/components/notification-bell.tsx`
  - [ ] `app/(main)/components/notifications-panel.tsx`

### 本地测试

- [ ] 项目编译成功
  ```bash
  npm run build
  # 无编译错误
  ```

- [ ] Prisma Client 已生成
  ```bash
  npx prisma generate
  # ✔ Generated Prisma Client
  ```

- [ ] 数据库迁移已执行
  ```bash
  npx prisma migrate deploy
  # 或 npx prisma migrate dev
  ```

- [ ] 新表已创建
  ```bash
  npx prisma studio
  # 检查：Notification, NotificationSettings, MessageEmailLog
  ```

- [ ] 通知 API 可访问
  ```bash
  npm run dev
  curl http://localhost:3000/api/notifications
  # 返回 200 和通知列表
  ```

- [ ] Cron 任务可手动触发
  ```bash
  curl -H "Authorization: Bearer YOUR_CRON_SECRET" \
    http://localhost:3000/api/cron/notify-messages
  # 返回 200 和执行统计
  ```

### 安全检查

- [ ] 所有 API 都有身份验证
  - [ ] `requireAuth()` 检查已添加
  - [ ] `requireAdmin()` 检查已添加
  - [ ] Cron 有 `CRON_SECRET` 验证

- [ ] 防重复机制已验证
  - [ ] `MessageEmailLog` 表有 `UNIQUE([messageId, userId])`
  - [ ] Cron 中有原子操作检查

- [ ] HTML 转义已实现
  - [ ] 邮件模板中有 `escapeHtml()`
  - [ ] 防止 XSS 攻击

- [ ] 权限检查已验证
  - [ ] 用户只能访问自己的通知
  - [ ] 消息权限检查包括 "已见面 OR 活跃配对"

### 文档检查

- [ ] 文档已创建
  - [ ] `QUICK_START.md` - 快速开始指南
  - [ ] `NOTIFICATION_SYSTEM_SUMMARY.md` - 完整总结
  - [ ] `NOTIFICATION_SYSTEM_DEPLOYMENT.md` - 部署指南
  - [ ] `.env.example` - 环境变量参考

- [ ] 脚本已创建
  - [ ] `scripts/deploy-notification-system.sh` - 部署脚本

---

## 🚀 部署步骤

### Step 1: 最终确认（5 分钟）

```bash
# 1. 确认所有环境变量已配置
echo $DATABASE_URL
echo $CRON_SECRET
echo $RESEND_API_KEY

# 2. 确认代码无未提交的更改
git status
# 应该是 "nothing to commit, working tree clean"

# 3. 确认最新代码已 pull
git pull origin main
```

### Step 2: 本地最后验证（10 分钟）

```bash
# 1. 完全重新编译
npm run build

# 2. 检查是否有编译错误
# 应该看到：
# ✓ Compiled successfully
# ✓ Generated Prisma Client

# 3. 本地启动验证（可选）
npm run dev
# 访问 http://localhost:3000
# 检查是否有运行时错误
```

### Step 3: 推送到 Git（3 分钟）

```bash
# 添加所有更改
git add .

# 提交（包含清晰的消息）
git commit -m "feat: add notification system with cron jobs

- Add Notification, NotificationSettings, MessageEmailLog models
- Expand message permissions (match members can chat before event)
- Create 5 notification API endpoints
- Add email notification templates
- Implement notify-messages Cron task
- Add frontend notification components
- Configure vercel.json for automatic Cron execution"

# 推送到主分支
git push origin main
```

### Step 4: Vercel 部署（5 分钟）

**选项 A: 自动部署（推荐）**
- [ ] 在 Vercel Dashboard 中查看部署进度
- [ ] 等待部署完成（绿色 ✓）
- [ ] 检查构建日志无错误

**选项 B: 手动部署**
```bash
vercel deploy --prod
# 等待部署完成
```

### Step 5: 生产验证（5 分钟）

```bash
# 1. 检查 API 可访问
curl https://meal-meet.com/api/notifications

# 2. 查看 Cron 任务状态
vercel logs --source=cron

# 3. 检查数据库是否正确初始化
# 在 Supabase Dashboard 查看表

# 4. 发送测试消息并验证邮件
# 应在 5-10 分钟内收到邮件
```

---

## 🔄 部署后验证

### 功能验证

- [ ] **消息权限扩展**
  - [ ] 配对用户可以提前聊天
  - [ ] 错误提示已更新

- [ ] **应用内通知**
  - [ ] 发送消息后创建通知
  - [ ] 通知 API 返回正确数据
  - [ ] 未读计数正确

- [ ] **邮件提醒**
  - [ ] Cron 任务每 5 分钟运行
  - [ ] 新消息 5-10 分钟内发送邮件
  - [ ] 防重复机制生效

- [ ] **用户偏好**
  - [ ] 用户可以关闭邮件提醒
  - [ ] 关闭后不再收到邮件（但仍有应用内通知）

### 性能监控

- [ ] **Cron 执行时间** < 30 秒
  ```
  vercel logs --source=cron
  # 查看每次执行的耗时
  ```

- [ ] **数据库查询** 无 N+1 问题
  - [ ] 使用了适当的索引
  - [ ] 查询响应时间 < 1000ms

- [ ] **邮件发送** 100% 成功率
  ```
  Resend Dashboard → 查看发送统计
  ```

### 错误监控

- [ ] 设置 Vercel 告警
  - [ ] Cron 任务失败时通知
  - [ ] 500 错误时通知

- [ ] 配置 Resend 告警
  - [ ] 邮件发送失败时通知

---

## ⚠️ 回滚计划

如果需要紧急回滚：

```bash
# 1. 恢复到之前的 commit
git revert HEAD

# 2. 推送
git push origin main

# 3. Vercel 自动重新部署
# 完成后，系统恢复到之前版本
```

**回滚时间**: 约 5-10 分钟

---

## 📊 预期影响

| 方面 | 影响 | 级别 |
|------|------|------|
| 用户体验 | 新增通知和邮件功能 | 低 |
| 系统性能 | Cron 任务每 5 分钟运行 | 低 |
| 数据库 | 新增 3 个表 | 低 |
| API 响应 | 消息 API 多 1 个查询 | 低 |
| 邮件成本 | 每个新消息发送 1 封邮件 | 中 |

---

## ✅ 最终确认

在点击"部署"之前，请确认：

- [ ] 所有上述检查项已完成
- [ ] 没有遗漏的配置
- [ ] 代码已经过 review
- [ ] 团队成员已知悉此部署
- [ ] 有应急计划（回滚方案）

---

## 📞 部署支持

| 问题 | 联系方式 |
|------|--------|
| 编译错误 | 查看构建日志 → `npm run build` 本地重现 |
| 数据库错误 | Supabase Dashboard → 查看数据库状态 |
| Cron 不执行 | Vercel Logs → 查看 Cron 执行日志 |
| 邮件未发送 | Resend Dashboard → 查看发送日志 |

---

## 🎉 准备好了吗？

**如果所有检查项都已完成 ✅，你可以安全地部署此系统！**

---

**最后更新**: 2026-12-07  
**下一步**: 执行 "部署步骤" 中的 Step 1-5

Good luck! 🚀
