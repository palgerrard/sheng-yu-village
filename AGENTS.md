# AGENTS.md - 盛渔村：虚拟人生

> **重要**：本项目使用 Harness Engineering 范式开发。所有 AI Agent（包括人类工程师）在修改代码前，必须先阅读本文件。

---

## 项目概览

**盛渔村：虚拟人生** 是一个开放世界 AI 社会模拟器。AI Agent 在仙剑奇侠传的余杭镇中自主生活、对话、合作、冲突。观察者以上帝视角旁观整个虚拟社会的涌现。

### 技术栈

| 层级 | 技术 | 版本 |
|------|------|------|
| 前端 | Vue 3 + Vite + TailwindCSS + PixiJS | Vue 3.3+, Vite 5+, PixiJS 7+ |
| 后端 | Node.js + TypeScript + Express + Socket.io | Node 20+, Express 4, Socket.io 4 |
| 数据库 | better-sqlite3（MVP） | SQLite 3 |
| AI | OpenAI GPT-4o-mini（主力）+ GPT-4o（复杂决策） | API v1 |
| 测试 | Vitest（单元）+ Playwright（E2E） | Vitest 1+, Playwright 1.40+ |
| 包管理 | npm workspaces（monorepo） | npm 9+ |

### Monorepo 结构

```
sheng-yu-village/
├── AGENTS.md              ← 你正在读的文件
├── SPEC_V1.md             ← 完整需求规格书（2200+行，20章）
├── HARNESS.md             ← Harness 工程规范（CI、测试、代码规范）
├── package.json           ← 根 package.json（workspaces 配置）
├── shared/                ← 前后端共享的 TypeScript 类型定义
│   ├── types/index.ts     ← 所有共享接口和类型
│   └── constants/         ← 共享常量（地图、物品、价格等）
├── server/                ← 后端
│   ├── src/
│   │   ├── index.ts       ← 入口，启动 HTTP + WebSocket
│   │   ├── engine/        ← 核心引擎
│   │   │   ├── WorldEngine.ts    ← 时间推进、天气、全局事件
│   │   │   ├── AgentEngine.ts    ← Agent 决策循环
│   │   │   └── DialogueEngine.ts ← Agent 间对话处理
│   │   ├── services/      ← 业务服务层
│   │   │   ├── MemoryService.ts     ← 记忆存储与检索
│   │   │   ├── EconomyService.ts    ← 经济系统
│   │   │   ├── MapService.ts        ← 地图与位置
│   │   │   ├── GovernanceService.ts ← 治理系统
│   │   │   ├── ShopService.ts       ← 开店系统
│   │   │   └── DirectiveService.ts  ← 主人指令系统
│   │   ├── db/            ← 数据库层
│   │   │   ├── database.ts          ← SQLite 连接与初始化
│   │   │   ├── seed.ts              ← 种子数据（10个NPC角色）
│   │   │   └── migrations/          ← 数据库迁移
│   │   ├── llm/           ← LLM 集成
│   │   │   ├── LLMClient.ts         ← OpenAI API 封装
│   │   │   └── prompts/             ← Prompt 模板
│   │   │       ├── decide.ts        ← Agent 决策 prompt
│   │   │       ├── dialogue.ts      ← 对话生成 prompt
│   │   │       └── reflect.ts       ← 日记反思 prompt
│   │   ├── routes/        ← Express 路由
│   │   ├── controllers/   ← 路由控制器
│   │   ├── middleware/    ← 中间件
│   │   ├── utils/         ← 工具函数
│   │   └── types/         ← 服务端专用类型
│   └── tests/             ← 后端测试
├── client/                ← 前端
│   ├── src/
│   │   ├── App.vue
│   │   ├── main.ts
│   │   ├── views/         ← 页面组件
│   │   │   ├── VillageView.vue      ← 村庄主页（三栏布局）
│   │   │   ├── VillageMap.vue       ← 像素地图（PixiJS）
│   │   │   ├── EventFeed.vue        ← 实时事件流
│   │   │   ├── AgentList.vue        ← Agent 列表
│   │   │   ├── AgentDetail.vue      ← Agent 详情页（5个Tab）
│   │   │   └── AgentCompare.vue     ← 双 Agent 对比视图
│   │   ├── components/    ← 通用组件
│   │   ├── stores/        ← Pinia 状态管理
│   │   ├── utils/         ← 工具函数（socket.ts 等）
│   │   └── types/         ← 前端专用类型
│   └── tests/             ← 前端测试
└── e2e/                   ← E2E 测试
```

### 关键设计决策

| 决策 | 选择 | 文档位置 |
|------|------|----------|
| Agent 数量 | 10 个 NPC + 动态玩家 Agent | SPEC_V1.md 第十二章 |
| 时间步长 | 1 分钟现实 = 1 小时游戏 | SPEC_V1.md 第一章 |
| LLM 模型 | GLM-4.7-Flash 为日常主力，GLM-4.7 为复杂决策 | SPEC_V1.md 第九章 |
| Agent 输出 | 结构化 JSON（tool + args + reasoning） | SPEC_V1.md 第十五章 |
| 地图风格 | 仙剑古风像素风（PixiJS） | SPEC_V1.md 第七章 |
| 观察界面 | 上帝视角，所有信息透明 | SPEC_V1.md 第八章 |
| 治理模式 | 李大娘软权力 + 皇甫英武力威慑 | SPEC_V1.md 第三章 |

---

## 工作流程

### 修改代码前

1. **阅读相关文档**：根据任务需要，阅读 SPEC_V1.md 的对应章节
2. **理解架构约束**：遵守下方的"架构规则"和"代码规范"
3. **每次只做一件事**：不要在一个任务中混合多个不相关的修改

### 修改代码后

1. **运行 lint**：`npm run lint`（必须通过）
2. **运行类型检查**：`npm run typecheck`（必须通过）
3. **运行测试**：`npm run test`（必须通过）
4. **如果修改了 shared/types**：同时更新前后端的引用

### 提交信息格式

```
<type>(<scope>): <subject>

[optional body]
```

- type: feat / fix / refactor / test / docs / chore
- scope: engine / service / llm / api / ui / db / shared
- 示例：`feat(engine): add agent perception system`

---

## 架构规则（必须遵守）

### 分层依赖

```
shared/types ← server/src/engine ← server/src/services ← server/src/routes
shared/types ← client/src/stores ← client/src/views
```

- **引擎层**不能导入服务层或路由层
- **服务层**不能导入路由层
- **前端 views** 不能直接调用 API，必须通过 stores
- **前端**不能直接导入 server 的任何代码

### 数据流

```
Agent 决策流程：
  WorldEngine (时间推进)
    → AgentEngine (决策循环)
      → PerceptionSystem (感知)
      → MemoryService (记忆检索)
      → LLMClient (LLM 调用)
      → ToolExecutor (工具执行)
      → DialogueEngine (对话处理)
    → WebSocket 推送事件

观察者数据流：
  WebSocket 实时推送 → Pinia Store → Vue 组件
  REST API 按需获取 → Pinia Store → Vue 组件
```

### LLM 集成规范

- 所有 LLM 调用必须通过 `LLMClient.ts`，不能直接调用 OpenAI SDK
- Prompt 模板放在 `server/src/llm/prompts/` 目录
- Agent 输出必须是结构化 JSON：`{ tool: string, args: object, reasoning: string }`
- 必须有超时机制（默认 30 秒）
- 必须有重试机制（默认 3 次）
- LLM 调用失败时，Agent 执行默认行为（休息/待在原地）

### WebSocket 事件命名

- 服务端推送：`village:tick`、`agent:action`、`agent:dialogue`、`agent:reasoning`、`world:weather`
- 客户端订阅：`subscribe:village`、`subscribe:agent`

---

## 代码规范

### TypeScript

- 严格模式：`"strict": true`
- 禁止 any（特殊情况用 `unknown` + 类型守卫）
- 接口优先于类型别名（`interface` > `type`）
- 使用 `shared/types` 中的类型，不要重复定义

### 命名

- 文件名：PascalCase（组件/类）、camelCase（工具/服务）
- 变量/函数：camelCase
- 常量：UPPER_SNAKE_CASE
- 枚举：PascalCase

### 错误处理

- 服务层抛出自定义 Error（含 code 字段）
- 路由层捕获并返回标准 ApiResponse
- 不使用 try-catch 吞掉错误

---

## 测试

- 单元测试：每个 Service 必须有对应测试文件
- LLM 测试：使用 mock，不调用真实 API
- E2E 测试：启动完整服务，测试关键流程
- 运行测试：`npm run test`
- 覆盖率目标：服务层 > 80%

---

## 环境变量

```bash
# .env（不提交到 git）
LLM_API_KEY=xxx                 # 智谱 AI API Key（open.bigmodel.cn）
PORT=3001                       # 服务端端口
CLIENT_URL=http://localhost:5173 # 前端地址
NODE_ENV=development            # development / production
```

---

## 需求文档索引

当你需要了解某个功能的详细设计时，请阅读 SPEC_V1.md 的对应章节：

| 需要了解 | 章节 |
|----------|------|
| 时间系统和 Agent 一天 | 第一章 |
| Agent 对话机制 | 第二章 |
| 村庄治理 | 第三章 |
| 经济系统 | 第四章 |
| 记忆系统 | 第六章 |
| 地图与场景 | 第七章 |
| 观察界面设计 | 第八章 |
| 技术架构 | 第九章 |
| MVP 范围 | 第十章 |
| 10个预设角色 | 第十二章 |
| 前端布局 | 第十三章 |
| 感知系统 | 第十四章 |
| 工具 API | 第十五章 |
| 初始化 Prompt | 第十六章 |
| 玩家 Agent 加入 | 第十七章 |
| 开店系统 | 第十八章 |
| 主人指令系统 | 第十九章 |
