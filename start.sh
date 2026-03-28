#!/bin/bash
# 盛渔村：虚拟人生 - 一键启动脚本
# 同时启动后端服务和前端开发服务器

set -e

cd "$(dirname "$0")"

echo "=================================================="
echo "  盛渔村：虚拟人生 - AI Agent 沙盒模拟"
echo "=================================================="
echo ""

# 检查 .env 文件
if [ ! -f .env ]; then
  echo "错误：未找到 .env 文件。请从 .env.example 复制并填写配置。"
  echo "  cp .env.example .env"
  exit 1
fi

# 检查依赖
if [ ! -d node_modules ]; then
  echo "正在安装依赖..."
  npm install
fi

# 清理旧数据（可选，取消注释以启用）
# rm -f data/village.db

echo "正在启动服务..."
echo ""

# 使用 concurrently 同时启动后端和前端
npx concurrently --names "server,client" --prefix-colors "blue,green" \
  "cd server && npx tsx watch src/index.ts" \
  "cd client && npx vite --host"
