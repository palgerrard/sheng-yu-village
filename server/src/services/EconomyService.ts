import { v4 as uuidv4 } from 'uuid';
import Database from 'better-sqlite3';
import type { Database as DatabaseType } from 'better-sqlite3';
import { BASE_PRICES } from '@sheng-yu-village/shared/constants';
import { parseJsonColumn, toJsonColumn, inTransaction, getDb } from '../db/database';
import { logger } from '../utils/logger';
import { Errors } from '../types/AgentError';
import type { ApiResponse } from '@sheng-yu-village/shared';

// In-memory supply/demand tracking for dynamic pricing
interface PriceState {
  supply: number;
  demand: number;
}

export interface TransactionRecord {
  id: string;
  buyerId: string;
  sellerId: string;
  item: string;
  quantity: number;
  price: number;
  createdAt: string;
}

/**
 * Service for the village economy — market prices, transactions, and debts.
 */
export class EconomyService {
  private prices: Map<string, PriceState> = new Map();

  constructor(private db: Database.Database = getDb()) {
    this.initPrices();
  }

  // ── Market Prices ────────────────────────────────────────────────

  private initPrices(): void {
    for (const [itemName, basePrice] of Object.entries(BASE_PRICES)) {
      this.prices.set(itemName, { supply: 10, demand: 10 });
    }
    logger.info(`[EconomyService] Initialized ${this.prices.size} market prices`);
  }

  getMarketPrices(): Record<string, number> {
    const result: Record<string, number> = {};
    for (const [itemName, state] of this.prices) {
      result[itemName] = this.calculatePrice(itemName, state);
    }
    return result;
  }

  getPrice(itemName: string): number {
    const state = this.prices.get(itemName);
    if (!state) {
      // Unknown item: use base price if available, otherwise 0
      return BASE_PRICES[itemName] ?? 0;
    }
    return this.calculatePrice(itemName, state);
  }

  updatePrice(itemName: string, supply: number, demand: number): void {
    const current = this.prices.get(itemName) ?? { supply: 10, demand: 10 };
    this.prices.set(itemName, { supply, demand });
  }

  /**
   * Called every game-day to add some random fluctuation.
   * Supply and demand drift toward 10 (equilibrium).
   */
  dailyPriceUpdate(): void {
    for (const [itemName, state] of this.prices) {
      // Mean-revert toward 10
      state.supply = Math.max(1, Math.round(state.supply + (10 - state.supply) * 0.2 + (Math.random() - 0.5) * 4));
      state.demand = Math.max(1, Math.round(state.demand + (10 - state.demand) * 0.2 + (Math.random() - 0.5) * 4));
    }
  }

  private calculatePrice(itemName: string, state: PriceState): number {
    const basePrice = BASE_PRICES[itemName] ?? 100;
    // Simple supply/demand formula:
    // price = basePrice * (demand / supply) clamped to [0.3, 3.0]
    const ratio = Math.max(0.3, Math.min(3.0, state.demand / state.supply));
    return Math.round(basePrice * ratio);
  }

  // ── Transactions ─────────────────────────────────────────────────

  executeTransaction(
    buyerId: string,
    sellerId: string,
    item: string,
    quantity: number,
    price: number,
  ): ApiResponse<any> {
    const totalCost = price * quantity;

    return inTransaction((db) => {
      // Check buyer balance
      const buyer = db.prepare('SELECT money, inventory FROM agents WHERE id = ?').get(buyerId) as any;
      if (!buyer) throw Errors.agentNotFound(buyerId);
      if (buyer.money < totalCost) {
        throw Errors.insufficientFunds(buyerId, totalCost, buyer.money);
      }

      // Check seller exists
      const seller = db.prepare('SELECT money, inventory FROM agents WHERE id = ?').get(sellerId) as any;
      if (!seller) throw Errors.agentNotFound(sellerId);

      // Update buyer: deduct money, add item to inventory
      const buyerInventory: Array<{ name: string; quantity: number }> =
        parseJsonColumn(buyer.inventory, []);
      const existingIdx = buyerInventory.findIndex((i) => i.name === item);
      if (existingIdx >= 0) {
        buyerInventory[existingIdx].quantity += quantity;
      } else {
        buyerInventory.push({ name: item, quantity });
      }

      db.prepare('UPDATE agents SET money = money - ?, inventory = ? WHERE id = ?')
        .run(totalCost, toJsonColumn(buyerInventory), buyerId);

      // Update seller: add money, remove item from inventory
      const sellerInventory: Array<{ name: string; quantity: number }> =
        parseJsonColumn(seller.inventory, []);
      const sellerItemIdx = sellerInventory.findIndex((i) => i.name === item);
      if (sellerItemIdx >= 0) {
        sellerInventory[sellerItemIdx].quantity -= quantity;
        if (sellerInventory[sellerItemIdx].quantity <= 0) {
          sellerInventory.splice(sellerItemIdx, 1);
        }
      }
      db.prepare('UPDATE agents SET money = money + ?, inventory = ? WHERE id = ?')
        .run(totalCost, toJsonColumn(sellerInventory), sellerId);

      // Update supply/demand
      const priceState = this.prices.get(item);
      if (priceState) {
        priceState.supply -= quantity;
        priceState.demand += 1; // transaction indicates demand
      }

      logger.info(
        `[EconomyService] Transaction: ${buyerId} bought ${quantity}x ${item} from ${sellerId} for ${totalCost}`,
      );

      return {
        success: true,
        message: `${quantity}x ${item} purchased for ${totalCost} 文`,
        data: {
          buyerId,
          sellerId,
          item,
          quantity,
          unitPrice: price,
          totalCost,
        },
      };
    });
  }

  // ── Debts ────────────────────────────────────────────────────────

  lendMoney(lenderId: string, borrowerId: string, amount: number, reason: string): void {
    inTransaction((db) => {
      const lender = db.prepare('SELECT money FROM agents WHERE id = ?').get(lenderId) as any;
      if (!lender) throw Errors.agentNotFound(lenderId);
      if (lender.money < amount) throw Errors.insufficientFunds(lenderId, amount, lender.money);

      const borrower = db.prepare('SELECT money FROM agents WHERE id = ?').get(borrowerId) as any;
      if (!borrower) throw Errors.agentNotFound(borrowerId);

      // Transfer money
      db.prepare('UPDATE agents SET money = money - ? WHERE id = ?').run(amount, lenderId);
      db.prepare('UPDATE agents SET money = money + ? WHERE id = ?').run(amount, borrowerId);

      // Add debt to lender's relationship with borrower
      this.addDebtRecord(db, lenderId, borrowerId, amount, reason);

      // Also mirror on borrower's relationship
      this.addDebtRecord(db, borrowerId, lenderId, amount, reason);

      logger.info(`[EconomyService] ${lenderId} lent ${amount} 文 to ${borrowerId}: ${reason}`);
    });
  }

  repayDebt(debtorId: string, creditorId: string): void {
    inTransaction((db) => {
      // Get the debt record from debtor's perspective
      const rel = db.prepare(`
        SELECT debts FROM relationships WHERE agent_id = ? AND target_id = ?
      `).get(debtorId, creditorId) as any;

      if (!rel) throw Errors.agentNotFound(debtorId);

      const debts: Array<{ creditorId: string; debtorId: string; amount: number; reason: string; createdAt: string }> =
        parseJsonColumn(rel.debts, []);

      // Find the debt owed to creditorId
      const debtIdx = debts.findIndex((d) => d.creditorId === creditorId);
      if (debtIdx < 0) {
        throw new Error(`No debt found from ${debtorId} to ${creditorId}`);
      }

      const debt = debts[debtIdx];

      // Check debtor balance
      const debtor = db.prepare('SELECT money FROM agents WHERE id = ?').get(debtorId) as any;
      if (!debtor) throw Errors.agentNotFound(debtorId);
      if (debtor.money < debt.amount) {
        throw Errors.insufficientFunds(debtorId, debt.amount, debtor.money);
      }

      // Transfer money
      db.prepare('UPDATE agents SET money = money - ? WHERE id = ?').run(debt.amount, debtorId);
      db.prepare('UPDATE agents SET money = money + ? WHERE id = ?').run(debt.amount, creditorId);

      // Remove debt from debtor's relationship
      debts.splice(debtIdx, 1);
      db.prepare('UPDATE relationships SET debts = ? WHERE agent_id = ? AND target_id = ?')
        .run(toJsonColumn(debts), debtorId, creditorId);

      // Remove debt from creditor's relationship
      const creditorRel = db.prepare(`
        SELECT debts FROM relationships WHERE agent_id = ? AND target_id = ?
      `).get(creditorId, debtorId) as any;

      if (creditorRel) {
        const creditorDebts: typeof debts = parseJsonColumn(creditorRel.debts, []);
        const cDebtIdx = creditorDebts.findIndex((d) => d.debtorId === debtorId);
        if (cDebtIdx >= 0) {
          creditorDebts.splice(cDebtIdx, 1);
          db.prepare('UPDATE relationships SET debts = ? WHERE agent_id = ? AND target_id = ?')
            .run(toJsonColumn(creditorDebts), creditorId, debtorId);
        }
      }

      logger.info(`[EconomyService] ${debtorId} repaid ${debt.amount} 文 to ${creditorId}`);
    });
  }

  getDebts(agentId: string): any {
    const rows = this.db.prepare(`
      SELECT r.target_id, r.debts, a.name
      FROM relationships r
      JOIN agents a ON a.id = r.target_id
      WHERE r.agent_id = ?
    `).all(agentId) as any[];

    const debts: Array<{ creditorId: string; debtorId: string; amount: number; reason: string; createdAt: string; creditorName?: string }> = [];

    for (const row of rows) {
      const relDebts: typeof debts = parseJsonColumn(row.debts, []);
      for (const debt of relDebts) {
        debts.push({ ...debt, creditorName: row.name });
      }
    }

    return {
      agentId,
      debts,
      totalOwed: debts.reduce((sum, d) => sum + d.amount, 0),
    };
  }

  // ── Private helpers ──────────────────────────────────────────────

  private addDebtRecord(
    db: Database.Database,
    agentId: string,
    targetId: string,
    amount: number,
    reason: string,
  ): void {
    // Upsert the relationship row
    const existing = db.prepare(`
      SELECT debts FROM relationships WHERE agent_id = ? AND target_id = ?
    `).get(agentId, targetId) as any;

    const debts: Array<{ creditorId: string; debtorId: string; amount: number; reason: string; createdAt: string }> =
      existing ? parseJsonColumn(existing.debts, []) : [];

    debts.push({
      creditorId: targetId,
      debtorId: agentId,
      amount,
      reason,
      createdAt: new Date().toISOString(),
    });

    db.prepare(`
      INSERT INTO relationships (agent_id, target_id, debts, interactions, last_interaction)
      VALUES (?, ?, ?, 1, datetime('now'))
      ON CONFLICT(agent_id, target_id) DO UPDATE SET
        debts = excluded.debts,
        interactions = interactions + 1,
        last_interaction = datetime('now')
    `).run(agentId, targetId, toJsonColumn(debts));
  }
}
