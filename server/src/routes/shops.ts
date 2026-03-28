import { Router } from 'express';
import { getDb, parseJsonColumn } from '../db/database';
import { logger } from '../utils/logger';
import type { ApiResponse } from '@sheng-yu-village/shared';

const router = Router();

// ========== 获取所有店铺 ==========
router.get('/', (_req, res) => {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM shops').all();
    const shops = (rows as Array<Record<string, any>>).map((row) => ({
      ...row,
      inventory: parseJsonColumn(row.inventory, []),
      prices: parseJsonColumn(row.prices, {}),
      employees: parseJsonColumn(row.employees, []),
    }));

    const response: ApiResponse = { success: true, data: shops };
    res.json(response);
  } catch (error) {
    logger.error('获取店铺列表失败', { error: (error as Error).message });
    res.status(500).json({ success: false, error: '获取店铺列表失败' });
  }
});

// ========== 获取单个店铺 ==========
router.get('/:id', (req, res) => {
  try {
    const db = getDb();
    const row = db.prepare('SELECT * FROM shops WHERE id = ?').get(req.params.id) as Record<string, any> | undefined;
    if (!row) {
      res.status(404).json({ success: false, error: '店铺不存在' });
      return;
    }

    const shop = {
      ...row,
      inventory: parseJsonColumn(row.inventory, []),
      prices: parseJsonColumn(row.prices, {}),
      employees: parseJsonColumn(row.employees, []),
    };

    const response: ApiResponse = { success: true, data: shop };
    res.json(response);
  } catch (error) {
    logger.error('获取店铺详情失败', { error: (error as Error).message });
    res.status(500).json({ success: false, error: '获取店铺详情失败' });
  }
});

export const shopRoutes = router;
