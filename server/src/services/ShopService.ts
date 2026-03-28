import { v4 as uuidv4 } from 'uuid';
import type { Database } from 'better-sqlite3';
import type { Shop, ShopType, ToolResult } from '@sheng-yu-village/shared';
import { SHOP_COSTS } from '@sheng-yu-village/shared/constants';
import { parseJsonColumn, toJsonColumn, inTransaction, getDb } from '../db/database';
import { logger } from '../utils/logger';
import { Errors } from '../types/AgentError';

export interface ShopApplication {
  approved: boolean;
  reason: string;
}

/**
 * Service for shop management — applications, operations, and bankruptcy.
 *
 * Note: The `applyForShop` method calls an LLM for 李大娘's approval.
 * For now, we accept an optional `llmClient` parameter but fall back to
 * a simple auto-approval logic when no LLM client is provided.
 */
export class ShopService {
  constructor(private db: Database = getDb()) {}

  // ── Apply for Shop ───────────────────────────────────────────────

  async applyForShop(
    agentId: string,
    type: ShopType,
    name: string,
    location: string,
  ): Promise<ShopApplication> {
    const cost = SHOP_COSTS[type];

    return inTransaction((db) => {
      // 1. Check agent exists
      const agent = db.prepare('SELECT * FROM agents WHERE id = ?').get(agentId) as any;
      if (!agent) throw Errors.agentNotFound(agentId);

      // 2. Check no existing shop
      if (agent.shop_id) {
        return { approved: false, reason: `${agent.name} 已经拥有一家店铺，不能重复申请。` };
      }

      // 3. Check sufficient funds
      if (agent.money < cost) {
        return {
          approved: false,
          reason: `资金不足。开${this.typeLabel(type)}需要 ${cost} 文，当前只有 ${agent.money} 文。`,
        };
      }

      // 4. Check location has capacity (simplified: max 3 shops per location)
      const locationShops = db.prepare('SELECT COUNT(*) as cnt FROM shops WHERE location = ? AND status != ?')
        .get(location, 'bankrupt') as { cnt: number };
      if (locationShops.cnt >= 3) {
        return { approved: false, reason: `${location} 的店铺已经满了（最多3家）。` };
      }

      // 5. NPC Inn/Clinic types cannot be applied for by players
      if (type === 'inn' || type === 'clinic') {
        return { approved: false, reason: '客栈和诊所由村中 NPC 经营，不接受申请。' };
      }

      // 6. Auto-approval (simplified — LLM approval will be added by llm-agent)
      //    李大娘的简化审批逻辑：
      //    - 资金 >= 费用 * 1.2 → 通过
      //    - 资金 >= 费用 → 条件性通过
      //    - 否则 → 拒绝
      let approved = false;
      let reason = '';

      if (agent.money >= cost * 1.2) {
        approved = true;
        reason = `李大娘："嗯，${agent.name} 要开${this.typeLabel(type)}？看起来准备充分，准了！"`
      } else if (agent.money >= cost) {
        approved = true;
        reason = `李大娘："${agent.name}，你手头的钱刚够开${this.typeLabel(type)}，可要省着点花啊！"`
      }

      if (!approved) {
        return { approved: false, reason: `资金不足。开${this.typeLabel(type)}需要 ${cost} 文。` };
      }

      // 7. Create shop
      const shopId = uuidv4();
      db.prepare(`
        INSERT INTO shops (id, name, type, owner_id, location, inventory, prices, status)
        VALUES (?, ?, ?, ?, ?, '[]', '{}', 'open')
      `).run(shopId, name, type, agentId, location);

      // 8. Deduct money and link shop to agent
      db.prepare('UPDATE agents SET money = money - ?, shop_id = ? WHERE id = ?')
        .run(cost, shopId, agentId);

      logger.info(`[ShopService] Shop created: ${name} (${type}) at ${location} by ${agent.name}`);

      return {
        approved: true,
        reason,
      };
    });
  }

  // ── Run Shop Operations ──────────────────────────────────────────

  async runShop(agentId: string, action: string, args?: Record<string, any>): Promise<ToolResult> {
    const agent = this.db.prepare('SELECT * FROM agents WHERE id = ?').get(agentId) as any;
    if (!agent) throw Errors.agentNotFound(agentId);
    if (!agent.shop_id) {
      return { success: false, message: '你还没有店铺。' };
    }

    const shop = this.getShopRow(agent.shop_id);
    if (!shop) {
      return { success: false, message: '店铺数据异常。' };
    }

    if (shop.status === 'bankrupt') {
      return { success: false, message: '你的店铺已经倒闭了。' };
    }

    switch (action) {
      case 'open':
        return this.openShop(shop, agent);
      case 'close':
        return this.closeShop(shop, agent);
      case 'stock':
        return this.stockShop(shop, agent, args);
      case 'set_price':
        return this.setPrice(shop, agent, args);
      case 'hire':
        return this.hireEmployee(shop, agent, args);
      case 'fire':
        return this.fireEmployee(shop, agent, args);
      default:
        return { success: false, message: `未知操作: ${action}` };
    }
  }

  // ── Queries ──────────────────────────────────────────────────────

  async getShop(shopId: string): Promise<Shop | undefined> {
    const row = this.getShopRow(shopId);
    if (!row) return undefined;
    return this.rowToShop(row);
  }

  async getAllShops(): Promise<Shop[]> {
    const rows = this.db.prepare(`
      SELECT s.*, a.name as owner_name
      FROM shops s
      JOIN agents a ON a.id = s.owner_id
      WHERE s.status != 'bankrupt'
      ORDER BY s.created_at DESC
    `).all() as any[];

    return rows.map((r) => this.rowToShop(r));
  }

  async getShopsByLocation(location: string): Promise<Shop[]> {
    const rows = this.db.prepare(`
      SELECT s.*, a.name as owner_name
      FROM shops s
      JOIN agents a ON a.id = s.owner_id
      WHERE s.location = ? AND s.status != 'bankrupt'
    `).all(location) as any[];

    return rows.map((r) => this.rowToShop(r));
  }

  // ── Bankruptcy Check ─────────────────────────────────────────────

  async checkBankruptcy(): Promise<string[]> {
    const bankruptShops: string[] = [];

    const rows = this.db.prepare(`
      SELECT s.id, s.name, s.owner_id, a.money, s.daily_revenue, s.status
      FROM shops s
      JOIN agents a ON a.id = s.owner_id
      WHERE s.status != 'bankrupt'
    `).all() as any[];

    for (const shop of rows) {
      // Simplified: if money < 500 and shop is closed, mark as bankrupt
      if (shop.money < 500 && shop.status === 'closed') {
        this.db.prepare("UPDATE shops SET status = 'bankrupt' WHERE id = ?").run(shop.id);
        this.db.prepare('UPDATE agents SET shop_id = NULL WHERE id = ?').run(shop.owner_id);
        bankruptShops.push(shop.id);
        logger.info(`[ShopService] Shop "${shop.name}" (${shop.id}) has gone bankrupt`);
      }
    }

    return bankruptShops;
  }

  // ── Shop Operation Implementations ───────────────────────────────

  private openShop(shop: any, agent: any): ToolResult {
    if (shop.status === 'open') {
      return { success: false, message: '店铺已经是营业状态。' };
    }

    this.db.prepare("UPDATE shops SET status = 'open' WHERE id = ?").run(shop.id);
    return { success: true, message: `${shop.name} 开始营业了。` };
  }

  private closeShop(shop: any, agent: any): ToolResult {
    if (shop.status === 'closed') {
      return { success: false, message: '店铺已经打烊了。' };
    }

    this.db.prepare("UPDATE shops SET status = 'closed' WHERE id = ?").run(shop.id);
    return { success: true, message: `${shop.name} 已打烊。` };
  }

  private stockShop(shop: any, agent: any, args?: Record<string, any>): ToolResult {
    if (!args?.itemName || !args?.quantity || !args?.costPrice) {
      return { success: false, message: '缺少参数：需要 itemName, quantity, costPrice' };
    }

    const inventory: Array<{ itemName: string; quantity: number; costPrice: number }> =
      parseJsonColumn(shop.inventory, []);

    const existing = inventory.find((i) => i.itemName === args.itemName);
    if (existing) {
      existing.quantity += args.quantity;
      existing.costPrice = args.costPrice;
    } else {
      inventory.push({
        itemName: args.itemName,
        quantity: args.quantity,
        costPrice: args.costPrice,
      });
    }

    this.db.prepare('UPDATE shops SET inventory = ? WHERE id = ?')
      .run(toJsonColumn(inventory), shop.id);

    return {
      success: true,
      message: `已进货 ${args.quantity} 份 ${args.itemName}`,
      data: { inventory },
    };
  }

  private setPrice(shop: any, agent: any, args?: Record<string, any>): ToolResult {
    if (!args?.itemName || args?.price === undefined) {
      return { success: false, message: '缺少参数：需要 itemName, price' };
    }

    const prices: Record<string, number> = parseJsonColumn(shop.prices, {});
    prices[args.itemName] = args.price;

    this.db.prepare('UPDATE shops SET prices = ? WHERE id = ?')
      .run(toJsonColumn(prices), shop.id);

    return {
      success: true,
      message: `${args.itemName} 的售价已设为 ${args.price} 文`,
      data: { prices },
    };
  }

  private hireEmployee(shop: any, agent: any, args?: Record<string, any>): ToolResult {
    if (!args?.employeeId) {
      return { success: false, message: '缺少参数：需要 employeeId' };
    }

    const employees: string[] = parseJsonColumn(shop.employees, []);
    if (employees.includes(args.employeeId)) {
      return { success: false, message: '该员工已经在店铺工作了。' };
    }

    // Check employee exists
    const emp = this.db.prepare('SELECT name FROM agents WHERE id = ?').get(args.employeeId) as any;
    if (!emp) {
      return { success: false, message: '找不到该员工。' };
    }

    employees.push(args.employeeId);
    this.db.prepare('UPDATE shops SET employees = ? WHERE id = ?')
      .run(toJsonColumn(employees), shop.id);

    return { success: true, message: `已雇佣 ${emp.name}` };
  }

  private fireEmployee(shop: any, agent: any, args?: Record<string, any>): ToolResult {
    if (!args?.employeeId) {
      return { success: false, message: '缺少参数：需要 employeeId' };
    }

    const employees: string[] = parseJsonColumn(shop.employees, []);
    const idx = employees.indexOf(args.employeeId);
    if (idx < 0) {
      return { success: false, message: '该员工不在店铺工作。' };
    }

    employees.splice(idx, 1);
    this.db.prepare('UPDATE shops SET employees = ? WHERE id = ?')
      .run(toJsonColumn(employees), shop.id);

    return { success: true, message: '已解雇员工。' };
  }

  // ── Helpers ──────────────────────────────────────────────────────

  private getShopRow(shopId: string): any {
    return this.db.prepare(`
      SELECT s.*, a.name as owner_name
      FROM shops s
      JOIN agents a ON a.id = s.owner_id
      WHERE s.id = ?
    `).get(shopId) as any;
  }

  private rowToShop(row: any): Shop {
    return {
      id: row.id,
      name: row.name,
      type: row.type as ShopType,
      ownerId: row.owner_id,
      ownerName: row.owner_name,
      location: row.location,
      inventory: parseJsonColumn(row.inventory, []),
      prices: parseJsonColumn(row.prices, {}),
      reputation: row.reputation,
      dailyRevenue: row.daily_revenue,
      employees: parseJsonColumn(row.employees, []),
      status: row.status,
      createdAt: row.created_at,
    };
  }

  private typeLabel(type: ShopType): string {
    const labels: Record<ShopType, string> = {
      grocery: '杂货铺',
      restaurant: '酒楼',
      pharmacy: '药铺',
      tailor: '裁缝铺',
      blacksmith: '铁匠铺',
      gambling: '赌坊',
      inn: '客栈',
      clinic: '诊所',
    };
    return labels[type] ?? type;
  }
}
