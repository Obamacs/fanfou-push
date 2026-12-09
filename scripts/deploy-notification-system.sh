#!/bin/bash

set -e

echo "🚀 MealMeet 消息通知系统 - 快速部署脚本"
echo "========================================"
echo ""

# 检查必要的环境变量
echo "📋 检查环境变量..."

required_vars=("DATABASE_URL" "NEXTAUTH_SECRET" "CRON_SECRET" "RESEND_API_KEY")
missing_vars=()

for var in "${required_vars[@]}"; do
  if [ -z "${!var}" ]; then
    missing_vars+=("$var")
  else
    echo "✅ $var 已配置"
  fi
done

if [ ${#missing_vars[@]} -gt 0 ]; then
  echo ""
  echo "❌ 以下环境变量未配置："
  for var in "${missing_vars[@]}"; do
    echo "   - $var"
  done
  echo ""
  echo "请在 .env.local 或系统环境中配置这些变量"
  echo "参考 .env.example 获取更多信息"
  exit 1
fi

echo ""
echo "✅ 所有必需的环境变量已配置"
echo ""

# 生成 Prisma Client
echo "🔧 生成 Prisma Client..."
npx prisma generate

# 执行数据库迁移
echo ""
echo "💾 执行数据库迁移..."
npx prisma migrate deploy

echo ""
echo "✅ 数据库迁移完成"
echo ""

# 验证新表创建
echo "🔍 验证新表创建..."
echo "运行以下命令来验证："
echo ""
echo "  npx prisma studio"
echo ""
echo "应该看到三个新表："
echo "  ✓ Notification"
echo "  ✓ NotificationSettings"
echo "  ✓ MessageEmailLog"
echo ""

# 编译项目
echo "🏗️  编译项目..."
npm run build

echo ""
echo "========================================"
echo "✅ 部署完成！"
echo "========================================"
echo ""
echo "📝 后续步骤："
echo ""
echo "1. 确认 vercel.json 中的 Cron 配置："
echo "   {\"crons\": [{\"path\": \"/api/cron/notify-messages\", \"schedule\": \"*/5 * * * *\"}]}"
echo ""
echo "2. 推送代码到 Git："
echo "   git add ."
echo "   git commit -m 'feat: deploy notification system'"
echo "   git push"
echo ""
echo "3. Vercel 自动部署（如果配置了自动部署）"
echo ""
echo "4. 在 Vercel Dashboard 验证 Cron 任务状态"
echo ""
echo "5. 本地测试（可选）："
echo "   curl -H 'Authorization: Bearer $CRON_SECRET' \\"
echo "     http://localhost:3000/api/cron/notify-messages"
echo ""
echo "📚 完整文档请参考："
echo "   NOTIFICATION_SYSTEM_DEPLOYMENT.md"
echo ""
