import type { Database } from 'better-sqlite3';
import type { Agent, GameLocation, ShopBrief } from '@sheng-yu-village/shared';
import { LOCATIONS, getReachableLocations } from '@sheng-yu-village/shared/constants';
import { getDb, parseJsonColumn } from '../db/database';

/**
 * Service for map/location queries.
 * Location metadata comes from shared constants.
 * Agent and shop presence is queried from the database.
 */
export class MapService {
  constructor(private db: Database = getDb()) {}

  getLocation(name: string): GameLocation | undefined {
    return LOCATIONS[name];
  }

  getAllLocations(): Record<string, GameLocation> {
    return LOCATIONS;
  }

  getReachable(from: string): Array<{ name: string; description: string; distance: string }> {
    return getReachableLocations(from);
  }

  getAgentsAtLocation(location: string): Agent[] {
    const rows = this.db.prepare(`
      SELECT * FROM agents WHERE location = ?
    `).all(location) as any[];

    return rows.map(this.rowToAgent);
  }

  getShopAtLocation(location: string): ShopBrief | undefined {
    const row = this.db.prepare(`
      SELECT s.id, s.name, s.type, s.status, a.name as owner_name
      FROM shops s
      JOIN agents a ON a.id = s.owner_id
      WHERE s.location = ? AND s.status = 'open'
      LIMIT 1
    `).get(location) as any;

    if (!row) return undefined;

    return {
      id: row.id,
      name: row.name,
      type: row.type,
      ownerName: row.owner_name,
      isOpen: row.status === 'open',
    };
  }

  // ── Helpers ──────────────────────────────────────────────────────

  private rowToAgent(row: any): Agent {
    return {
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
      relationships: {},
      reputation: row.reputation,
      memory: { shortTerm: [], longTerm: [], people: {} },
      shopId: row.shop_id,
      dayJoined: row.day_joined,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}
