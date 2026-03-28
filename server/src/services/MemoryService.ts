import { v4 as uuidv4 } from 'uuid';
import type { Database } from 'better-sqlite3';
import type { MemoryEntry, PersonImpression } from '@sheng-yu-village/shared';
import { parseJsonColumn, toJsonColumn, inTransaction, getDb } from '../db/database';
import { logger } from '../utils/logger';
import { AGENT_CONSTANTS } from '@sheng-yu-village/shared/constants';

/**
 * Service for managing agent memories — short-term, long-term,
 * and person impressions.
 */
export class MemoryService {
  constructor(private db: Database = getDb()) {}

  // ── Short-Term Memory ────────────────────────────────────────────

  addShortTerm(agentId: string, entry: Omit<MemoryEntry, 'id'>): void {
    const id = uuidv4();
    this.db.prepare(`
      INSERT INTO memories (id, agent_id, type, day, time_of_day, location, what_happened, who_involved, emotion, importance)
      VALUES (?, ?, 'short_term', ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      agentId,
      entry.day,
      entry.timeOfDay,
      entry.location,
      entry.whatHappened,
      toJsonColumn(entry.whoInvolved),
      entry.emotion,
      entry.importance,
    );

    logger.debug(`[MemoryService] Added short-term memory for ${agentId}: ${entry.whatHappened}`);

    // Auto-prune if over limit
    this.pruneShortTerm(agentId);
  }

  getShortTerm(agentId: string, limit: number = 20): MemoryEntry[] {
    const rows = this.db.prepare(`
      SELECT * FROM memories
      WHERE agent_id = ? AND type = 'short_term'
      ORDER BY created_at DESC
      LIMIT ?
    `).all(agentId, limit) as any[];

    return rows.map(this.rowToMemoryEntry);
  }

  // ── Long-Term Memory ─────────────────────────────────────────────

  promoteToLongTerm(agentId: string, memoryId: string): void {
    const existing = this.db.prepare(`
      SELECT * FROM memories WHERE id = ? AND agent_id = ? AND type = 'short_term'
    `).get(memoryId, agentId);

    if (!existing) {
      logger.warn(`[MemoryService] Cannot promote ${memoryId}: not found or already long-term`);
      return;
    }

    this.db.prepare(`
      UPDATE memories SET type = 'long_term' WHERE id = ?
    `).run(memoryId);

    logger.debug(`[MemoryService] Promoted memory ${memoryId} to long-term for ${agentId}`);
  }

  getLongTerm(agentId: string, limit: number = 50): MemoryEntry[] {
    const rows = this.db.prepare(`
      SELECT * FROM memories
      WHERE agent_id = ? AND type = 'long_term'
      ORDER BY importance DESC, created_at DESC
      LIMIT ?
    `).all(agentId, limit) as any[];

    return rows.map(this.rowToMemoryEntry);
  }

  // ── Relevant Memory (keyword-based search) ───────────────────────

  getRelevant(agentId: string, context: string, limit: number = 10): MemoryEntry[] {
    // Extract Chinese characters and simple keywords from context
    const keywords = context
      .replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2);

    if (keywords.length === 0) {
      return [];
    }

    // Build OR-based LIKE conditions for each keyword
    const conditions = keywords.map(() => `what_happened LIKE ?`).join(' OR ');
    const params = keywords.map((kw) => `%${kw}%`);

    const rows = this.db.prepare(`
      SELECT * FROM memories
      WHERE agent_id = ? AND (${conditions})
      ORDER BY importance DESC, created_at DESC
      LIMIT ?
    `).all(agentId, ...params, limit) as any[];

    return rows.map(this.rowToMemoryEntry);
  }

  // ── Person Impressions (stored in relationships table) ───────────

  updatePersonImpression(
    agentId: string,
    targetId: string,
    update: Partial<PersonImpression>,
  ): void {
    const existing = this.db.prepare(`
      SELECT * FROM relationships WHERE agent_id = ? AND target_id = ?
    `).get(agentId, targetId) as any;

    if (!existing) {
      // Create a new relationship entry
      this.db.prepare(`
        INSERT INTO relationships (agent_id, target_id, trust, impression, interactions, last_interaction)
        VALUES (?, ?, ?, ?, ?, datetime('now'))
      `).run(
        agentId,
        targetId,
        update.trustLevel ?? 0,
        update.notes ?? '',
        update.interactions ?? 0,
      );
    } else {
      // Merge update into existing fields
      const newTrust = update.trustLevel ?? existing.trust ?? 0;
      const newImpression = update.notes ?? existing.impression ?? '';
      const newInteractions = (existing.interactions ?? 0) + (update.interactions ?? 0);

      this.db.prepare(`
        UPDATE relationships
        SET trust = ?, impression = ?, interactions = ?, last_interaction = datetime('now')
        WHERE agent_id = ? AND target_id = ?
      `).run(newTrust, newImpression, newInteractions, agentId, targetId);
    }

    logger.debug(`[MemoryService] Updated impression for ${agentId} → ${targetId}`);
  }

  getPersonImpression(agentId: string, targetId: string): PersonImpression | null {
    const row = this.db.prepare(`
      SELECT r.*, a.name
      FROM relationships r
      JOIN agents a ON a.id = r.target_id
      WHERE r.agent_id = ? AND r.target_id = ?
    `).get(agentId, targetId) as any;

    if (!row) return null;

    return {
      name: row.name,
      firstMet: row.last_interaction,   // approximate
      lastSeen: row.last_interaction,
      interactions: row.interactions ?? 0,
      trustLevel: row.trust ?? 0,
      notes: row.impression ?? '',
    };
  }

  getAllImpressions(agentId: string): Record<string, PersonImpression> {
    const rows = this.db.prepare(`
      SELECT r.*, a.name
      FROM relationships r
      JOIN agents a ON a.id = r.target_id
      WHERE r.agent_id = ?
    `).all(agentId) as any[];

    const result: Record<string, PersonImpression> = {};
    for (const row of rows) {
      result[row.target_id] = {
        name: row.name,
        firstMet: row.last_interaction,
        lastSeen: row.last_interaction,
        interactions: row.interactions ?? 0,
        trustLevel: row.trust ?? 0,
        notes: row.impression ?? '',
      };
    }
    return result;
  }

  // ── Pruning ──────────────────────────────────────────────────────

  /**
   * When short-term memory exceeds `maxShortTermMemory` (default 20),
   * delete the oldest entries.
   */
  pruneShortTerm(agentId: string): void {
    const maxShort = AGENT_CONSTANTS.maxShortTermMemory;

    const { count } = this.db.prepare(`
      SELECT COUNT(*) as count FROM memories WHERE agent_id = ? AND type = 'short_term'
    `).get(agentId) as { count: number };

    if (count <= maxShort) return;

    const excess = count - maxShort;
    this.db.prepare(`
      DELETE FROM memories
      WHERE id IN (
        SELECT id FROM memories
        WHERE agent_id = ? AND type = 'short_term'
        ORDER BY created_at ASC
        LIMIT ?
      )
    `).run(agentId, excess);

    logger.debug(`[MemoryService] Pruned ${excess} short-term memories for ${agentId}`);
  }

  // ── Helpers ──────────────────────────────────────────────────────

  private rowToMemoryEntry(row: any): MemoryEntry {
    return {
      id: row.id,
      day: row.day,
      timeOfDay: row.time_of_day,
      location: row.location,
      whatHappened: row.what_happened,
      whoInvolved: parseJsonColumn<string[]>(row.who_involved, []),
      emotion: row.emotion,
      importance: row.importance,
    };
  }
}
