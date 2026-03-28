import { Router } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { getDb, parseJsonColumn } from '../db/database';
import { AGENT_CONSTANTS } from '@sheng-yu-village/shared';
import { logger } from '../utils/logger';
import type { ApiResponse } from '@sheng-yu-village/shared';

const router = Router();

// ========== 获取所有 Agent ==========
router.get('/', (_req, res) => {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM agents ORDER BY type, name').all();
    const agents = (rows as Array<Record<string, any>>).map((row) => ({
      id: row.id,
      name: row.name,
      type: row.type,
      age: row.age,
      gender: row.gender,
      role: row.role,
      personality: row.personality,
      catchphrase: row.catchphrase,
      backstory: row.backstory,
      ownerId: row.owner_id,
      npcRole: row.npc_role,
      status: {
        health: row.health,
        energy: row.energy,
        mood: row.mood,
        hunger: row.hunger,
      },
      attributes: {
        strength: row.strength,
        intelligence: row.intelligence,
        charm: row.charm,
        combat: row.combat,
        luck: row.luck,
      },
      location: row.location,
      home: row.home,
      money: row.money,
      inventory: parseJsonColumn(row.inventory, []),
      skills: parseJsonColumn(row.skills, {}),
      reputation: row.reputation,
      relationships: {},
      memory: { shortTerm: [], longTerm: [], people: {} },
      shopId: row.shop_id,
      dayJoined: row.day_joined,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));

    const response: ApiResponse = { success: true, data: agents };
    res.json(response);
  } catch (error) {
    logger.error('获取 Agent 列表失败', { error: (error as Error).message });
    res.status(500).json({ success: false, error: '获取 Agent 列表失败' });
  }
});

// ========== 获取单个 Agent ==========
router.get('/:id', (req, res) => {
  try {
    const db = getDb();
    const row = db.prepare('SELECT * FROM agents WHERE id = ?').get(req.params.id) as Record<string, any> | undefined;
    if (!row) {
      res.status(404).json({ success: false, error: 'Agent 不存在' });
      return;
    }

    // 加载关系
    const relRows = db.prepare('SELECT * FROM relationships WHERE agent_id = ?').all(req.params.id) as Array<Record<string, any>>;
    const relationships: Record<string, any> = {};
    for (const rel of relRows) {
      relationships[rel.target_id] = {
        targetId: rel.target_id,
        trust: rel.trust,
        type: rel.type,
        impression: rel.impression,
        interactions: rel.interactions,
        lastInteraction: rel.last_interaction,
        debts: parseJsonColumn(rel.debts, []),
      };
    }

    // 加载记忆
    const memRows = db.prepare("SELECT * FROM memories WHERE agent_id = ? ORDER BY created_at DESC LIMIT 20").all(req.params.id) as Array<Record<string, any>>;
    const shortTerm = memRows.filter(m => m.type === 'short_term');
    const longTerm = memRows.filter(m => m.type === 'long_term');

    const agent = {
      id: row.id,
      name: row.name,
      type: row.type,
      age: row.age,
      gender: row.gender,
      role: row.role,
      personality: row.personality,
      catchphrase: row.catchphrase,
      backstory: row.backstory,
      ownerId: row.owner_id,
      npcRole: row.npc_role,
      status: {
        health: row.health,
        energy: row.energy,
        mood: row.mood,
        hunger: row.hunger,
      },
      attributes: {
        strength: row.strength,
        intelligence: row.intelligence,
        charm: row.charm,
        combat: row.combat,
        luck: row.luck,
      },
      location: row.location,
      home: row.home,
      money: row.money,
      inventory: parseJsonColumn(row.inventory, []),
      skills: parseJsonColumn(row.skills, {}),
      reputation: row.reputation,
      relationships,
      memory: {
        shortTerm: shortTerm,
        longTerm: longTerm,
        people: {},
      },
      shopId: row.shop_id,
      dayJoined: row.day_joined,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };

    const response: ApiResponse = { success: true, data: agent };
    res.json(response);
  } catch (error) {
    logger.error('获取 Agent 详情失败', { error: (error as Error).message, agentId: req.params.id });
    res.status(500).json({ success: false, error: '获取 Agent 详情失败' });
  }
});

// ========== 玩家 Agent 加入 ==========
const JoinSchema = z.object({
  name: z.string().min(1).max(20),
  personality: z.string().min(1).max(200),
  backstory: z.string().min(1).max(500),
  ownerId: z.string().min(1),
  customPrompt: z.string().optional(),
});

router.post('/join', (req, res) => {
  try {
    const db = getDb();

    const parsed = JoinSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: parsed.error.message });
      return;
    }

    const { name, personality, backstory, ownerId } = parsed.data;
    const agentId = `player_${uuidv4().replace(/-/g, '').substring(0, 8)}`;

    db.prepare(`
      INSERT INTO agents (id, name, type, age, gender, role, personality, backstory, owner_id, location, home, money, day_joined)
      VALUES (?, ?, 'player', 20, 'male', 'Traveler', ?, ?, ?, '茅屋区', '茅屋区', ?, 1)
    `).run(agentId, name, personality, backstory, ownerId, AGENT_CONSTANTS.initialPlayerMoney);

    const response: ApiResponse = {
      success: true,
      data: {
        agentId,
        home: '茅屋区',
        money: AGENT_CONSTANTS.initialPlayerMoney,
        welcomeMessage: '你来到了余杭镇盛渔村。一间小茅屋是你在新家的起点。',
      },
    };
    res.status(201).json(response);

    logger.info(`新玩家 Agent 加入`, { agentId, name, ownerId });
  } catch (error) {
    logger.error('玩家加入失败', { error: (error as Error).message });
    res.status(500).json({ success: false, error: '玩家加入失败' });
  }
});

// ========== 获取 Agent 记忆 ==========
router.get('/:id/memories', (req, res) => {
  try {
    const db = getDb();
    const type = (req.query.type as string) || 'short';
    const limit = parseInt(req.query.limit as string) || 20;

    const rows = db.prepare(
      'SELECT * FROM memories WHERE agent_id = ? AND type = ? ORDER BY created_at DESC LIMIT ?'
    ).all(req.params.id, type === 'long' ? 'long_term' : 'short_term', limit);

    const response: ApiResponse = { success: true, data: rows };
    res.json(response);
  } catch (error) {
    logger.error('获取记忆失败', { error: (error as Error).message, agentId: req.params.id });
    res.status(500).json({ success: false, error: '获取记忆失败' });
  }
});

// ========== 获取 Agent 对话记录 ==========
router.get('/:id/dialogues', (req, res) => {
  try {
    const db = getDb();
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = (page - 1) * limit;

    const rows = db.prepare(
      'SELECT * FROM dialogues WHERE speaker_id = ? OR listener_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?'
    ).all(req.params.id, req.params.id, limit, offset);

    const dialogues = (rows as Array<Record<string, any>>).map((row) => ({
      ...row,
      intent: parseJsonColumn(row.intent, { type: 'chat' }),
      whoElseHere: parseJsonColumn(row.who_else_here, []),
    }));

    const countRow = db.prepare(
      'SELECT COUNT(*) as total FROM dialogues WHERE speaker_id = ? OR listener_id = ?'
    ).get(req.params.id, req.params.id) as { total: number };

    const response: ApiResponse = {
      success: true,
      data: { dialogues, total: countRow?.total ?? 0 },
    };
    res.json(response);
  } catch (error) {
    logger.error('获取对话记录失败', { error: (error as Error).message, agentId: req.params.id });
    res.status(500).json({ success: false, error: '获取对话记录失败' });
  }
});

// ========== 获取 Agent 行为记录 ==========
router.get('/:id/actions', (req, res) => {
  try {
    const db = getDb();
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = (page - 1) * limit;

    const rows = db.prepare(
      'SELECT * FROM actions WHERE agent_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?'
    ).all(req.params.id, limit, offset);

    const actions = (rows as Array<Record<string, any>>).map((row) => ({
      ...row,
      args: parseJsonColumn(row.args, {}),
      result: parseJsonColumn(row.result, {}),
    }));

    const countRow = db.prepare(
      'SELECT COUNT(*) as total FROM actions WHERE agent_id = ?'
    ).get(req.params.id) as { total: number };

    const response: ApiResponse = {
      success: true,
      data: { actions, total: countRow?.total ?? 0 },
    };
    res.json(response);
  } catch (error) {
    logger.error('获取行为记录失败', { error: (error as Error).message, agentId: req.params.id });
    res.status(500).json({ success: false, error: '获取行为记录失败' });
  }
});

// ========== 获取 Agent 关系 ==========
router.get('/:id/relationships', (req, res) => {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM relationships WHERE agent_id = ?').all(req.params.id) as Array<Record<string, any>>;
    const relationships: Record<string, any> = {};
    for (const row of rows) {
      relationships[row.target_id] = {
        ...row,
        debts: parseJsonColumn(row.debts, []),
      };
    }

    const response: ApiResponse = { success: true, data: relationships };
    res.json(response);
  } catch (error) {
    logger.error('获取关系失败', { error: (error as Error).message, agentId: req.params.id });
    res.status(500).json({ success: false, error: '获取关系失败' });
  }
});

// ========== 下达主人指令 ==========
const DirectiveSchema = z.object({
  content: z.string().min(1).max(500),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  expireAfter: z.string().optional(),
});

router.post('/:id/directive', (req, res) => {
  try {
    const db = getDb();

    const parsed = DirectiveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: parsed.error.message });
      return;
    }

    const { content, priority } = parsed.data;
    const directiveId = `dir_${uuidv4().replace(/-/g, '').substring(0, 8)}`;

    // 检查 Agent 是否存在且为玩家类型
    const agent = db.prepare('SELECT type FROM agents WHERE id = ?').get(req.params.id) as { type: string } | undefined;
    if (!agent) {
      res.status(404).json({ success: false, error: 'Agent 不存在' });
      return;
    }
    if (agent.type !== 'player') {
      res.status(400).json({ success: false, error: '只有玩家 Agent 可以接收主人指令' });
      return;
    }

    db.prepare(`
      INSERT INTO directives (id, agent_id, content, priority, created_at)
      VALUES (?, ?, ?, ?, datetime('now'))
    `).run(directiveId, req.params.id, content, priority);

    const response: ApiResponse = {
      success: true,
      data: { directiveId, status: 'delivered', message: '指令已送达' },
    };
    res.json(response);

    logger.info(`主人指令已下达`, { agentId: req.params.id, directiveId, content: content.substring(0, 50) });
  } catch (error) {
    logger.error('下达指令失败', { error: (error as Error).message, agentId: req.params.id });
    res.status(500).json({ success: false, error: '下达指令失败' });
  }
});

// ========== 查看指令列表 ==========
router.get('/:id/directives', (req, res) => {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM directives WHERE agent_id = ? ORDER BY created_at DESC').all(req.params.id);
    const response: ApiResponse = { success: true, data: rows };
    res.json(response);
  } catch (error) {
    logger.error('获取指令列表失败', { error: (error as Error).message, agentId: req.params.id });
    res.status(500).json({ success: false, error: '获取指令列表失败' });
  }
});

// ========== 撤销指令 ==========
router.delete('/:id/directive/:directiveId', (req, res) => {
  try {
    const db = getDb();

    const result = db.prepare('DELETE FROM directives WHERE id = ? AND agent_id = ?').run(
      req.params.directiveId, req.params.id
    );

    if (result.changes === 0) {
      res.status(404).json({ success: false, error: '指令不存在' });
      return;
    }

    const response: ApiResponse = { success: true, message: '指令已撤销' };
    res.json(response);
  } catch (error) {
    logger.error('撤销指令失败', { error: (error as Error).message });
    res.status(500).json({ success: false, error: '撤销指令失败' });
  }
});

export const agentRoutes = router;
