# HARNESS.md - 盛渔村 Harness Engineering 规范

> 本文件定义了项目的工程约束、质量保障和自动化反馈机制。
> 所有代码（无论人写还是 AI 写）都必须通过这些检查。

---

## 1. 架构 Linter 规则

以下规则通过 ESLint 自定义插件强制执行。违反规则的代码无法通过 CI。

### 1.1 分层依赖规则

```
✅ 允许的导入方向：
  shared/types → 所有包都可以导入
  server/src/engine → server/src/services, server/src/llm
  server/src/services → server/src/db, server/src/llm, shared/types
  server/src/routes → server/src/controllers, server/src/services
  server/src/controllers → server/src/services
  client/src/stores → shared/types, client/src/utils
  client/src/views → client/src/stores, client/src/components
  client/src/components → client/src/stores, shared/types

❌ 禁止的导入方向：
  server/src/engine → server/src/routes（引擎不应知道 API）
  server/src/services → server/src/routes（服务不应知道路由）
  client/src/views → 直接 axios 调用（必须通过 store）
  server 任何模块 → client 任何模块
  client 任何模块 → server 任何模块（除了 shared/types）
```

### 1.2 LLM 调用规范

```
✅ 正确做法：
  import { llmClient } from '../llm/LLMClient';
  const response = await llmClient.chat(prompt, { timeout: 30000 });

❌ 禁止做法：
  import OpenAI from 'openai';  // 不直接使用 SDK
  const response = await fetch('https://api.openai.com/...');  // 不手动调用
```

### 1.3 数据库访问规范

```
✅ 正确做法：
  import { db } from '../db/database';
  const agent = db.getAgent(agentId);

❌ 禁止做法：
  在 engine/ 层直接操作数据库（通过 service 层）
  在 routes/ 层直接写 SQL（通过 controller → service 层）
```

---

## 2. CI Pipeline

```yaml
# .github/workflows/ci.yml（参考）
# 每次 PR / push 自动运行

jobs:
  lint:
    - npm run lint          # ESLint 检查
    - npm run typecheck     # TypeScript 类型检查

  test:
    - npm run test:unit     # 单元测试（Vitest）
    - npm run test:coverage # 覆盖率检查

  build:
    - npm run build         # 完整构建
    - npm run build:client  # 前端构建
    - npm run build:server  # 后端构建
```

### 本地运行

```bash
# 完整检查（提交前必须运行）
npm run check

# 等价于：
npm run lint && npm run typecheck && npm run test && npm run build
```

---

## 3. 代码风格

### 3.1 TypeScript

```typescript
// ✅ 使用 interface 定义数据结构
interface AgentPerception {
  self: AgentSelfState;
  location: LocationInfo;
}

// ❌ 不要用 type 定义对象结构（interface 更好 debug）
type AgentPerception = {
  self: AgentSelfState;
};

// ✅ 明确的返回类型
function getPerception(agentId: string): AgentPerception { ... }

// ❌ 不要省略返回类型（公共 API）
function getPerception(agentId: string) { ... }

// ✅ 使用 enum 或 union type
type ToolName = 'move_to' | 'talk_to' | 'work_fish' | ...;

// ❌ 不要用字符串字面量
function executeTool(name: string) { ... }

// ✅ 未知类型用 unknown + 类型守卫
function parseAction(data: unknown): ToolCall {
  if (!isToolCall(data)) throw new Error('Invalid tool call');
  return data;
}

// ❌ 禁止 any
function parseAction(data: any) { ... }
```

### 3.2 Vue 组件

```vue
<!-- ✅ 使用 <script setup> + TypeScript -->
<script setup lang="ts">
import { computed } from 'vue';
import { useWorldStore } from '@/stores/world';

const store = useWorldStore();
const agents = computed(() => store.agents);
</script>

<!-- ❌ 不要用 Options API -->
<script>
export default {
  data() { ... }
}
</script>
```

### 3.3 错误处理

```typescript
// ✅ 自定义错误类
class AgentError extends Error {
  constructor(
    message: string,
    public code: string,
    public agentId?: string
  ) {
    super(message);
    this.name = 'AgentError';
  }
}

// ✅ 服务层抛出
throw new AgentError('Agent not found', 'AGENT_NOT_FOUND', agentId);

// ✅ 路由层捕获并返回标准格式
app.use((err, req, res, next) => {
  if (err instanceof AgentError) {
    res.status(err.code === 'AGENT_NOT_FOUND' ? 404 : 500)
       .json({ success: false, error: err.message });
  }
});

// ❌ 不要吞掉错误
try { ... } catch (e) { /* do nothing */ }
```

---

## 4. 测试规范

### 4.1 测试分层

| 层级 | 工具 | 覆盖范围 | 运行命令 |
|------|------|----------|----------|
| 单元测试 | Vitest | services/, llm/, engine/ | `npm run test:unit` |
| 集成测试 | Vitest | API routes + services | `npm run test:integration` |
| E2E 测试 | Playwright | 完整用户流程 | `npm run test:e2e` |

### 4.2 LLM Mock 策略

```typescript
// tests/__mocks__/LLMClient.ts
// 所有测试中 LLM 返回预定义的响应，不调用真实 API

import { vi } from 'vitest';

export const llmClient = {
  chat: vi.fn().mockResolvedValue({
    tool: 'move_to',
    args: { location: '逍遥客栈' },
    reasoning: '饿了，去客栈吃饭'
  }),
  chatRaw: vi.fn().mockResolvedValue({
    choices: [{ message: { content: 'mock response' } }]
  })
};
```

### 4.3 测试命名

```typescript
// ✅ 描述性命名
describe('MemoryService', () => {
  describe('addMemory', () => {
    it('should add a memory entry with correct importance', () => { ... });
    it('should limit short-term memory to 20 entries', () => { ... });
    it('should trigger reflection when importance >= 8', () => { ... });
  });
});

// ❌ 无意义命名
it('works', () => { ... });
it('test 1', () => { ... });
```

---

## 5. 日志规范

### 5.1 结构化日志格式

```typescript
import { logger } from './utils/logger';

// ✅ 包含上下文的日志
logger.info('Agent decided to move', {
  agentId: 'lixiaoyao',
  from: '码头',
  to: '逍遥客栈',
  reasoning: '饿了，去客栈吃饭',
  tick: 15
});

// ✅ 错误日志包含完整上下文
logger.error('LLM call failed, using fallback', {
  agentId: 'lixiaoyao',
  error: error.message,
  attempt: 3,
  maxRetries: 3,
  fallback: 'rest'
});

// ❌ 不要用无上下文的日志
logger.info('Agent moved');
logger.error('Error happened');
```

### 5.2 日志级别

| 级别 | 用途 |
|------|------|
| `error` | LLM 调用失败、数据库错误、不可恢复的错误 |
| `warn` | Agent 行为异常（但系统继续运行）、重试 |
| `info` | Agent 决策、对话、交易、位置移动 |
| `debug` | 感知数据、Prompt 内容、LLM 原始响应 |

---

## 6. 环境配置

### 6.1 必需的环境变量

```bash
# .env.development
LLM_API_KEY=xxx
PORT=3001
CLIENT_URL=http://localhost:5173
NODE_ENV=development
LOG_LEVEL=debug
DB_PATH=./data/village.db
```

### 6.2 环境变量校验

启动时自动校验必需的环境变量，缺失则报错退出：

```typescript
// server/src/utils/env.ts
const required = ['LLM_API_KEY', 'PORT'];
const missing = required.filter(k => !process.env[k]);
if (missing.length > 0) {
  throw new Error(`Missing required env vars: ${missing.join(', ')}`);
}
```

---

## 7. 安全规范

- `.env` 文件在 `.gitignore` 中
- API Key 不硬编码在代码中
- 用户输入通过 Zod 校验
- SQL 查询使用参数化（防注入）
- WebSocket 连接有速率限制

---

## 8. 性能约束

- 单个 Agent 决策不应超过 10 秒（含 LLM 调用）
- LLM 调用超时：30 秒
- 单个 tick（1游戏小时）中所有 Agent 的决策应在 60 秒内完成
- WebSocket 推送频率：每秒不超过 100 条消息
- 数据库查询：单个查询不超过 50ms
