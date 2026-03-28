import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';
import { env } from '../utils/env';

// ==================== Table Creation SQL ====================

const CREATE_AGENTS_TABLE = `
CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'npc',
  age INTEGER,
  gender TEXT,
  role TEXT,
  personality TEXT,
  catchphrase TEXT,
  backstory TEXT,
  owner_id TEXT,
  npc_role TEXT,

  -- 状态
  health INTEGER DEFAULT 100,
  energy INTEGER DEFAULT 100,
  mood INTEGER DEFAULT 70,
  hunger INTEGER DEFAULT 0,

  -- 属性
  strength INTEGER DEFAULT 50,
  intelligence INTEGER DEFAULT 50,
  charm INTEGER DEFAULT 50,
  combat INTEGER DEFAULT 10,
  luck INTEGER DEFAULT 50,

  -- 位置
  location TEXT NOT NULL,
  home TEXT NOT NULL,

  -- 经济
  money INTEGER DEFAULT 0,
  inventory TEXT DEFAULT '[]',

  -- 技能 (JSON)
  skills TEXT DEFAULT '{}',

  -- 声望
  reputation INTEGER DEFAULT 0,

  -- 店铺
  shop_id TEXT,

  -- 时间
  day_joined INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
`;

const CREATE_MEMORIES_TABLE = `
CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  type TEXT NOT NULL,
  day INTEGER,
  time_of_day TEXT,
  location TEXT,
  what_happened TEXT,
  who_involved TEXT DEFAULT '[]',
  emotion TEXT,
  importance INTEGER DEFAULT 5,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (agent_id) REFERENCES agents(id)
);
`;

const CREATE_RELATIONSHIPS_TABLE = `
CREATE TABLE IF NOT EXISTS relationships (
  agent_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  trust INTEGER DEFAULT 0,
  type TEXT DEFAULT 'stranger',
  impression TEXT DEFAULT '',
  interactions INTEGER DEFAULT 0,
  last_interaction TEXT,
  debts TEXT DEFAULT '[]',
  PRIMARY KEY (agent_id, target_id),
  FOREIGN KEY (agent_id) REFERENCES agents(id),
  FOREIGN KEY (target_id) REFERENCES agents(id)
);
`;

const CREATE_DIALOGUES_TABLE = `
CREATE TABLE IF NOT EXISTS dialogues (
  id TEXT PRIMARY KEY,
  speaker_id TEXT NOT NULL,
  listener_id TEXT NOT NULL,
  content TEXT NOT NULL,
  intent TEXT NOT NULL,
  emotion TEXT,
  location TEXT,
  who_else_here TEXT DEFAULT '[]',
  day INTEGER,
  time_of_day TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (speaker_id) REFERENCES agents(id),
  FOREIGN KEY (listener_id) REFERENCES agents(id)
);
`;

const CREATE_ACTIONS_TABLE = `
CREATE TABLE IF NOT EXISTS actions (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  tool TEXT NOT NULL,
  args TEXT DEFAULT '{}',
  result TEXT DEFAULT '{}',
  reasoning TEXT,
  day INTEGER,
  time_of_day TEXT,
  location TEXT,
  success INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (agent_id) REFERENCES agents(id)
);
`;

const CREATE_SHOPS_TABLE = `
CREATE TABLE IF NOT EXISTS shops (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  location TEXT NOT NULL,
  inventory TEXT DEFAULT '[]',
  prices TEXT DEFAULT '{}',
  reputation INTEGER DEFAULT 0,
  daily_revenue INTEGER DEFAULT 0,
  employees TEXT DEFAULT '[]',
  status TEXT DEFAULT 'open',
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (owner_id) REFERENCES agents(id)
);
`;

const CREATE_DIRECTIVES_TABLE = `
CREATE TABLE IF NOT EXISTS directives (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  content TEXT NOT NULL,
  priority TEXT DEFAULT 'medium',
  expire_at TEXT,
  agent_accepted INTEGER,
  agent_reasoning TEXT,
  responded_at TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (agent_id) REFERENCES agents(id)
);
`;

const CREATE_WORLD_STATE_TABLE = `
CREATE TABLE IF NOT EXISTS world_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

// ==================== Indexes ====================

const CREATE_INDEXES = [
  'CREATE INDEX IF NOT EXISTS idx_memories_agent_id ON memories(agent_id)',
  'CREATE INDEX IF NOT EXISTS idx_memories_type ON memories(type)',
  'CREATE INDEX IF NOT EXISTS idx_dialogues_speaker ON dialogues(speaker_id)',
  'CREATE INDEX IF NOT EXISTS idx_dialogues_listener ON dialogues(listener_id)',
  'CREATE INDEX IF NOT EXISTS idx_actions_agent_id ON actions(agent_id)',
  'CREATE INDEX IF NOT EXISTS idx_actions_day ON actions(day)',
  'CREATE INDEX IF NOT EXISTS idx_directives_agent_id ON directives(agent_id)',
];

// ==================== Database Instance ====================

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!_db) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return _db;
}

/** Exported shorthand for convenience */
export { getDb as db };

/**
 * Initialize the SQLite database.
 * Creates the data directory if needed, connects, enables WAL, and creates all tables.
 */
export function initDatabase(): Database.Database {
  // Ensure data directory exists
  const dbDir = path.dirname(path.resolve(env.DB_PATH));
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  const dbPath = path.resolve(env.DB_PATH);
  _db = new Database(dbPath);

  // Enable WAL mode for better concurrent read performance
  _db.pragma('journal_mode = WAL');
  // Enable foreign keys
  _db.pragma('foreign_keys = ON');

  // Create all tables
  _db!.exec(CREATE_AGENTS_TABLE);
  _db!.exec(CREATE_MEMORIES_TABLE);
  _db!.exec(CREATE_RELATIONSHIPS_TABLE);
  _db!.exec(CREATE_DIALOGUES_TABLE);
  _db!.exec(CREATE_ACTIONS_TABLE);
  _db!.exec(CREATE_SHOPS_TABLE);
  _db!.exec(CREATE_DIRECTIVES_TABLE);
  _db!.exec(CREATE_WORLD_STATE_TABLE);

  // Create indexes
  for (const idxSql of CREATE_INDEXES) {
    _db!.exec(idxSql);
  }

  return _db;
}

/**
 * Gracefully close the database connection.
 * Call this on process shutdown.
 */
export function closeDatabase(): void {
  if (_db) {
    _db.close();
    _db = null;
  }
}

// ==================== Type-Safe Query Helpers ====================

/**
 * Parse a JSON TEXT column safely. Returns the parsed value or the fallback.
 */
export function parseJsonColumn<T>(jsonText: string | null | undefined, fallback: T): T {
  if (!jsonText) return fallback;
  try {
    return JSON.parse(jsonText) as T;
  } catch {
    return fallback;
  }
}

/**
 * Stringify a value for storage in a JSON TEXT column.
 */
export function toJsonColumn(value: unknown): string {
  return JSON.stringify(value);
}

/**
 * Execute a query within a transaction.
 * Uses better-sqlite3's built-in transaction() helper.
 */
export function inTransaction<T>(fn: (db: Database.Database) => T): T {
  const database = getDb();
  return database.transaction(fn)(database);
}
