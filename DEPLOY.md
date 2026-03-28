# 盛渔村：虚拟人生 — 部署文档

## 1. 项目概述

**盛渔村：虚拟人生**是一款基于 AI Agent 的沙盒社会模拟游戏。10 个 AI 驱动的仙剑角色在虚拟村庄中自主生活、对话、合作与冲突，玩家以"上帝视角"观察整个虚拟社会的涌现行为。

### 技术栈

| 层级 | 技术 |
|------|------|
| 语言 | TypeScript（全栈） |
| 前端 | Vue 3 + Vite 5 + TailwindCSS + PixiJS 7 |
| 状态管理 | Pinia |
| 后端 | Node.js + Express 4 + Socket.io 4 |
| 数据库 | SQLite 3（better-sqlite3） |
| AI/LLM | 智谱 AI GLM 系列（OpenAI SDK 兼容接口） |
| 包管理 | npm workspaces（monorepo） |

### 项目结构

```
sheng-yu-village/
├── .env.example          # 环境变量模板
├── package.json          # 根 package.json（workspaces 配置）
├── start.sh              # 一键开发启动脚本
├── shared/               # 前后端共享的 TypeScript 类型和常量
├── server/               # 后端服务（Express + Socket.io + 世界引擎）
├── client/               # 前端应用（Vue 3 + PixiJS 像素风地图）
├── data/                 # SQLite 数据库文件目录（运行时自动创建）
└── logs/                 # 运行日志目录（运行时自动创建）
```

---

## 2. 环境要求

在开始部署之前，请确保目标机器满足以下条件：

| 依赖项 | 最低版本 | 推荐版本 | 说明 |
|--------|----------|----------|------|
| Node.js | 18.x | 20.x LTS | 需要支持 ES2022 和 ESM |
| npm | 9.x | 10.x | 随 Node.js 一起安装 |
| Git | 2.x | 最新 | 用于代码管理（可选） |

**操作系统**：Linux（推荐 Ubuntu 22.04+）、macOS、Windows（需 WSL2）。

**硬件建议**：

| 场景 | CPU | 内存 | 磁盘 |
|------|-----|------|------|
| 本地开发 | 2 核 | 4 GB | 1 GB |
| 生产部署 | 2 核+ | 4 GB+ | 5 GB+ |

> **注意**：`better-sqlite3` 是 Node.js 原生模块，安装时需要编译。Linux 服务器上需确保安装了 `build-essential`（Ubuntu/Debian）或 `gcc-c++ make`（CentOS/RHEL）。

---

## 3. 快速启动（本地开发）

以下步骤适用于在本地机器上进行开发和测试。

### 3.1 解压项目

```bash
unzip sheng-yu-village.zip
cd sheng-yu-village
```

### 3.2 配置环境变量

```bash
cp .env.example .env
```

编辑 `.env` 文件，填入必要的配置：

```env
# 【必填】智谱 AI API Key（从 https://open.bigmodel.cn 获取）
LLM_API_KEY=your-zhipu-api-key-here

# 后端服务端口（默认 3001）
PORT=3001

# 前端地址（CORS 白名单，开发环境默认 http://localhost:5173）
CLIENT_URL=http://localhost:5173

# 运行环境: development | production
NODE_ENV=development

# 日志级别: error | warn | info | debug
LOG_LEVEL=debug

# SQLite 数据库路径
DB_PATH=./data/village.db
```

> **关于 LLM_API_KEY**：如果暂时没有智谱 AI 的 API Key，可以将该值设为 `mock`。系统会自动启用 MockLLMClient，使用预设的随机响应模拟 AI 行为，适合功能测试和 UI 开发。

### 3.3 安装依赖

```bash
npm install
```

该命令会安装根目录、`shared/`、`server/`、`client/` 四个 workspace 的所有依赖。

### 3.4 启动开发服务器

**方式一：使用 npm 脚本**

```bash
npm run dev
```

此命令会并行启动三个进程：
- `shared` — TypeScript 类型定义监听编译
- `server` — 后端服务（tsx watch，端口 3001）
- `client` — 前端 Vite 开发服务器（端口 5173）

**方式二：使用一键启动脚本**

```bash
bash start.sh
```

该脚本会自动检查 `.env` 文件和依赖安装状态。

### 3.5 访问游戏

启动成功后，在浏览器中打开：

```
http://localhost:5173
```

前端开发服务器已配置代理规则，`/api` 和 `/socket.io` 请求会自动转发到后端 `localhost:3001`。

---

## 4. 生产构建

### 4.1 执行构建

```bash
npm run build
```

该命令按顺序执行以下步骤：

1. **`shared`** — 编译共享类型定义（`shared/dist/`）
2. **`server`** — TypeScript 编译为 JavaScript（`server/dist/`）
3. **`client`** — Vue 项目打包为静态文件（`client/dist/`）

### 4.2 验证构建产物

```bash
# 检查后端编译产物
ls server/dist/

# 检查前端静态文件
ls client/dist/
```

### 4.3 本地预览生产构建

```bash
# 启动后端生产服务
npm run start
```

后端将运行在 `http://localhost:3001`。前端静态文件需要通过 Nginx 或其他 Web 服务器提供服务（见下文）。

---

## 5. 服务器部署

以下步骤以 **Ubuntu 22.04** 服务器为例，使用 **Nginx 反向代理 + PM2 进程管理**的标准生产部署方案。

### 5.1 服务器环境准备

```bash
# 更新系统
sudo apt update && sudo apt upgrade -y

# 安装编译工具（better-sqlite3 需要）
sudo apt install -y build-essential python3

# 安装 Node.js 20.x
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# 验证安装
node -v   # 应显示 v20.x.x
npm -v    # 应显示 10.x.x

# 安装 PM2（进程管理）
sudo npm install -g pm2

# 安装 Nginx
sudo apt install -y nginx
```

### 5.2 部署项目文件

```bash
# 创建部署目录
sudo mkdir -p /data/www/sheng-yu-village
sudo chown $USER:$USER /data/www/sheng-yu-village

# 上传 zip 包到服务器（在本地机器上执行）
scp sheng-yu-village.zip user@your-server-ip:/data/www/

# 在服务器上解压
cd /data/www
unzip sheng-yu-village.zip
cd sheng-yu-village
```

### 5.3 配置环境变量

```bash
cp .env.example .env
nano .env
```

生产环境推荐配置：

```env
LLM_API_KEY=your-actual-zhipu-api-key
PORT=3001
CLIENT_URL=https://your-domain.com
NODE_ENV=production
LOG_LEVEL=info
DB_PATH=./data/village.db
```

### 5.4 安装依赖并构建

```bash
# 安装所有依赖
npm install

# 执行生产构建
npm run build
```

### 5.5 创建数据目录

```bash
# 确保 data 和 logs 目录存在
mkdir -p data logs server/data server/logs
```

> SQLite 数据库文件会在首次启动时自动创建，无需手动初始化。

### 5.6 使用 PM2 管理后端服务

创建 PM2 生态系统配置文件：

```bash
cat > ecosystem.config.cjs << 'EOF'
module.exports = {
  apps: [{
    name: 'sheng-yu-village',
    cwd: '/data/www/sheng-yu-village',
    script: 'server/dist/index.js',
    node_args: '--experimental-specifier-resolution=node',
    env: {
      NODE_ENV: 'production',
      PORT: 3001
    },
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '1G',
    error_file: './logs/pm2-error.log',
    out_file: './logs/pm2-out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    merge_logs: true
  }]
};
EOF
```

启动服务：

```bash
# 启动
pm2 start ecosystem.config.cjs

# 查看状态
pm2 status

# 查看日志
pm2 logs sheng-yu-village

# 设置开机自启
pm2 save
pm2 startup
```

常用 PM2 管理命令：

| 命令 | 说明 |
|------|------|
| `pm2 start ecosystem.config.cjs` | 启动服务 |
| `pm2 stop sheng-yu-village` | 停止服务 |
| `pm2 restart sheng-yu-village` | 重启服务 |
| `pm2 reload sheng-yu-village` | 零停机重载 |
| `pm2 logs sheng-yu-village` | 实时查看日志 |
| `pm2 monit` | 监控面板 |
| `pm2 delete sheng-yu-village` | 删除进程 |

### 5.7 配置 Nginx 反向代理

创建 Nginx 配置文件：

```bash
sudo nano /etc/nginx/sites-available/sheng-yu-village
```

写入以下内容（将 `your-domain.com` 替换为你的域名或 IP）：

```nginx
server {
    listen 80;
    server_name your-domain.com;

    # 前端静态文件
    root /data/www/sheng-yu-village/client/dist;
    index index.html;

    # Gzip 压缩
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml text/javascript image/svg+xml;
    gzip_min_length 1024;

    # 前端路由（Vue Router history 模式）
    location / {
        try_files $uri $uri/ /index.html;
    }

    # 静态资源缓存
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # API 反向代理
    location /api/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
    }

    # WebSocket 反向代理（Socket.io）
    location /socket.io/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 86400s;
    }

    # 健康检查
    location /health {
        proxy_pass http://127.0.0.1:3001;
    }
}
```

启用站点并重载 Nginx：

```bash
# 创建软链接启用站点
sudo ln -s /etc/nginx/sites-available/sheng-yu-village /etc/nginx/sites-enabled/

# 删除默认站点（可选）
sudo rm -f /etc/nginx/sites-enabled/default

# 测试配置
sudo nginx -t

# 重载 Nginx
sudo systemctl reload nginx
```

### 5.8 配置 HTTPS（推荐）

使用 Let's Encrypt 免费 SSL 证书：

```bash
# 安装 Certbot
sudo apt install -y certbot python3-certbot-nginx

# 申请证书（自动修改 Nginx 配置）
sudo certbot --nginx -d your-domain.com

# 验证自动续期
sudo certbot renew --dry-run
```

---

## 6. 验证部署

### 6.1 健康检查

```bash
# 检查后端 API
curl http://localhost:3001/health
# 应返回: {"status":"ok","timestamp":"..."}

# 检查 Nginx 代理
curl http://your-domain.com/health
# 应返回同样的结果

# 检查 Agent 列表 API
curl http://your-domain.com/api/agents
```

### 6.2 前端访问

在浏览器中打开 `http://your-domain.com`（或 `https://your-domain.com`），应看到盛渔村的像素风地图界面和 NPC 列表。

### 6.3 WebSocket 验证

打开浏览器开发者工具的 Network 面板，筛选 WS 类型，应看到 `/socket.io/` 连接已建立，并持续收到 `village:tick`、`agent:action` 等实时推送事件。

---

## 7. 更新部署

当代码有更新时，执行以下步骤：

```bash
cd /data/www/sheng-yu-village

# 1. 上传新的 zip 包并解压（或用 git pull）

# 2. 安装依赖（如有新增）
npm install

# 3. 重新构建
npm run build

# 4. 重启后端服务
pm2 restart sheng-yu-village

# Nginx 会自动读取新的前端静态文件，无需重启
```

如果需要**重置数据库**（清空所有 NPC 数据和记忆）：

```bash
# 停止服务
pm2 stop sheng-yu-village

# 删除数据库文件
rm -f data/village.db data/village.db-*
rm -f server/data/village.db server/data/village.db-*

# 重启服务（会自动重新创建数据库和种子数据）
pm2 start sheng-yu-village
```

---

## 8. 日志与监控

### 8.1 应用日志

```bash
# PM2 日志（实时）
pm2 logs sheng-yu-village

# 应用自身日志
tail -f /data/www/sheng-yu-village/logs/pm2-out.log

# 错误日志
tail -f /data/www/sheng-yu-village/logs/pm2-error.log
```

### 8.2 Nginx 日志

```bash
# 访问日志
sudo tail -f /var/log/nginx/access.log

# 错误日志
sudo tail -f /var/log/nginx/error.log
```

### 8.3 PM2 监控面板

```bash
pm2 monit
```

---

## 9. 常见问题

### Q1: `better-sqlite3` 安装失败

```bash
# Ubuntu/Debian
sudo apt install -y build-essential python3

# CentOS/RHEL
sudo yum groupinstall -y "Development Tools"
sudo yum install -y python3

# 然后重新安装
npm install
```

### Q2: 端口被占用

```bash
# 查看端口占用
lsof -i :3001
# 或
ss -tlnp | grep 3001

# 修改 .env 中的 PORT 为其他端口
```

### Q3: WebSocket 连接失败

确认 Nginx 配置中 `/socket.io/` 的 `proxy_pass` 正确指向后端端口，并且包含以下 WebSocket 必需的请求头：

```nginx
proxy_http_version 1.1;
proxy_set_header Upgrade $http_upgrade;
proxy_set_header Connection "upgrade";
```

### Q4: LLM 调用返回 429（速率限制）

智谱 AI 的免费额度有并发限制。系统已内置串行调用机制（800ms 间隔），但如果仍然遇到限制：

- 检查是否有多个实例同时运行
- 考虑升级智谱 AI 的 API 套餐
- 或将 `LLM_API_KEY` 设为 `mock` 暂时使用模拟模式

### Q5: 数据库锁定错误

SQLite 不支持高并发写入。确保只有一个后端实例在运行：

```bash
pm2 status  # 确认只有 1 个 instance
```

### Q6: 前端页面空白（404）

确认 Nginx 配置中包含以下规则以支持 Vue Router 的 history 模式：

```nginx
location / {
    try_files $uri $uri/ /index.html;
}
```

---

## 10. 环境变量参考

| 变量名 | 必填 | 默认值 | 说明 |
|--------|------|--------|------|
| `LLM_API_KEY` | 是 | 无 | 智谱 AI API Key，设为 `mock` 可启用模拟模式 |
| `PORT` | 否 | `3001` | 后端服务监听端口 |
| `CLIENT_URL` | 否 | `http://localhost:5173` | 前端地址，用于 CORS 白名单 |
| `NODE_ENV` | 否 | `development` | 运行环境，生产部署设为 `production` |
| `LOG_LEVEL` | 否 | `debug` | 日志级别：`error` / `warn` / `info` / `debug` |
| `DB_PATH` | 否 | `./data/village.db` | SQLite 数据库文件路径 |
