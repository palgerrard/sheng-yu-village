// Root barrel - re-exports everything from types and constants
export * from './types/index.js';
// Constants re-export - SHOP_COSTS exists in both, constants is canonical
export { SHOP_COSTS as SHOP_COSTS } from './constants/index.js';
// Re-export remaining constants that don't conflict
export { LOCATIONS, BASE_PRICES, WEATHER_TABLE, TICK_INTERVAL_MS, DAY_START_HOUR, DAY_END_HOUR, AGENT_CONSTANTS, getReachableLocations } from './constants/index.js';
export { NPC_PRESETS } from './constants/index.js';
export type { NPCPreset } from './constants/index.js';
