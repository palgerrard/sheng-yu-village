import { describe, it, expect } from 'vitest';
import { NPC_PRESETS, LOCATIONS, BASE_PRICES, AGENT_CONSTANTS, WEATHER_TABLE } from '@sheng-yu-village/shared';

describe('Shared Constants', () => {
  it('NPC_PRESETS should have 11 NPCs', () => {
    expect(NPC_PRESETS).toHaveLength(11);
  });

  it('NPC_PRESETS should have all required fields', () => {
    for (const npc of NPC_PRESETS) {
      expect(npc.id).toBeTruthy();
      expect(npc.name).toBeTruthy();
      expect(npc.npcRole).toBeTruthy();
      expect(npc.initialLocation).toBeTruthy();
      expect(npc.home).toBeTruthy();
      expect(npc.initialMoney).toBeGreaterThanOrEqual(0);
    }
  });

  it('LOCATIONS should have all locations mentioned in NPC presets', () => {
    const locationNames = Object.keys(LOCATIONS);
    for (const npc of NPC_PRESETS) {
      expect(locationNames).toContain(npc.initialLocation);
      expect(locationNames).toContain(npc.home);
    }
  });

  it('LOCATIONS connections should be bidirectional', () => {
    for (const [name, loc] of Object.entries(LOCATIONS)) {
      for (const conn of loc.connections) {
        const target = LOCATIONS[conn];
        expect(target, `${conn} should exist in LOCATIONS`).toBeTruthy();
        expect(target.connections, `${conn} should connect back to ${name}`).toContain(name);
      }
    }
  });

  it('BASE_PRICES should have all common items', () => {
    expect(BASE_PRICES['阳春面']).toBeTruthy();
    expect(BASE_PRICES['红烧鱼']).toBeTruthy();
    expect(BASE_PRICES['金银花']).toBeTruthy();
    expect(BASE_PRICES['铁矿']).toBeTruthy();
    expect(BASE_PRICES['松木']).toBeTruthy();
  });

  it('AGENT_CONSTANTS should have sensible values', () => {
    expect(AGENT_CONSTANTS.hungerPerTick).toBeGreaterThan(0);
    expect(AGENT_CONSTANTS.energyRestoredBySleep).toBeGreaterThan(0);
    expect(AGENT_CONSTANTS.initialPlayerMoney).toBeGreaterThan(0);
    expect(AGENT_CONSTANTS.maxShortTermMemory).toBeGreaterThan(0);
  });

  it('WEATHER_TABLE should sum to 100', () => {
    const total = WEATHER_TABLE.reduce((sum, w) => sum + w.weight, 0);
    expect(total).toBe(100);
  });
});
