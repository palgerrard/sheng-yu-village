import { Router } from 'express';
import { getDb, parseJsonColumn } from '../db/database';
import { logger } from '../utils/logger';
import { getWorldEngine } from '../index';
import type { ApiResponse } from '@sheng-yu-village/shared';

const router = Router();

// ========== 获取世界状态 ==========
router.get('/state', (_req, res) => {
  try {
    const db = getDb();

    // 读取世界状态
    const stateRows = db.prepare('SELECT key, value FROM world_state').all() as Array<{ key: string; value: string }>;
    const stateMap = Object.fromEntries(stateRows.map(s => [s.key, s.value]));

    const agentCount = (db.prepare('SELECT COUNT(*) as count FROM agents').get() as { count: number }).count;

    const response: ApiResponse = {
      success: true,
      data: {
        time: {
          day: parseInt(stateMap.current_day ?? '1'),
          hour: parseInt(stateMap.current_hour ?? '6'),
          season: stateMap.season ?? 'spring',
          weather: stateMap.weather ?? 'sunny',
        },
        agentCount,
      },
    };
    res.json(response);
  } catch (error) {
    logger.error('获取世界状态失败', { error: (error as Error).message });
    res.status(500).json({ success: false, error: '获取世界状态失败' });
  }
});

// ========== 获取事件流 ==========
router.get('/events', (req, res) => {
  try {
    const db = getDb();

    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 100;
    const offset = (page - 1) * limit;
    const type = req.query.type as string;

    let query = 'SELECT * FROM actions WHERE 1=1';
    const params: unknown[] = [];

    if (type) {
      query += ' AND tool = ?';
      params.push(type);
    }

    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const rows = db.prepare(query).all(...params) as Array<Record<string, any>>;

    // 查一次 agent 名称映射
    const agentRows = db.prepare('SELECT id, name FROM agents').all() as Array<{ id: string; name: string }>;
    const agentNameMap = Object.fromEntries(agentRows.map(a => [a.id, a.name]));

    const events = rows.map((row) => {
      const parsedArgs = parseJsonColumn(row.args, {});
      const parsedResult = parseJsonColumn(row.result, {});
      const agentName = agentNameMap[row.agent_id] ?? row.agent_id;

      return {
        id: row.id,
        type: 'action',
        day: row.day,
        timeOfDay: row.time_of_day,
        location: row.location,
        agentId: row.agent_id,
        agentName,
        content: parsedResult.message ?? `${agentName} 使用了 ${row.tool}`,
        metadata: {
          tool: row.tool,
          args: parsedArgs,
          result: parsedResult,
          reasoning: row.reasoning,
        },
        createdAt: row.created_at,
      };
    });

    const response: ApiResponse = { success: true, data: { events, total: events.length } };
    res.json(response);
  } catch (error) {
    logger.error('获取事件流失败', { error: (error as Error).message });
    res.status(500).json({ success: false, error: '获取事件流失败' });
  }
});

// ========== 游戏速度控制 ==========
router.post('/speed', (req, res) => {
  try {
    const { speed } = req.body;
    if (![1, 2, 4].includes(speed)) {
      res.status(400).json({ success: false, error: '速度仅支持 1x, 2x, 4x' });
      return;
    }
    const engine = getWorldEngine();
    engine?.setSpeed(speed);
    res.json({ success: true, data: { speed } });
  } catch (error) {
    logger.error('设置速度失败', { error: (error as Error).message });
    res.status(500).json({ success: false, error: '设置速度失败' });
  }
});

// ========== 暂停/继续 ==========
router.post('/pause', (_req, res) => {
  try {
    const engine = getWorldEngine();
    engine?.pause();
    res.json({ success: true, data: { paused: true } });
  } catch (error) {
    res.status(500).json({ success: false, error: '暂停失败' });
  }
});

router.post('/resume', (_req, res) => {
  try {
    const engine = getWorldEngine();
    engine?.resume();
    res.json({ success: true, data: { paused: false } });
  } catch (error) {
    res.status(500).json({ success: false, error: '继续失败' });
  }
});

export const worldRoutes = router;
