import { v4 as uuidv4 } from 'uuid';
import type { Database } from 'better-sqlite3';
import type { OwnerDirective } from '@sheng-yu-village/shared';
import { getDb } from '../db/database';
import { logger } from '../utils/logger';
import { Errors } from '../types/AgentError';

/**
 * Service for managing owner (player) directives sent to agents.
 */
export class DirectiveService {
  constructor(private db: Database = getDb()) {}

  addDirective(
    agentId: string,
    content: string,
    priority: 'low' | 'medium' | 'high',
    expireAfter?: string,
  ): OwnerDirective {
    const id = uuidv4();

    // Validate agent exists
    const agent = this.db.prepare('SELECT id FROM agents WHERE id = ?').get(agentId);
    if (!agent) throw Errors.agentNotFound(agentId);

    this.db.prepare(`
      INSERT INTO directives (id, agent_id, content, priority, expire_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, agentId, content, priority, expireAfter ?? null);

    logger.info(`[DirectiveService] Directive added for ${agentId}: "${content}" (priority: ${priority})`);

    return {
      id,
      agentId,
      content,
      priority,
      expireAt: expireAfter,
      createdAt: new Date().toISOString(),
    };
  }

  getDirectives(agentId: string): OwnerDirective[] {
    const rows = this.db.prepare(`
      SELECT * FROM directives
      WHERE agent_id = ?
      ORDER BY
        CASE priority
          WHEN 'high' THEN 1
          WHEN 'medium' THEN 2
          WHEN 'low' THEN 3
        END,
        created_at DESC
    `).all(agentId) as any[];

    return rows.map(this.rowToDirective);
  }

  getActiveDirective(agentId: string): OwnerDirective | undefined {
    const now = new Date().toISOString();

    const row = this.db.prepare(`
      SELECT * FROM directives
      WHERE agent_id = ?
        AND agent_accepted IS NULL
        AND (expire_at IS NULL OR expire_at > ?)
      ORDER BY
        CASE priority
          WHEN 'high' THEN 1
          WHEN 'medium' THEN 2
          WHEN 'low' THEN 3
        END,
        created_at ASC
      LIMIT 1
    `).get(agentId, now) as any;

    return row ? this.rowToDirective(row) : undefined;
  }

  respondToDirective(
    directiveId: string,
    accepted: boolean,
    reasoning: string,
  ): void {
    const row = this.db.prepare('SELECT * FROM directives WHERE id = ?').get(directiveId) as any;
    if (!row) throw Errors.directiveNotFound(directiveId);

    this.db.prepare(`
      UPDATE directives
      SET agent_accepted = ?, agent_reasoning = ?, responded_at = datetime('now')
      WHERE id = ?
    `).run(accepted ? 1 : 0, reasoning, directiveId);

    logger.info(
      `[DirectiveService] Agent ${row.agent_id} ${accepted ? 'accepted' : 'rejected'} directive ${directiveId}: ${reasoning}`,
    );
  }

  deleteDirective(directiveId: string): void {
    const row = this.db.prepare('SELECT * FROM directives WHERE id = ?').get(directiveId) as any;
    if (!row) throw Errors.directiveNotFound(directiveId);

    this.db.prepare('DELETE FROM directives WHERE id = ?').run(directiveId);
    logger.info(`[DirectiveService] Directive ${directiveId} deleted`);
  }

  expireDirectives(): number {
    const now = new Date().toISOString();

    const result = this.db.prepare(`
      DELETE FROM directives
      WHERE expire_at IS NOT NULL AND expire_at <= ?
        AND agent_accepted IS NULL
    `).run(now);

    const count = result.changes;
    if (count > 0) {
      logger.info(`[DirectiveService] Expired ${count} directives`);
    }
    return count;
  }

  // ── Helpers ──────────────────────────────────────────────────────

  private rowToDirective(row: any): OwnerDirective {
    const directive: OwnerDirective = {
      id: row.id,
      agentId: row.agent_id,
      content: row.content,
      priority: row.priority,
      expireAt: row.expire_at,
      createdAt: row.created_at,
    };

    if (row.agent_accepted !== null) {
      directive.agentResponse = {
        accepted: row.agent_accepted === 1,
        reasoning: row.agent_reasoning ?? '',
        respondedAt: row.responded_at ?? '',
      };
    }

    return directive;
  }
}
