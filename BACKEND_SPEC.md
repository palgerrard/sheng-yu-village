# 盛渔村 - 后端技术规格（供 Agent 开发使用）

> 本文件从 SPEC_V1.md 中提取了后端开发所需的所有技术细节。
> 如有疑问，参考 SPEC_V1.md 的对应章节。

---

## 1. 项目结构

```
server/src/
├── index.ts              ← Express + Socket.io 入口
├── engine/
│   ├── WorldEngine.ts    ← 时间推进、天气、全局事件循环
│   ├── AgentEngine.ts    ← 单个 Agent 的决策循环
│   └── DialogueEngine.ts ← 两个 Agent 之间的对话
├── services/
│   ├── MemoryService.ts
│   ├── EconomyService.ts
│   ├── MapService.ts
│   ├── GovernanceService.ts
│   ├── ShopService.ts
│   └── DirectiveService.ts
├── db/
│   ├── database.ts       ← better-sqlite3 连接与建表
│   └── seed.ts           ← 插入 11 个 NPC 角色
├── llm/
│   ├── LLMClient.ts      ← OpenAI API 封装（超时、重试、模型选择）
│   └── prompts/
│       ├── decide.ts     ← Agent 决策 Prompt
│       ├── dialogue.ts   ← 对话生成 Prompt
│       └── reflect.ts    ← 日记反思 Prompt
├── routes/               ← Express 路由
├── controllers/          ← 路由控制器
├── middleware/            ← 中间件（错误处理等）
├── utils/
│   ├── logger.ts         ← Winston 日志
│   └── env.ts            ← 环境变量校验
└── types/                ← 服务端专用类型
```

## 2. 依赖

- better-sqlite3（数据库）
- openai（LLM）
- express + socket.io（HTTP + WebSocket）
- zod（参数校验）
- winston（日志）
- uuid

## 3. 数据库表设计

### agents 表
```sql
CREATE TABLE agents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'npc',  -- 'npc' or 'player'
  age INTEGER,
  gender TEXT,
  role TEXT,
  personality TEXT,
  catchphrase TEXT,
  backstory TEXT,
  owner_id TEXT,
  npc_role TEXT,
  
  -- 状态
  health INTEGER DEFAULT 100,
  energy INTEGER DEFAULT 100,
  mood INTEGER DEFAULT 70,
  hunger INTEGER DEFAULT 0,
  
  -- 属性
  strength INTEGER DEFAULT 50,
  intelligence INTEGER DEFAULT 50,
  charm INTEGER DEFAULT 50,
  combat INTEGER DEFAULT 10,
  luck INTEGER DEFAULT 50,
  
  -- 位置
  location TEXT NOT NULL,
  home TEXT NOT NULL,
  
  -- 经济
  money INTEGER DEFAULT 0,
  inventory TEXT DEFAULT '[]',  -- JSON
  
  -- 技能 (JSON)
  skills TEXT DEFAULT '{}',
  
  -- 声望
  reputation INTEGER DEFAULT 0,
  
  -- 店铺
  shop_id TEXT,
  
  -- 时间
  day_joined INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
```

### memories 表
```sql
CREATE TABLE memories (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  type TEXT NOT NULL,  -- 'short_term' or 'long_term'
  day INTEGER,
  time_of_day TEXT,
  location TEXT,
  what_happened TEXT,
  who_involved TEXT DEFAULT '[]',  -- JSON array
  emotion TEXT,
  importance INTEGER DEFAULT 5,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (agent_id) REFERENCES agents(id)
);
```

### relationships 表
```sql
CREATE TABLE relationships (
  agent_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  trust INTEGER DEFAULT 0,
  type TEXT DEFAULT 'stranger',
  impression TEXT DEFAULT '',
  interactions INTEGER DEFAULT 0,
  last_interaction TEXT,
  debts TEXT DEFAULT '[]',  -- JSON
  PRIMARY KEY (agent_id, target_id),
  FOREIGN KEY (agent_id) REFERENCES agents(id),
  FOREIGN KEY (target_id) REFERENCES agents(id)
);
```

### dialogues 表
```sql
CREATE TABLE dialogues (
  id TEXT PRIMARY KEY,
  speaker_id TEXT NOT NULL,
  listener_id TEXT NOT NULL,
  content TEXT NOT NULL,
  intent TEXT NOT NULL,  -- JSON
  emotion TEXT,
  location TEXT,
  who_else_here TEXT DEFAULT '[]',  -- JSON array
  day INTEGER,
  time_of_day TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (speaker_id) REFERENCES agents(id),
  FOREIGN KEY (listener_id) REFERENCES agents(id)
);
```

### actions 表 (Agent 行为日志)
```sql
CREATE TABLE actions (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  tool TEXT NOT NULL,
  args TEXT DEFAULT '{}',  -- JSON
  result TEXT DEFAULT '{}',  -- JSON
  reasoning TEXT,
  day INTEGER,
  time_of_day TEXT,
  location TEXT,
  success BOOLEAN DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (agent_id) REFERENCES agents(id)
);
```

### shops 表
```sql
CREATE TABLE shops (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  location TEXT NOT NULL,
  inventory TEXT DEFAULT '[]',  -- JSON
  prices TEXT DEFAULT '{}',  -- JSON
  reputation INTEGER DEFAULT 0,
  daily_revenue INTEGER DEFAULT 0,
  employees TEXT DEFAULT '[]',  -- JSON array
  status TEXT DEFAULT 'open',
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (owner_id) REFERENCES agents(id)
);
```

### directives 表 (主人指令)
```sql
CREATE TABLE directives (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  content TEXT NOT NULL,
  priority TEXT DEFAULT 'medium',
  expire_at TEXT,
  agent_accepted BOOLEAN,
  agent_reasoning TEXT,
  responded_at TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (agent_id) REFERENCES agents(id)
);
```

### world_state 表 (全局状态)
```sql
CREATE TABLE world_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
-- 存储: current_day, current_hour, weather, season 等
```

## 4. Agent 决策循环（核心算法）

```
每个游戏小时（现实 1 分钟）:
  1. WorldEngine.tick()
     - 推进时间（hour += 1, 如果 hour >= 29 则 day += 1, hour = 5）
     - 随机天气变化
     - 检查 Agent 是否需要强制睡眠（energy < 10）
     - 触发每日反思（当天结束即 hour = 21 进入亥时时）
     - 通过 WebSocket 推送 village:tick

  2. 对每个 Agent:
     a. AgentEngine.tick(agent)
        - 构建感知数据 (AgentPerception)
        - 检索相关记忆
        - 检查主人指令
        - 构建 LLM Prompt
        - 调用 LLM 获取决策（tool + args + reasoning）
        - 执行工具调用
        - 更新 Agent 状态
        - 写入记忆
        - 通过 WebSocket 推送 agent:action, agent:reasoning

  3. 处理对话
     - 如果 Agent 的 tool 是 talk_to
     - DialogueEngine 处理对话
     - 说话人的 LLM 生成内容+意图
     - 如果意图需要回应，听话人的 LLM 生成回应
     - 如果是交易意图，双方达成一致则执行
     - 更新关系
     - 推送 agent:dialogue
```

## 5. LLM Prompt 设计

### 5.1 决策 Prompt (decide.ts)

输入：
- Agent 角色信息（名字、性格、目标、口头禅）
- 感知数据（位置、状态、周围的人、天气、可达地点、市场信息）
- 相关记忆
- 工具列表
- 主人指令（如果有）

输出（JSON）：
```json
{
  "tool": "move_to",
  "args": { "location": "逍遥客栈" },
  "reasoning": "饿了，去客栈吃碗面"
}
```

### 5.2 对话 Prompt (dialogue.ts)

说话人 Prompt：
- 角色信息
- 与听话人的关系
- 当前场景
- 要表达的内容倾向（可选）

输出（JSON）：
```json
{
  "content": "逍遥哥！今天天气真好啊！",
  "intent": { "type": "chat", "topic": "天气" },
  "emotion": "开心"
}
```

听话人回应 Prompt：
- 角色信息
- 与说话人的关系
- 说话人的消息
- 当前场景

输出（JSON）：
```json
{
  "content": "是啊，适合出海打鱼！",
  "intent": { "type": "accept" },
  "emotion": "开心"
}
```

### 5.3 反思 Prompt (reflect.ts)

每天结束时触发：
- 角色信息
- 今天的所有行为日志
- 今天的所有对话
- 需要总结今天最重要的 3 件事
- 更新对相关人物的印象

输出（JSON）：
```json
{
  "summary": "今天在码头打了3条鱼，卖给客栈赚了60文。跟王小虎聊了天。",
  "importantEvents": [
    { "event": "打了3条鲤鱼", "importance": 6 },
    { "event": "跟灵儿聊天，她看起来迷路了", "importance": 8 },
    { "event": "把鱼卖给婶婶赚了60文", "importance": 5 }
  ],
  "relationshipUpdates": [
    { "targetId": "zhaolinger", "trustChange": 5, "reason": "她看起来很无助，想帮助她" }
  ]
}
```

## 6. 工具执行逻辑

每个工具的执行逻辑：

### move_to(location)
- 检查目标是否在 connections 中
- 扣除精力 5
- 更新 agent.location
- 返回成功/失败

### talk_to(person, message)
- 检查目标是否在同一 location
- 扣除精力 2
- 触发 DialogueEngine
- 返回对话结果

### work_fish()
- 检查 location == '码头' && energy >= 20
- 扣除精力 20，饥饿 +15
- 随机获得鱼类物品（根据技能和运气）
- 返回获得物品

### eat(food?)
- 检查有钱(30文) 或 背包有食物
- 饥饿 -= 30
- 心情 += 5

### sleep()
- 检查 location == home 或 location == '逍遥客栈'
- energy = 100
- mood += 10
- 下一个 tick 不参与决策

### buy(item, price)
- 检查有钱
- 从系统商店购买

### sell(item, price, target?)
- 检查背包有该物品
- 获得金钱

### propose_trade(target, offer, request)
- 检查目标在同一 location
- 触发对话引擎处理交易

### report(target, reason)
- 通知李大娘/皇甫英（NPC LLM 处理）

### apply_shop(type, name, location)
- 检查资金 >= 店铺费用
- 触发李大娘 LLM 审批
- 审批通过则创建店铺

### run_shop(action, args?)
- 检查有店铺
- 执行经营操作

## 7. API 路由

```
GET    /health                  → 健康检查
GET    /api/agents              → 所有 Agent 列表
GET    /api/agents/:id          → Agent 详情
POST   /api/agents/join         → 玩家 Agent 加入
GET    /api/agents/:id/memories → Agent 记忆
GET    /api/agents/:id/dialogues → Agent 对话记录
GET    /api/agents/:id/actions  → Agent 行为记录
GET    /api/agents/:id/relationships → Agent 关系
POST   /api/agents/:id/directive    → 下达主人指令
GET    /api/agents/:id/directives   → 查看指令列表
DELETE /api/agents/:id/directive/:id → 撤销指令
GET    /api/shops               → 所有店铺
GET    /api/shops/:id           → 店铺详情
GET    /api/world/state         → 世界状态（时间、天气等）
GET    /api/world/events        → 事件流（分页）
```

## 8. WebSocket 事件

服务端推送：
- `village:tick` → 每小时开始
- `agent:action` → Agent 执行了工具
- `agent:dialogue` → Agent 之间对话
- `agent:reasoning` → Agent 的内心独白
- `world:event` → 系统事件（天气变化等）
- `agent:relationship` → 关系变化
- `agent:directive` → 主人指令相关事件

## 9. 错误处理

所有 API 返回统一格式：
```json
{ "success": true, "data": { ... } }
{ "success": false, "error": "错误信息" }
```

LLM 调用失败时 Agent 执行默认行为（rest），并记录警告日志。
