import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { initDatabase, closeDatabase, getDb, seedDatabase, parseJsonColumn, toJsonColumn } from '../src/db/database';

describe('Database', () => {
  beforeEach(() => {
    initDatabase();
  });

  afterEach(() => {
    closeDatabase();
  });

  it('should initialize database with all tables', () => {
    const db = getDb();
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{ name: string }>;
    const tableNames = tables.map(t => t.name);

    expect(tableNames).toContain('agents');
    expect(tableNames).toContain('memories');
    expect(tableNames).toContain('relationships');
    expect(tableNames).toContain('dialogues');
    expect(tableNames).toContain('actions');
    expect(tableNames).toContain('shops');
    expect(tableNames).toContain('directives');
    expect(tableNames).toContain('world_state');
  });

  it('should seed NPC agents', () => {
    seedDatabase();
    const db = getDb();
    const agents = db.prepare('SELECT COUNT(*) as count FROM agents').get() as { count: number };
    expect(agents.count).toBe(11);
  });

  it('should seed NPC shops', () => {
    seedDatabase();
    const db = getDb();
    const shops = db.prepare('SELECT COUNT(*) as count FROM shops').get() as { count: number };
    expect(shops.count).toBe(2);
  });

  it('should seed relationships', () => {
    seedDatabase();
    const db = getDb();
    const rels = db.prepare('SELECT COUNT(*) as count FROM relationships').get() as { count: number };
    expect(rels.count).toBeGreaterThan(0);
  });

  it('should seed world state', () => {
    seedDatabase();
    const db = getDb();
    const state = db.prepare('SELECT * FROM world_state').all() as Array<{ key: string; value: string }>;
    const stateMap = Object.fromEntries(state.map(s => [s.key, s.value]));
    expect(stateMap.current_day).toBe('1');
    expect(stateMap.current_hour).toBe('5');
    expect(stateMap.weather).toBe('sunny');
  });
});

describe('JSON helpers', () => {
  it('parseJsonColumn should parse valid JSON', () => {
    expect(parseJsonColumn('[1,2,3]', [])).toEqual([1, 2, 3]);
  });

  it('parseJsonColumn should return fallback for invalid JSON', () => {
    expect(parseJsonColumn('not json', [])).toEqual([]);
  });

  it('parseJsonColumn should return fallback for null', () => {
    expect(parseJsonColumn(null, 'default')).toBe('default');
  });

  it('toJsonColumn should stringify values', () => {
    expect(toJsonColumn({ a: 1 })).toBe('{"a":1}');
  });
});
