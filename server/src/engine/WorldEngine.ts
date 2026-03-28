import type { Server } from 'socket.io';
import type {
  GameTime,
  WeatherType,
  SeasonType,
  WorldEvent,
  WSVillageTick,
  WSWorldEvent,
} from '@sheng-yu-village/shared';
import {
  TIME_PERIODS,
  WEATHER_TABLE,
  AGENT_CONSTANTS,
  DAY_START_HOUR,
  DAY_END_HOUR,
  TICK_INTERVAL_MS,
} from '@sheng-yu-village/shared';
import type Database from 'better-sqlite3';
import { logger } from '../utils/logger';

// ==================== 类型定义 ====================

interface AgentSnapshot {
  id: string;
  name: string;
  location: string;
  energy: number;
  hunger: number;
  health: number;
}

// ==================== WorldEngine ====================

export class WorldEngine {
  private io: Server;
  private db: Database.Database;

  private currentTime: GameTime;
  private currentSeason: SeasonType = 'spring';
  private currentWeather: WeatherType = 'sunny';

  private intervalId: ReturnType<typeof setInterval> | null = null;
  private isPaused = false;
  private speed = 1; // 1x, 2x, 4x

  /** AgentEngine 实例，由外部注入 */
  private agentEngine: import('./AgentEngine').AgentEngine | null = null;

  /** 正在睡眠的 Agent ID 集合（跳过决策） */
  private sleepingAgents = new Set<string>();

  /** 新一天是否已触发过反思 */
  private reflectionTriggeredForDay = 0;

  /** tick 处理锁（防止并发 tick） */
  private tickInProgress = false;

  constructor(io: Server, db: Database.Database) {
    this.io = io;
    this.db = db;

    // 默认初始时间：第 1 天，卯时 (hour=5)
    this.currentTime = {
      day: 1,
      hour: DAY_START_HOUR,
      timeOfDayName: '卯时',
      season: 'spring',
      weather: 'sunny',
    };
  }

  // -------------------- 公共方法 --------------------

  /** 注入 AgentEngine（解决循环依赖） */
  setAgentEngine(engine: import('./AgentEngine').AgentEngine): void {
    this.agentEngine = engine;
  }

  /**
   * 初始化：从数据库恢复世界状态，或使用默认值。
   * db-agent 创建后可在此处加载持久化数据。
   */
  async initialize(): Promise<void> {
    try {
      const stored = this.db.prepare("SELECT value FROM world_state WHERE key = 'current_day'").get() as { value: string } | undefined;
      if (stored) {
        this.currentTime.day = Number(stored.value);
      }
      const storedHour = this.db.prepare("SELECT value FROM world_state WHERE key = 'current_hour'").get() as { value: string } | undefined;
      if (storedHour) {
        this.currentTime.hour = Number(storedHour.value);
      }
      const storedWeather = this.db.prepare("SELECT value FROM world_state WHERE key = 'weather'").get() as { value: string } | undefined;
      if (storedWeather) {
        this.currentWeather = storedWeather.value as WeatherType;
      }
      const storedSeason = this.db.prepare("SELECT value FROM world_state WHERE key = 'season'").get() as { value: string } | undefined;
      if (storedSeason) {
        this.currentSeason = storedSeason.value as SeasonType;
      }
    } catch {
      logger.info('首次启动，使用默认世界状态');
    }

    this.currentTime.timeOfDayName = this.getTimeOfDayName(this.currentTime.hour);
    this.currentTime.weather = this.currentWeather;
    this.currentTime.season = this.currentSeason;

    logger.info(
      `世界引擎初始化完成: 第 ${this.currentTime.day} 天 ${this.currentTime.timeOfDayName}，天气: ${this.currentWeather}，季节: ${this.currentSeason}`,
    );
  }

  /** 启动主循环 */
  start(): void {
    if (this.intervalId) {
      logger.warn('世界引擎已在运行中');
      return;
    }

    const interval = Math.max(TICK_INTERVAL_MS / this.speed, 1000);
    logger.info(`世界引擎启动，间隔 ${interval}ms（${this.speed}x 速度）`);

    this.intervalId = setInterval(() => {
      // 使用 setImmediate 避免阻塞 setInterval 回调
      setImmediate(() => this.tick().catch((err) => {
        logger.error(`世界 tick 异常: ${err instanceof Error ? err.message : String(err)}`);
      }));
    }, interval);
  }

  /** 停止主循环 */
  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      logger.info('世界引擎已停止');
    }
  }

  pause(): void {
    this.isPaused = true;
    logger.info('世界引擎已暂停');
  }

  resume(): void {
    this.isPaused = false;
    logger.info('世界引擎已恢复');
  }

  /** 设置游戏速度 (1, 2, 4) */
  setSpeed(speed: number): void {
    if (![1, 2, 4].includes(speed)) {
      logger.warn(`无效速度 ${speed}，仅支持 1x, 2x, 4x`);
      return;
    }
    this.speed = speed;
    logger.info(`游戏速度已设置为 ${speed}x`);

    // 如果正在运行，重启 interval 以应用新速度
    if (this.intervalId) {
      this.stop();
      this.start();
    }
  }

  /** 获取当前游戏时间 */
  getCurrentTime(): GameTime {
    return { ...this.currentTime };
  }

  /** 获取当前 Agent 总数 */
  getAgentCount(): number {
    try {
      const row = this.db.prepare('SELECT COUNT(*) as count FROM agents').get() as { count: number } | undefined;
      return row?.count ?? 0;
    } catch {
      return 0;
    }
  }

  /** 标记 Agent 进入睡眠（下一个 tick 跳过决策） */
  markAgentSleeping(agentId: string): void {
    this.sleepingAgents.add(agentId);
  }

  /** 标记 Agent 醒来 */
  markAgentAwake(agentId: string): void {
    this.sleepingAgents.delete(agentId);
  }

  /** 判断 Agent 是否在睡眠中 */
  isAgentSleeping(agentId: string): boolean {
    return this.sleepingAgents.has(agentId);
  }

  // -------------------- 核心循环 --------------------

  private async tick(): Promise<void> {
    if (this.isPaused) return;
    if (this.tickInProgress) {
      logger.debug('[世界] 上一个 tick 仍在处理，跳过本次');
      return;
    }
    this.tickInProgress = true;

    try {
      const previousDay = this.currentTime.day;

    // 1. 推进时间
    this.advanceTime();

    // 2. 更新天气（每天随机一次，或每小时小概率变化）
    this.updateWeather();

    // 3. 更新季节（每 30 天换季）
    this.updateSeason();

    // 4. 保存世界状态到数据库
    this.persistWorldState();

    // 5. 处理 Agent 状态衰减和决策
    await this.processAgents();

    // 6. 新一天开始时触发每日反思
    if (this.currentTime.day > previousDay && this.currentTime.hour === DAY_START_HOUR) {
      await this.triggerDailyReflection();
    }

    // 7. 推送 village:tick
    this.pushVillageTick();
    } finally {
      this.tickInProgress = false;
    }
  }

  // -------------------- 时间推进 --------------------

  private advanceTime(): void {
    this.currentTime.hour += 1;

    if (this.currentTime.hour > DAY_END_HOUR) {
      // 新的一天开始
      this.currentTime.hour = DAY_START_HOUR;
      this.currentTime.day += 1;
    }

    this.currentTime.timeOfDayName = this.getTimeOfDayName(this.currentTime.hour);
    this.currentTime.weather = this.currentWeather;
    this.currentTime.season = this.currentSeason;

    logger.debug(
      `[世界] 第 ${this.currentTime.day} 天 ${this.currentTime.timeOfDayName} (hour=${this.currentTime.hour})`,
    );
  }

  private getTimeOfDayName(hour: number): string {
    for (const period of TIME_PERIODS) {
      if (period.startHour <= hour && hour < period.endHour) {
        return period.name;
      }
    }
    // 处理跨午夜情况 (hour 23-29)
    // TIME_PERIODS 中子时是 23-1，丑时是 1-3，寅时是 3-5
    if (hour >= 23) {
      return '子时';
    }
    if (hour >= 1 && hour < 3) {
      return '丑时';
    }
    if (hour >= 3 && hour < 5) {
      return '寅时';
    }
    return '未知';
  }

  // -------------------- 天气系统 --------------------

  private updateWeather(): void {
    // 每天卯时（hour=5）重新 roll 天气
    if (this.currentTime.hour === DAY_START_HOUR) {
      this.currentWeather = this.rollWeather();
      this.currentTime.weather = this.currentWeather;

      if (this.currentWeather !== 'sunny') {
        this.pushWorldEvent({
          type: 'system',
          content: `天气变化：${this.weatherToChinese(this.currentWeather)}`,
        });
      }
      return;
    }

    // 每小时 5% 概率天气变化
    if (Math.random() < 0.05) {
      const newWeather = this.rollWeather();
      if (newWeather !== this.currentWeather) {
        this.currentWeather = newWeather;
        this.currentTime.weather = this.currentWeather;
        this.pushWorldEvent({
          type: 'system',
          content: `天气突然变化：${this.weatherToChinese(this.currentWeather)}`,
        });
      }
    }
  }

  private rollWeather(): WeatherType {
    const totalWeight = WEATHER_TABLE.reduce((sum, w) => sum + w.weight, 0);
    let roll = Math.random() * totalWeight;

    for (const entry of WEATHER_TABLE) {
      roll -= entry.weight;
      if (roll <= 0) {
        return entry.weather;
      }
    }

    // Fallback
    return 'sunny';
  }

  private weatherToChinese(weather: WeatherType): string {
    const map: Record<WeatherType, string> = {
      sunny: '晴朗',
      cloudy: '多云',
      rainy: '下雨',
      foggy: '起雾',
      stormy: '暴风雨',
    };
    return map[weather] ?? weather;
  }

  // -------------------- 季节系统 --------------------

  private updateSeason(): void {
    const seasons: SeasonType[] = ['spring', 'summer', 'autumn', 'winter'];
    const dayInCycle = ((this.currentTime.day - 1) % 120);
    const seasonIndex = Math.floor(dayInCycle / 30);
    const newSeason = seasons[seasonIndex];

    if (newSeason !== this.currentSeason) {
      this.currentSeason = newSeason;
      this.currentTime.season = this.currentSeason;

      const seasonNames: Record<SeasonType, string> = {
        spring: '春',
        summer: '夏',
        autumn: '秋',
        winter: '冬',
      };
      this.pushWorldEvent({
        type: 'system',
        content: `季节更替：${seasonNames[this.currentSeason]}天来临`,
      });
    }
  }

  // -------------------- Agent 处理 --------------------

  private async processAgents(): Promise<void> {
    let agents: AgentSnapshot[] = [];

    try {
      const rows = this.db.prepare('SELECT id, name, location, energy, hunger, health FROM agents').all() as AgentSnapshot[];
      agents = rows;
    } catch {
      logger.warn('获取 Agent 列表失败，跳过本轮 Agent 处理');
      return;
    }

    // 串行处理 Agent（避免 LLM API 速率限制），每个间隔 300ms
    for (const agent of agents) {
      // 1. 状态衰减
      try {
        this.applyDecay(agent);
      } catch (err) {
        logger.error(`[Agent ${agent.id}] 状态衰减处理异常: ${err instanceof Error ? err.message : String(err)}`);
      }

      // 2. 检查强制睡眠
      if (agent.energy < 10 && !this.sleepingAgents.has(agent.id)) {
        this.sleepingAgents.add(agent.id);
        logger.info(`[Agent ${agent.name}] 精力不足 (energy=${agent.energy})，强制睡眠`);
        this.pushWorldEvent({
          type: 'action',
          agentId: agent.id,
          agentName: agent.name,
          content: `${agent.name} 因精力不足，靠在路边睡着了`,
        });
        continue;
      }

      // 3. 睡眠中的 Agent 恢复精力（每小时恢复 20）
      if (this.sleepingAgents.has(agent.id)) {
        try {
          const newEnergy = Math.min(100, agent.energy + 20);
          this.db.prepare('UPDATE agents SET energy = ? WHERE id = ?').run(newEnergy, agent.id);
          if (newEnergy >= 80) {
            this.sleepingAgents.delete(agent.id);
            logger.info(`[Agent ${agent.name}] 睡醒了 (energy=${newEnergy})`);
          }
        } catch {
          // 静默失败
        }
        continue;
      }

      // 4. 调用 AgentEngine 进行决策（串行 + 间隔避免速率限制）
      if (this.agentEngine) {
        await this.sleep(800); // 每个 Agent 间隔 800ms
        try {
          await this.agentEngine.tick(agent.id, {
            day: this.currentTime.day,
            timeOfDay: this.currentTime.timeOfDayName,
            weather: this.currentWeather,
            season: this.currentSeason,
          }, this.io);
        } catch (err) {
          logger.error(
            `[Agent ${agent.id}] 决策循环异常: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /** Agent 状态衰减：每小时饥饿 +5 */
  private applyDecay(agent: AgentSnapshot): void {
    const newHunger = Math.min(100, agent.hunger + AGENT_CONSTANTS.hungerPerTick);

    try {
      this.db.prepare('UPDATE agents SET hunger = ? WHERE id = ?').run(newHunger, agent.id);

      // 饥饿过高时降低心情和健康
      if (newHunger >= 80) {
        const moodLoss = Math.floor((newHunger - 80) / 10);
        this.db.prepare('UPDATE agents SET mood = MAX(0, mood - ?) WHERE id = ?').run(moodLoss, agent.id);
      }
      if (newHunger >= 100) {
        this.db.prepare('UPDATE agents SET health = MAX(0, health - 2) WHERE id = ?').run(agent.id);
      }
    } catch {
      // 静默
    }
  }

  // -------------------- 每日反思 --------------------

  private async triggerDailyReflection(): Promise<void> {
    if (this.currentTime.day <= this.reflectionTriggeredForDay) return;
    this.reflectionTriggeredForDay = this.currentTime.day;

    logger.info(`[世界] 第 ${this.currentTime.day} 天开始，触发所有 Agent 每日反思`);

    try {
      // 获取所有 Agent ID
      const agents = this.db.prepare('SELECT id FROM agents').all() as Array<{ id: string }>;
      if (!agents || agents.length === 0) return;

      const reflectionPromises = agents.map((agent) => {
        if (this.agentEngine) {
          return this.agentEngine.reflect(agent.id, this.currentTime.day).catch((err) => {
            logger.error(
              `[Agent ${agent.id}] 每日反思异常: ${err instanceof Error ? err.message : String(err)}`,
            );
          });
        }
        return Promise.resolve();
      });

      await Promise.allSettled(reflectionPromises);
    } catch {
      logger.warn('每日反思触发失败');
    }
  }

  // -------------------- 持久化 --------------------

  private persistWorldState(): void {
    try {
      this.db.prepare("INSERT OR REPLACE INTO world_state (key, value) VALUES ('current_day', ?)").run(String(this.currentTime.day));
      this.db.prepare("INSERT OR REPLACE INTO world_state (key, value) VALUES ('current_hour', ?)").run(String(this.currentTime.hour));
      this.db.prepare("INSERT OR REPLACE INTO world_state (key, value) VALUES ('weather', ?)").run(this.currentWeather);
      this.db.prepare("INSERT OR REPLACE INTO world_state (key, value) VALUES ('season', ?)").run(this.currentSeason);
    } catch {
      // 静默
    }
  }

  // -------------------- WebSocket 推送 --------------------

  private pushVillageTick(): void {
    let agentCount = 0;
    let shopCount = 0;
    try {
      agentCount = (this.db.prepare('SELECT COUNT(*) as count FROM agents').get() as { count: number }).count;
      shopCount = (this.db.prepare('SELECT COUNT(*) as count FROM shops').get() as { count: number }).count;
    } catch {
      // ignore
    }

    const payload: WSVillageTick = {
      type: 'village:tick',
      data: {
        time: { ...this.currentTime },
        agentCount,
        shopCount,
      },
    };

    this.io.emit('village:tick', payload);
  }

  private pushWorldEvent(partial: Partial<WorldEvent>): void {
    const event: WorldEvent = {
      id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      type: partial.type ?? 'system',
      day: this.currentTime.day,
      timeOfDay: this.currentTime.timeOfDayName,
      location: partial.location ?? '余杭镇',
      agentId: partial.agentId,
      agentName: partial.agentName,
      targetId: partial.targetId,
      targetName: partial.targetName,
      content: partial.content ?? '',
      metadata: partial.metadata,
      createdAt: new Date().toISOString(),
    };

    const payload: WSWorldEvent = {
      type: 'world:event',
      data: event,
    };

    this.io.emit('world:event', payload);
  }
}
