import type {
  Agent,
  AgentPerception,
  ToolCall,
  ToolResult,
  OwnerDirective,
  MemoryEntry,
  PerceptionPerson,
  ItemType,
  Quality,
} from '@sheng-yu-village/shared';
import {
  LOCATIONS,
  BASE_PRICES,
  AGENT_CONSTANTS,
  NPC_PRESETS,
} from '@sheng-yu-village/shared';
import { llmClient } from '../llm/LLMClient';
import { buildDecisionPrompt } from '../llm/prompts/decide';
import { parseJsonColumn, toJsonColumn } from '../db/database';
import { logger } from '../utils/logger';

// ==================== 类型 ====================

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Database = any;

interface AgentRow {
  id: string;
  name: string;
  type: string;
  npc_role: string;
  personality: string;
  backstory: string;
  age: number;
  gender: string;
  location: string;
  home: string;
  health: number;
  energy: number;
  mood: number;
  hunger: number;
  money: number;
  inventory: string;
  skills: string;
  reputation: number;
  shop_id: string;
}

interface PerceptionRow {
  id: string;
  name: string;
  type: string;
  npc_role: string;
  location: string;
  health: number;
  energy: number;
  hunger: number;
  mood: number;
  money: number;
  inventory: string;
  home: string;
}

interface RelRow {
  target_id: string;
  trust: number;
  impression: string;
  interactions: number;
  last_interaction: string;
}

interface InventoryItem {
  name: string;
  type: ItemType;
  quantity: number;
  value: number;
  quality?: Quality;
}

// ==================== AgentEngine ====================

export class AgentEngine {
  private db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  /**
   * 对单个 Agent 执行一次决策循环。
   * 返回决策结果供 WorldEngine 推送 WebSocket。
   */
  async tick(
    agentId: string,
    gameTime: { day: number; timeOfDay: string; weather: string; season: string },
    io: any, // eslint-disable-line @typescript-eslint/no-explicit-any
  ): Promise<void> {
    try {
      // 1. 获取 Agent 数据
      const agent = this.getAgent(agentId);
      if (!agent) {
        logger.warn(`Agent ${agentId} 不存在，跳过`);
        return;
      }

      // 2. 状态衰减
      agent.hunger = Math.min(100, agent.hunger + AGENT_CONSTANTS.hungerPerTick);
      agent.energy = Math.max(0, agent.energy - 1); // 自然消耗 1 精力/小时

      // 3. 强制睡眠检查
      if (agent.energy <= 0 && agent.location !== agent.home) {
        await this.executeToolCall(agent, {
          tool: 'move_to',
          args: { location: agent.home },
          reasoning: '太累了，必须回家休息',
        }, gameTime);
        await this.executeToolCall(agent, {
          tool: 'sleep',
          args: {},
          reasoning: '精力耗尽，强制睡眠',
        }, gameTime);
        await this.syncAgent(agent);
        return;
      }

      // 4. 构建感知数据
      const perception = this.buildPerception(agent, gameTime);

      // 5. 检索相关记忆
      const memories = this.retrieveMemories(agentId);

      // 6. 检查主人指令
      const directive = this.getActiveDirective(agentId);

      // 7. 构建 Prompt 并调用 LLM
      let toolCall: ToolCall;
      try {
        const { system, user } = buildDecisionPrompt({
          agent: agent as unknown as Agent,
          perception,
          relevantMemories: memories,
          activeDirective: directive,
        });
        const raw = await llmClient.chatJSON<ToolCall>(system, user);
        toolCall = this.parseToolCall(raw);
      } catch (error) {
        logger.warn(`LLM 调用失败，使用 fallback（rest）`, { agentId, error: (error as Error).message });
        toolCall = {
          tool: 'rest',
          args: {},
          reasoning: '（LLM 调用失败，休息）',
        };
      }

      // 8. 执行工具
      const result = await this.executeToolCall(agent, toolCall, gameTime);

      // 9. 同步状态到数据库
      await this.syncAgent(agent);

      // 10. 写入记忆
      await this.addMemory(agentId, gameTime, toolCall, result);

      // 11. 记录行为日志
      await this.logAction(agentId, toolCall, result, gameTime);

      // 12. 推送 WebSocket
      this.pushEvents(io, agent, toolCall, result, gameTime);

    } catch (error) {
      logger.error(`Agent tick 异常`, { agentId, error: (error as Error).message });
    }
  }

  // -------------------- 数据读取 --------------------

  private getAgent(id: string): AgentRow | null {
    const row = this.db.prepare('SELECT * FROM agents WHERE id = ?').get(id);
    return (row as AgentRow) ?? null;
  }

  private getAgentFull(id: string): any { // eslint-disable-line @typescript-eslint/no-explicit-any
    const row = this.getAgent(id);
    if (!row) return null;
    const relRows = this.db.prepare('SELECT * FROM relationships WHERE agent_id = ?').all(id);
    const relationships: Record<string, RelRow> = {};
    for (const r of relRows) {
      relationships[(r as any).target_id] = r as unknown as RelRow;
    }
    return { ...row, inventory: parseJsonColumn(row.inventory, []), skills: parseJsonColumn(row.skills, {}), relationships };
  }

  private syncAgent(agent: AgentRow): void {
    this.db.prepare(`
      UPDATE agents SET
        location = ?, health = ?, energy = ?, mood = ?, hunger = ?,
        money = ?, reputation = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(agent.location, agent.health, agent.energy, agent.mood, agent.hunger, agent.money, agent.reputation, agent.id);
  }

  // -------------------- 感知系统 --------------------

  private buildPerception(agent: AgentRow, gameTime: { day: number; timeOfDay: string; weather: string; season: string }): AgentPerception {
    const loc = LOCATIONS[agent.location];
    const nearbyRows = this.db.prepare('SELECT id, name, type, npc_role, location FROM agents WHERE location = ? AND id != ?').all(agent.location, agent.id) as Array<Record<string, string>>;

    const nearbyPeople: PerceptionPerson[] = nearbyRows.map(row => {
      const rel = this.db.prepare('SELECT trust, impression, last_interaction FROM relationships WHERE agent_id = ? AND target_id = ?').get(agent.id, row.id) as RelRow | undefined;
      const npcPreset = NPC_PRESETS.find(n => n.id === row.id);
      return {
        name: row.name,
        agentId: row.id,
        role: row.type === 'player' ? 'Player' : 'NPC',
        appearance: npcPreset ? this.getAppearance(npcPreset.npcRole) : '一个普通的年轻人',
        currentAction: '待在' + agent.location,
        myRelation: rel ? { trust: rel.trust, impression: rel.impression, lastInteraction: rel.last_interaction } : undefined,
      };
    });

    const locConnections = loc ? loc.connections : [];
    const reachable = locConnections.map(name => {
      const target = LOCATIONS[name];
      return {
        name,
        description: target?.description?.substring(0, 30) ?? name,
        distance: '步行几分钟',
      };
    });

    // 获取当前地点的店铺
    const shopRows = loc ? this.db.prepare("SELECT id, name, type, status FROM shops WHERE location = ? AND status = 'open'").all(agent.location) : [];

    return {
      self: {
        name: agent.name,
        location: agent.location,
        health: agent.health,
        energy: agent.energy,
        hunger: agent.hunger,
        mood: agent.mood,
        money: agent.money,
        inventory: parseJsonColumn<InventoryItem[]>(agent.inventory, []),
        home: agent.home,
      },
      location: {
        name: agent.location,
        description: loc?.description ?? agent.location,
        capacity: loc?.capacity ?? 10,
        currentPeople: nearbyRows.length + 1,
        availableActions: loc?.availableActions ?? [],
        shops: shopRows.map((s: any) => ({ id: s.id, name: s.name, type: s.type, isOpen: s.status === 'open' })),
      },
      nearbyPeople,
      environment: {
        timeOfDay: `${gameTime.timeOfDay} (${this.hourToStr(agent.location === agent.location ? 7 : 7)})`,
        weather: gameTime.weather as any,
        season: gameTime.season as any,
        temperature: gameTime.weather === 'rainy' ? '微凉' : '温和',
        dayNumber: gameTime.day,
      },
      reachableLocations: reachable,
      marketBrief: {
        todayPrices: { ...BASE_PRICES },
        hotItems: ['鲤鱼', '草药'],
        news: this.getWorldNews(gameTime.day),
      },
      relevantMemories: [], // 由 tick 方法填充
    };
  }

  private getAppearance(npcRole: string): string {
    const map: Record<string, string> = {
      protagonist: '一个俊朗的少年，身穿蓝色短衫，腰间别着一把木剑',
      village_leader: '一位年过半百的妇人，身穿素色衣裳，面容严厉',
      mysterious_guest: '一位容貌清秀的少女，衣衫朴素，眼中带着一丝迷惘',
      traveling_warrior: '一位英气的少女，手持银鞭，身穿劲装',
      village_youth: '一个黑壮的少年，目光炯炯有神',
      village_craftsman: '一位温婉的女子，穿着素净的衣裙',
      village_girl: '一位活泼的少女，手里提着一个食盒',
      hidden_master: '一个沉默的老头，身形消瘦但眼神锐利',
      village_doctor: '一个和善的中年人，穿着灰布长袍',
      village_merchant: '一个中年男人，面容憨厚，笑起来有点傻',
    };
    return map[npcRole] ?? '一个普通的村民';
  }

  private getWorldNews(day: number): string[] {
    if (day <= 1) return ['欢迎来到余杭镇盛渔村！', '听说后山最近不太平'];
    if (day <= 3) return ['李大娘说客栈要涨价', '码头鱼价最近不错'];
    return ['天气不错，适合出海', '市集来了新货'];
  }

  private hourToStr(hour: number): string {
    const h = hour >= 24 ? hour - 24 : hour;
    return `${String(h).padStart(2, '0')}:00`;
  }

  // -------------------- 记忆 --------------------

  private retrieveMemories(agentId: string): Array<{ time: string; event: string }> {
    const rows = this.db.prepare(
      'SELECT day, what_happened, time_of_day FROM memories WHERE agent_id = ? AND type = \'short_term\' ORDER BY created_at DESC LIMIT 5'
    ).all(agentId) as Array<Record<string, string>>;

    return rows.map(r => ({
      time: `第${r.day}天 ${r.time_of_day}`,
      event: r.what_happened,
    }));
  }

  private addMemory(agentId: string, gameTime: { day: number; timeOfDay: string }, toolCall: ToolCall, result: ToolResult): void {
    const event = `${toolCall.tool}(${JSON.stringify(toolCall.args)}) → ${result.message}`;
    this.db.prepare(`
      INSERT INTO memories (id, agent_id, type, day, time_of_day, location, what_happened, importance, created_at)
      VALUES (?, ?, 'short_term', ?, ?, ?, ?, ?, datetime('now'))
    `).run(`mem_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`, agentId, gameTime.day, gameTime.timeOfDay, 'unknown', event, 5);
  }

  private getActiveDirective(agentId: string): OwnerDirective | undefined {
    const row = this.db.prepare(
      "SELECT * FROM directives WHERE agent_id = ? AND agent_accepted IS NULL AND (expire_at IS NULL OR expire_at > datetime('now')) ORDER BY CASE priority WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END DESC LIMIT 1"
    ).get(agentId) as any;
    if (!row) return undefined;
    return {
      id: row.id,
      agentId: row.agent_id,
      content: row.content,
      priority: row.priority,
      createdAt: row.created_at,
    };
  }

  // -------------------- 工具执行 --------------------

  private parseToolCall(raw: any): ToolCall { // eslint-disable-line @typescript-eslint/no-explicit-any
    if (raw && raw.tool && raw.args) {
      return {
        tool: raw.tool,
        args: raw.args,
        reasoning: raw.reasoning ?? '',
      };
    }
    return { tool: 'rest', args: {}, reasoning: '无法解析 LLM 输出，执行休息' };
  }

  private async executeToolCall(agent: AgentRow, toolCall: ToolCall, gameTime: { day: number; timeOfDay: string }): Promise<ToolResult> {
    const { tool, args } = toolCall;

    switch (tool) {
      case 'move_to':
        return this.toolMoveTo(agent, args.location);
      case 'talk_to':
        return this.toolTalkTo(agent, args.person, args.message);
      case 'work_fish':
        return this.toolWorkFish(agent);
      case 'work_herb':
        return this.toolWorkHerb(agent);
      case 'work_mine':
        return this.toolWorkMine(agent);
      case 'work_chop':
        return this.toolWorkChop(agent);
      case 'work_waiter':
        return this.toolWorkWaiter(agent);
      case 'eat':
        return this.toolEat(agent);
      case 'sleep':
        return this.toolSleep(agent);
      case 'rest':
        return this.toolRest(agent);
      case 'buy':
        return this.toolBuy(agent, args.item, args.price);
      case 'sell':
        return this.toolSell(agent, args.item, args.price);
      case 'drink_tea':
        return this.toolDrinkTea(agent);
      case 'bathe':
        return this.toolBathe(agent);
      case 'propose_trade':
        return this.toolProposeTrade(agent, args.target, args.offer, args.request);
      case 'report':
        return this.toolReport(agent, args.target, args.reason);
      case 'explore':
        return this.toolExplore(agent);
      case 'gamble':
        return this.toolGamble(agent, args.amount);
      case 'challenge':
        return { success: true, message: '比武系统尚未实现', stateChanges: {} };
      case 'gossip':
        return { success: true, message: `${agent.name} 散布了关于 ${args.person} 的八卦`, stateChanges: {} };
      case 'apply_shop':
        return { success: true, message: '开店申请已提交，等待李大娘审批', stateChanges: {} };
      case 'run_shop':
        return { success: true, message: '店铺经营指令已执行', stateChanges: {} };
      case 'lend_money':
        return this.toolLendMoney(agent, args.target, args.amount);
      case 'repay_debt':
        return this.toolRepayDebt(agent, args.target);
      default:
        return { success: false, message: `未知工具: ${tool}`, stateChanges: {} };
    }
  }

  // --- 移动 ---
  private toolMoveTo(agent: AgentRow, location: string): ToolResult {
    const loc = LOCATIONS[agent.location];
    if (!loc || !loc.connections.includes(location)) {
      return { success: false, message: `无法到达 ${location}，路不通`, stateChanges: { energy: agent.energy - 2 } };
    }

    agent.energy = Math.max(0, agent.energy - AGENT_CONSTANTS.energyCostMove);
    agent.location = location;
    return { success: true, message: `移动到 ${location}`, stateChanges: { energy: agent.energy, location } };
  }

  // --- 对话（简单版，完整版在 DialogueEngine） ---
  private toolTalkTo(agent: AgentRow, person: string, message: string): ToolResult {
    const nearby = this.db.prepare('SELECT id, name FROM agents WHERE location = ? AND id != ?').all(agent.location, agent.id) as Array<{ id: string; name: string }>;
    const target = nearby.find(a => a.id === person || a.name === person);
    if (!target) {
      return { success: false, message: `${person} 不在附近`, stateChanges: {} };
    }

    agent.energy = Math.max(0, agent.energy - AGENT_CONSTANTS.energyCostTalk);
    // 记录对话
    this.db.prepare(`
      INSERT INTO dialogues (id, speaker_id, listener_id, content, intent, emotion, location, day, time_of_day, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(`dlg_${Date.now()}`, agent.id, target.id, message, JSON.stringify({ type: 'chat', topic: '' }), '普通', agent.location, 0, '');

    // 更新关系
    this.updateRelationship(agent.id, target.id, 1, '聊天');

    return { success: true, message: `对 ${target.name} 说: "${message}"`, stateChanges: { energy: agent.energy } };
  }

  // --- 工作 ---
  private toolWorkFish(agent: AgentRow): ToolResult {
    if (agent.location !== '码头') return { success: false, message: '你不在码头，无法捕鱼', stateChanges: {} };
    if (agent.energy < 20) return { success: false, message: '精力不足，无法捕鱼', stateChanges: {} };

    agent.energy -= AGENT_CONSTANTS.energyCostFish;
    agent.hunger = Math.min(100, agent.hunger + 15);

    // 随机获得鱼类
    const fish = Math.random() > 0.5
      ? { name: '鲫鱼', qty: Math.floor(Math.random() * 3) + 1 }
      : { name: '鲤鱼', qty: Math.random() > 0.7 ? 1 : 0 };
    const inventory = parseJsonColumn<InventoryItem[]>(agent.inventory, []);
    if (fish.qty > 0) {
      const existing = inventory.find((i: any) => i.name === fish.name);
      if (existing) existing.quantity += fish.qty;
      else inventory.push({ name: fish.name, type: 'fish', quantity: fish.qty, value: BASE_PRICES[fish.name] || 30, quality: 'common' });
      agent.inventory = toJsonColumn(inventory);
    }

    return { success: true, message: `捕鱼获得: ${fish.name} x${fish.qty}`, stateChanges: { energy: agent.energy, hunger: agent.hunger } };
  }

  private toolWorkHerb(agent: AgentRow): ToolResult {
    if (agent.location !== '后山') return { success: false, message: '你不在后山，无法采药', stateChanges: {} };
    if (agent.energy < 15) return { success: false, message: '精力不足', stateChanges: {} };

    agent.energy -= AGENT_CONSTANTS.energyCostHerb;
    agent.hunger = Math.min(100, agent.hunger + 10);

    const herbs = ['金银花', '当归', '止血草'];
    const herb = herbs[Math.floor(Math.random() * herbs.length)];
    const qty = Math.floor(Math.random() * 2) + 1;
    const inventory = parseJsonColumn<InventoryItem[]>(agent.inventory, []);
    const existing = inventory.find((i: any) => i.name === herb);
    if (existing) existing.quantity += qty;
    else inventory.push({ name: herb, type: 'herb', quantity: qty, value: BASE_PRICES[herb] || 50, quality: 'common' });
    agent.inventory = toJsonColumn(inventory);

    return { success: true, message: `采药获得: ${herb} x${qty}`, stateChanges: { energy: agent.energy, hunger: agent.hunger } };
  }

  private toolWorkMine(agent: AgentRow): ToolResult {
    if (agent.location !== '后山') return { success: false, message: '你不在后山', stateChanges: {} };
    if (agent.energy < 25) return { success: false, message: '精力不足', stateChanges: {} };

    agent.energy -= AGENT_CONSTANTS.energyCostMine;
    agent.hunger = Math.min(100, agent.hunger + 20);

    const ores = Math.random() > 0.7 ? '金矿' : '铁矿';
    const qty = Math.random() > 0.5 ? 1 : 0;
    if (qty > 0) {
      const inventory = parseJsonColumn<InventoryItem[]>(agent.inventory, []);
      const existing = inventory.find((i: any) => i.name === ores);
      if (existing) existing.quantity += qty;
      else inventory.push({ name: ores, type: 'ore', quantity: qty, value: BASE_PRICES[ores] || 100, quality: ores === '金矿' ? 'rare' : 'common' });
      agent.inventory = toJsonColumn(inventory);
      return { success: true, message: `挖矿获得: ${ores} x${qty}`, stateChanges: { energy: agent.energy, hunger: agent.hunger } };
    }

    // 挖矿可能受伤
    if (Math.random() > 0.8) {
      agent.health = Math.max(0, agent.health - 10);
      return { success: true, message: '挖矿没挖到什么，还受了点伤', stateChanges: { energy: agent.energy, hunger: agent.hunger, health: agent.health } };
    }

    return { success: true, message: '挖矿一无所获', stateChanges: { energy: agent.energy, hunger: agent.hunger } };
  }

  private toolWorkChop(agent: AgentRow): ToolResult {
    if (agent.location !== '树林' && agent.location !== '后山') return { success: false, message: '这里无法伐木', stateChanges: {} };
    if (agent.energy < 20) return { success: false, message: '精力不足', stateChanges: {} };

    agent.energy -= AGENT_CONSTANTS.energyCostChop;
    agent.hunger = Math.min(100, agent.hunger + 15);

    const wood = Math.random() > 0.5 ? '硬木' : '松木';
    const qty = Math.floor(Math.random() * 3) + 1;
    const inventory = parseJsonColumn<InventoryItem[]>(agent.inventory, []);
    const existing = inventory.find((i: any) => i.name === wood);
    if (existing) existing.quantity += qty;
    else inventory.push({ name: wood, type: 'wood', quantity: qty, value: BASE_PRICES[wood] || 20, quality: 'common' });
    agent.inventory = toJsonColumn(inventory);

    return { success: true, message: `伐木获得: ${wood} x${qty}`, stateChanges: { energy: agent.energy, hunger: agent.hunger } };
  }

  private toolWorkWaiter(agent: AgentRow): ToolResult {
    if (agent.location !== '逍遥客栈') return { success: false, message: '你不在客栈，无法当伙计', stateChanges: {} };
    if (agent.energy < 20) return { success: false, message: '精力不足', stateChanges: {} };

    agent.energy -= AGENT_CONSTANTS.energyCostWaiter;
    agent.hunger = Math.min(100, agent.hunger + 15);
    const earnings = Math.floor(Math.random() * 30) + 50;
    agent.money += earnings;

    return { success: true, message: `在客栈当伙计，赚了 ${earnings} 文`, stateChanges: { energy: agent.energy, hunger: agent.hunger, money: agent.money } };
  }

  // --- 生活 ---
  private toolEat(agent: AgentRow, food?: string): ToolResult {
    if (food) {
      const inventory = parseJsonColumn<InventoryItem[]>(agent.inventory, []);
      const item = inventory.find((i: any) => i.name === food || (food && i.name.includes(food)));
      if (item) {
        item.quantity -= 1;
        if (item.quantity <= 0) inventory.splice(inventory.indexOf(item), 1);
        agent.inventory = toJsonColumn(inventory);
        agent.hunger = Math.max(0, agent.hunger - AGENT_CONSTANTS.hungerCostEat);
        agent.mood = Math.min(100, agent.mood + 5);
        return { success: true, message: `吃了 ${item.name}`, stateChanges: { hunger: agent.hunger, mood: agent.mood } };
      }
      return { success: false, message: `背包里没有 ${food}`, stateChanges: {} };
    }

    if (agent.money < 30) return { success: false, message: '钱不够，吃不起（需要30文）', stateChanges: {} };
    agent.money -= 30;
    agent.hunger = Math.max(0, agent.hunger - AGENT_CONSTANTS.hungerCostEat);
    agent.mood = Math.min(100, agent.mood + 5);
    return { success: true, message: '在客栈吃了碗面，花费 30 文', stateChanges: { hunger: agent.hunger, mood: agent.mood, money: agent.money } };
  }

  private toolSleep(agent: AgentRow): ToolResult {
    if (agent.location !== agent.home && agent.location !== '逍遥客栈') {
      return { success: false, message: '你不能在这里睡觉', stateChanges: {} };
    }
    agent.energy = AGENT_CONSTANTS.energyRestoredBySleep;
    agent.mood = Math.min(100, agent.mood + AGENT_CONSTANTS.moodGainSleep);
    return { success: true, message: '美美地睡了一觉，精力恢复', stateChanges: { energy: agent.energy, mood: agent.mood } };
  }

  private toolRest(agent: AgentRow): ToolResult {
    agent.energy = Math.min(100, agent.energy + AGENT_CONSTANTS.energyRestoredByRest);
    return { success: true, message: '休息了一会儿，精力有所恢复', stateChanges: { energy: agent.energy } };
  }

  private toolDrinkTea(agent: AgentRow): ToolResult {
    if (agent.location !== '逍遥客栈') return { success: false, message: '你不在客栈', stateChanges: {} };
    if (agent.money < 15) return { success: false, message: '钱不够喝茶（需要15文）', stateChanges: {} };
    agent.money -= 15;
    agent.mood = Math.min(100, agent.mood + AGENT_CONSTANTS.moodGainTea);
    return { success: true, message: '喝了一杯茶，心情好了些', stateChanges: { mood: agent.mood, money: agent.money } };
  }

  private toolBathe(agent: AgentRow): ToolResult {
    if (agent.location !== '码头' && agent.location !== '沙滩') return { success: false, message: '附近没有水', stateChanges: {} };
    if (agent.money < 10) return { success: false, message: '钱不够洗澡（需要10文）', stateChanges: {} };
    agent.money -= 10;
    agent.mood = Math.min(100, agent.mood + AGENT_CONSTANTS.moodGainBathe);
    return { success: true, message: '洗了个澡，神清气爽', stateChanges: { mood: agent.mood, money: agent.money } };
  }

  // --- 经济 ---
  private toolBuy(agent: AgentRow, item: string, price?: number): ToolResult {
    const basePrice = BASE_PRICES[item];
    if (!basePrice) return { success: false, message: `没有这种物品: ${item}`, stateChanges: {} };
    const cost = price ?? basePrice;
    if (agent.money < cost) return { success: false, message: `钱不够买 ${item}（需要 ${cost} 文）`, stateChanges: {} };

    agent.money -= cost;
    const inventory = parseJsonColumn<InventoryItem[]>(agent.inventory, []);
    const existing = inventory.find((i: any) => i.name === item);
    if (existing) existing.quantity += 1;
    else inventory.push({ name: item, type: 'material', quantity: 1, value: basePrice, quality: 'common' });
    agent.inventory = toJsonColumn(inventory);

    return { success: true, message: `购买了 ${item}，花费 ${cost} 文`, stateChanges: { money: agent.money } };
  }

  private toolSell(agent: AgentRow, item: string, price?: number): ToolResult {
    const inventory = parseJsonColumn<InventoryItem[]>(agent.inventory, []);
    const idx = inventory.findIndex((i: any) => i.name === item);
    if (idx === -1) return { success: false, message: `你没有 ${item}`, stateChanges: {} };

    const basePrice = price ?? BASE_PRICES[item] ?? inventory[idx].value ?? 10;
    inventory[idx].quantity -= 1;
    if (inventory[idx].quantity <= 0) inventory.splice(idx, 1);
    agent.inventory = toJsonColumn(inventory);
    agent.money += basePrice;

    return { success: true, message: `卖出了 ${item}，获得 ${basePrice} 文`, stateChanges: { money: agent.money } };
  }

  // --- 其他 ---
  private toolProposeTrade(agent: AgentRow, target: string, offer: string, request: string): ToolResult {
    return { success: true, message: `向 ${target} 提议交易: 用 ${offer} 换 ${request}`, stateChanges: {} };
  }

  private toolReport(agent: AgentRow, target: string, reason: string): ToolResult {
    logger.info(`Agent ${agent.name} 举报了 ${target}: ${reason}`);
    // 降低被举报者声望
    this.db.prepare('UPDATE agents SET reputation = reputation - 10 WHERE id = ?').run(target);
    return { success: true, message: `已向李大娘举报 ${target}: ${reason}`, stateChanges: {} };
  }

  private toolExplore(agent: AgentRow): ToolResult {
    if (agent.energy < 20) return { success: false, message: '精力不足，无法探索', stateChanges: {} };
    agent.energy -= 20;
    const discoveries = ['发现了一丛野花', '遇到了一只小兔子', '看到远处的海面上有船只经过', '什么也没发现'];
    const discovery = discoveries[Math.floor(Math.random() * discoveries.length)];
    return { success: true, message: `探索了一番，${discovery}`, stateChanges: { energy: agent.energy } };
  }

  private toolGamble(agent: AgentRow, amount?: number): ToolResult {
    const bet = Math.min(amount ?? 50, agent.money);
    if (bet < 10) return { success: false, message: '赌注太少了（最少10文）', stateChanges: {} };
    if (agent.money < bet) return { success: false, message: '钱不够赌', stateChanges: {} };

    if (Math.random() > 0.5) {
      agent.money += bet;
      return { success: true, message: `赌博赢了！赚了 ${bet} 文`, stateChanges: { money: agent.money } };
    } else {
      agent.money -= bet;
      return { success: true, message: `赌博输了...亏了 ${bet} 文`, stateChanges: { money: agent.money } };
    }
  }

  private toolLendMoney(agent: AgentRow, target: string, amount: number): ToolResult {
    if (agent.money < amount) return { success: false, message: '钱不够借', stateChanges: {} };
    agent.money -= amount;
    // 记录债务（简化：写入关系表）
    this.updateRelationship(agent.id, target, 5, `借出 ${amount} 文`);
    return { success: true, message: `借给 ${target} ${amount} 文`, stateChanges: { money: agent.money } };
  }

  private toolRepayDebt(agent: AgentRow, target: string): ToolResult {
    return { success: true, message: `向 ${target} 还了债`, stateChanges: {} };
  }

  // -------------------- 关系更新 --------------------

  private updateRelationship(agentId: string, targetId: string, trustChange: number, reason: string): void {
    const existing = this.db.prepare('SELECT * FROM relationships WHERE agent_id = ? AND target_id = ?').get(agentId, targetId);
    if (existing) {
      const newTrust = Math.max(-100, Math.min(100, (existing as any).trust + trustChange));
      const interactions = (existing as any).interactions + 1;
      this.db.prepare('UPDATE relationships SET trust = ?, interactions = ?, last_interaction = datetime(\'now\'), impression = ? WHERE agent_id = ? AND target_id = ?')
        .run(newTrust, interactions, reason, agentId, targetId);
    } else {
      this.db.prepare('INSERT INTO relationships (agent_id, target_id, trust, type, interactions, last_interaction, impression) VALUES (?, ?, ?, ?, 1, datetime(\'now\'), ?)')
        .run(agentId, targetId, Math.max(-100, Math.min(100, trustChange)), trustChange > 0 ? 'acquaintance' : 'stranger', reason);
    }

    // 双向关系
    const reverseExists = this.db.prepare('SELECT * FROM relationships WHERE agent_id = ? AND target_id = ?').get(targetId, agentId);
    if (!reverseExists) {
      this.db.prepare('INSERT INTO relationships (agent_id, target_id, trust, type, interactions, last_interaction) VALUES (?, ?, ?, ?, 1, datetime(\'now\'))')
        .run(targetId, agentId, trustChange > 0 ? 5 : 0, 'stranger');
    }
  }

  // -------------------- 行为日志 --------------------

  private logAction(agentId: string, toolCall: ToolCall, result: ToolResult, gameTime: { day: number; timeOfDay: string }): void {
    this.db.prepare(`
      INSERT INTO actions (id, agent_id, tool, args, result, reasoning, day, time_of_day, location, success, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(
      `act_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      agentId,
      toolCall.tool,
      toJsonColumn(toolCall.args),
      toJsonColumn(result),
      toolCall.reasoning,
      gameTime.day,
      gameTime.timeOfDay,
      'unknown',
      result.success ? 1 : 0,
    );
  }

  // -------------------- WebSocket 推送 --------------------

  private pushEvents(io: any, agent: AgentRow, toolCall: ToolCall, result: ToolResult, gameTime: { day: number; timeOfDay: string }): void { // eslint-disable-line @typescript-eslint/no-explicit-any
    // 推送行为事件
    io.to('village').emit('agent:action', {
      agentId: agent.id,
      agentName: agent.name,
      tool: toolCall.tool,
      args: toolCall.args,
      result,
      reasoning: toolCall.reasoning,
    });

    // 推送内心独白
    if (toolCall.reasoning) {
      io.to('village').emit('agent:reasoning', {
        agentId: agent.id,
        agentName: agent.name,
        reasoning: toolCall.reasoning,
        timeOfDay: gameTime.timeOfDay,
        day: gameTime.day,
      });
    }
  }

  // -------------------- 每日反思 --------------------

  async reflect(agentId: string, day: number): Promise<void> {
    const agent = this.getAgent(agentId);
    if (!agent) return;

    try {
      const actions = this.db.prepare('SELECT tool, args, result FROM actions WHERE agent_id = ? AND day = ?').all(agentId, day) as Array<any>;
      const dialogues = this.db.prepare('SELECT content FROM dialogues WHERE (speaker_id = ? OR listener_id = ?) AND day = ?').all(agentId, agentId, day) as Array<any>;

      if (actions.length === 0 && dialogues.length === 0) return;

      // 简化反思：将重要的短期记忆提升为长期记忆
      const shortTerm = this.db.prepare("SELECT * FROM memories WHERE agent_id = ? AND type = 'short_term' AND day = ? AND importance >= 7 ORDER BY importance DESC LIMIT 3").all(agentId, day) as Array<any>;

      for (const mem of shortTerm) {
        this.db.prepare("INSERT OR IGNORE INTO memories (id, agent_id, type, day, time_of_day, location, what_happened, importance, created_at) VALUES (?, ?, 'long_term', ?, ?, ?, ?, ?, datetime('now'))")
          .run(`long_${mem.id}`, agentId, mem.day, mem.time_of_day, mem.location, mem.what_happened, mem.importance);
      }

      logger.info(`Agent ${agent.name} 完成第 ${day} 天反思`, { agentId, importantEvents: shortTerm.length });
    } catch (error) {
      logger.error(`Agent ${agentId} 反思失败`, { error: (error as Error).message });
    }
  }
}
