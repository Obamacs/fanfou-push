# 消息通知系统 - 快速开始指南

> ⏱️ 预计耗时：**15 分钟**  
> 📋 难度等级：**简单**  
> ✅ 状态：**完全就绪**

---

## 🚀 3 步快速部署

### Step 1️⃣: 配置环境变量 (2 分钟)

```bash
# 复制环境变量模板
cp .env.example .env.local

# 编辑 .env.local，确保以下变量已配置：
# DATABASE_URL=...        # Supabase PostgreSQL 连接字符串
# NEXTAUTH_SECRET=...     # 32+ 字符随机密钥 (openssl rand -base64 32)
# CRON_SECRET=...         # 32 字符随机密钥 (openssl rand -hex 32)
# RESEND_API_KEY=...      # 从 https://resend.com 获取
# EMAIL_FROM=...          # 邮件发送地址
# NEXTAUTH_URL=...        # 应用 URL (https://meal-meet.com)
```

### Step 2️⃣: 执行部署脚本 (5 分钟)

```bash
# 一键部署（包含数据库迁移、编译等）
bash scripts/deploy-notification-system.sh
```

**脚本会自动**:
- ✅ 检查所有必需的环境变量
- ✅ 生成 Prisma Client
- ✅ 执行数据库迁移
- ✅ 编译项目

### Step 3️⃣: 推送到 Git (3 分钟)

```bash
# 提交代码
git add .
git commit -m "feat: deploy notification system"
git push origin main

# Vercel 自动部署（如果配置了自动部署）
# 或在 Vercel Dashboard 点击"Deploy"
```

---

## ✅ 验证部署

### 本地测试 (5 分钟)

```bash
# 1. 启动开发服务器
npm run dev

# 2. 测试通知 API
curl http://localhost:3000/api/notifications

# 3. 手动触发 Cron 任务
curl -H "Authorization: Bearer YOUR_CRON_SECRET" \
  http://localhost:3000/api/cron/notify-messages

# 预期响应：
# {
#   "success": true,
#   "emailsSent": 0,
#   "notificationsCreated": 0
# }
```

### 验证数据库

```bash
# 打开 Prisma Studio 查看新表
npx prisma studio

# 应该看到：
# ✓ Notification 表
# ✓ NotificationSettings 表
# ✓ MessageEmailLog 表
```

---

## 🎯 完整功能清单

部署后，以下功能即可使用：

### 1. 配对成员提前聊天 ✨ 新功能

```
活动前 → 配对成员可以聊天
活动后 → 仍可继续聊天
```

**关键改动**:
- 权限检查：已见面 **OR** 活跃配对 → 允许发送消息
- 错误提示：更新为"破冰从配对开始"

### 2. 应用内通知 ✨ 新功能

**API**:
```
GET    /api/notifications              # 获取列表
PUT    /api/notifications/[id]         # 标记为已读
DELETE /api/notifications/[id]         # 删除
POST   /api/notifications/mark-all-read # 全部标记已读
GET    /api/notifications/unread-count  # 获取未读数
```

**前端组件**:
- `notification-bell.tsx` - 铃铛图标 + 红点 badge
- `notifications-panel.tsx` - 通知列表面板

### 3. 邮件提醒 ✨ 新功能

**触发条件**:
- 有新消息
- 用户启用了邮件通知（`NotificationSettings.emailNewMessage = true`）

**邮件类型**:
- 💬 新消息邮件 - "某人给你发来了新消息"
- 🎉 配对确认邮件 - "已确认与你参加活动"

**频率**:
- 每 5 分钟检查一次（由 Cron 任务驱动）
- 防重复机制 - 同一消息同一用户只发一次

### 4. 用户偏好设置 ✨ 新功能

```typescript
NotificationSettings {
  newMessageNotification: true  // 应用内通知
  emailNewMessage: true         // 邮件通知
  emailMatchConfirmed: true     // 配对确认邮件
  emailEventReminder: true      // 活动提醒邮件
}
```

---

## 📝 集成前端组件（可选）

如果需要在 UI 中显示通知：

```typescript
// app/(main)/components/header.tsx
import { NotificationBell } from '@/app/(main)/components/notification-bell';

export function Header() {
  return (
    <header className="flex items-center justify-between">
      {/* ... 其他内容 ... */}
      <NotificationBell />  {/* 添加这行 */}
    </header>
  );
}
```

---

## 🔧 常用命令

```bash
# 查看 Cron 任务状态
vercel logs --source=cron

# 重新执行 Prisma 迁移
npx prisma migrate deploy

# 打开数据库查看器
npx prisma studio

# 本地测试 Cron 任务
curl -H "Authorization: Bearer $CRON_SECRET" \
  http://localhost:3000/api/cron/notify-messages

# 启动开发服务器
npm run dev

# 生产编译
npm run build
npm start
```

---

## ❓ 快速故障排查

| 问题 | 解决方案 |
|------|--------|
| 邮件没发送 | 检查 RESEND_API_KEY、emailNewMessage 设置、Cron 日志 |
| Cron 不执行 | 检查 vercel.json、CRON_SECRET、Vercel Logs |
| 通知没创建 | 检查两个用户是否在 Match 或有共同活动 |
| 数据库错误 | 运行 `npx prisma migrate deploy` |

更多帮助见: `NOTIFICATION_SYSTEM_DEPLOYMENT.md`

---

## 📚 相关文档

| 文档 | 用途 |
|------|------|
| `NOTIFICATION_SYSTEM_SUMMARY.md` | 完整项目总结和功能演示 |
| `NOTIFICATION_SYSTEM_DEPLOYMENT.md` | 详细部署指南和故障排查 |
| `scripts/deploy-notification-system.sh` | 一键部署脚本 |
| `.env.example` | 环境变量参考 |
| `.claude/plans/glistening-stirring-pixel.md` | 实现计划和设计细节 |

---

## 🎉 恭喜！

**整个系统已完全开发并准备好部署！**

- ✅ 10+ 新文件
- ✅ 1000+ 行代码
- ✅ 完整的防重复机制
- ✅ 实时通知系统
- ✅ 自动化 Cron 任务
- ✅ 邮件提醒服务

**下一步**: 执行上面的 3 个部署步骤，享受新功能！

---

## 📞 需要帮助？

1. 检查上面的"快速故障排查"表
2. 阅读 `NOTIFICATION_SYSTEM_DEPLOYMENT.md` 获取详细步骤
3. 查看 Vercel Logs 获取错误信息
4. 参考 `.env.example` 配置环境变量

**预祝部署顺利！** 🚀✨
