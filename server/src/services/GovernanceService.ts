import type { Database } from 'better-sqlite3';
import { getDb } from '../db/database';
import { logger } from '../utils/logger';
import { Errors } from '../types/AgentError';

export interface ReportResult {
  handled: boolean;
  message: string;
  reputationChange: number;
  newReputation: number;
  needAttention: boolean;
}

/**
 * Simplified governance service.
 * Handles reports by recording them, reducing reputation of the target,
 * and flagging extremely low-reputation agents for attention.
 */
export class GovernanceService {
  constructor(private db: Database = getDb()) {}

  handleReport(reporterId: string, targetId: string, reason: string): ReportResult {
    // 1. Validate both agents exist
    const reporter = this.db.prepare('SELECT id, name FROM agents WHERE id = ?').get(reporterId) as any;
    if (!reporter) throw Errors.agentNotFound(reporterId);

    const target = this.db.prepare('SELECT id, name, reputation FROM agents WHERE id = ?').get(targetId) as any;
    if (!target) throw Errors.agentNotFound(targetId);

    // 2. Reduce target reputation by 10 (minimum -100)
    const reputationPenalty = 10;
    const newReputation = Math.max(-100, (target.reputation ?? 0) - reputationPenalty);

    this.db.prepare('UPDATE agents SET reputation = ?, updated_at = datetime(\'now\') WHERE id = ?')
      .run(newReputation, targetId);

    // 3. Log the report as an action for the reporter
    this.db.prepare(`
      INSERT INTO actions (id, agent_id, tool, args, reasoning, day, time_of_day, location, created_at)
      VALUES (lower(hex(randomblob(16))), ?, 'report', ?, ?, 
        (SELECT COALESCE((SELECT value FROM world_state WHERE key = 'current_day'), '1')),
        (SELECT COALESCE((SELECT value FROM world_state WHERE key = 'current_hour'), '6')),
        ?, datetime('now'))
    `).run(
      reporterId,
      JSON.stringify({ targetId, targetName: target.name, reason }),
      reason,
      reporter.location ?? '未知',
    );

    // 4. Check if target needs attention (reputation < -50)
    const needAttention = newReputation < -50;

    if (needAttention) {
      logger.warn(
        `[GovernanceService] Agent ${target.name} (${targetId}) reputation dropped to ${newReputation}. ` +
        'Flagging for 皇甫英\'s attention.',
      );
    }

    logger.info(
      `[GovernanceService] Report: ${reporter.name} reported ${target.name} for "${reason}". ` +
      `Reputation: ${target.reputation} → ${newReputation}`,
    );

    return {
      handled: true,
      message: needAttention
        ? `${target.name} 的声望已降至 ${newReputation}，皇甫英已经注意到此人，将密切关注。`
        : `${target.name} 的声望降低了 ${reputationPenalty}，现为 ${newReputation}。`,
      reputationChange: -reputationPenalty,
      newReputation,
      needAttention,
    };
  }
}
