// ==================== Agent 核心类型 ====================

export type AgentType = 'npc' | 'player';

export interface Agent {
  id: string;
  name: string;
  type: AgentType;
  age: number;
  gender: 'male' | 'female';
  role: string;                // 角色定位: Hero/Matriarch/Warrior 等
  personality: string;         // 性格描述
  catchphrase?: string;        // 口头禅
  backstory: string;           // 背景故事
  ownerId?: string;            // 玩家 Agent 的主人 ID

  // 属性
  status: AgentStatus;
  attributes: Attributes;

  // 位置与住所
  location: string;            // 当前位置（地点名称）
  home: string;                // 住所位置

  // 经济
  money: number;               // 铜钱（文）
  inventory: InventoryItem[];

  // 技能
  skills: Partial<Record<SkillType, number>>;

  // 关系
  relationships: Record<string, Relationship>;

  // 声望
  reputation: number;          // -100 ~ 100

  // 记忆
  memory: AgentMemory;

  // NPC 角色绑定
  npcRole?: string;            // NPC 固定角色标识

  // 店铺
  shopId?: string;             // 拥有的店铺 ID

  // 时间
  dayJoined: number;           // 第几天加入
  createdAt: string;
  updatedAt: string;
}

export interface AgentStatus {
  health: number;    // 0-100
  energy: number;    // 0-100
  mood: number;      // 0-100
  hunger: number;    // 0-100（越高越饿）
}

export interface Attributes {
  strength: number;      // 体力
  intelligence: number;  // 智力
  charm: number;         // 魅力
  combat: number;        // 武力
  luck: number;          // 运气
}

export type SkillType =
  | 'fishing'
  | 'cooking'
  | 'woodworking'
  | 'medicine'
  | 'tailoring'
  | 'sword'
  | 'blade'
  | 'fist'
  | 'speech'
  | 'investigation';

export interface Relationship {
  targetId: string;
  trust: number;           // -100 ~ 100
  type: RelationshipType;
  impression: string;      // LLM 生成的印象总结
  interactions: number;    // 互动次数
  lastInteraction: string;
  debts: Debt[];
}

export type RelationshipType =
  | 'stranger'
  | 'acquaintance'
  | 'friend'
  | 'closeFriend'
  | 'bestFriend'
  | 'lover'
  | 'spouse'
  | 'master'
  | 'servant'
  | 'enemy';

export interface Debt {
  creditorId: string;
  debtorId: string;
  amount: number;
  reason: string;
  createdAt: string;
}

// ==================== 记忆系统 ====================

export interface AgentMemory {
  shortTerm: MemoryEntry[];
  longTerm: MemoryEntry[];
  people: Record<string, PersonImpression>;
}

export interface MemoryEntry {
  id: string;
  day: number;              // 第几天
  timeOfDay: string;        // 卯时/辰时/...
  location: string;
  whatHappened: string;
  whoInvolved: string[];
  emotion: string;
  importance: number;       // 1-10
}

export interface PersonImpression {
  name: string;
  firstMet: string;
  lastSeen: string;
  interactions: number;
  trustLevel: number;       // -100 ~ 100
  notes: string;            // LLM 生成的印象总结
}

// ==================== 感知系统 ====================

export interface AgentPerception {
  self: PerceptionSelf;
  location: PerceptionLocation;
  nearbyPeople: PerceptionPerson[];
  environment: PerceptionEnvironment;
  reachableLocations: ReachableLocation[];
  marketBrief: MarketBrief;
  relevantMemories: RelevantMemory[];
  activeDirective?: OwnerDirective;
}

export interface PerceptionSelf {
  name: string;
  location: string;
  health: number;
  energy: number;
  hunger: number;
  mood: number;
  money: number;
  inventory: InventoryItem[];
  home: string;
}

export interface PerceptionLocation {
  name: string;
  description: string;
  capacity: number;
  currentPeople: number;
  availableActions: string[];
  shops?: ShopBrief[];
}

export interface PerceptionPerson {
  name: string;
  agentId: string;
  role: 'NPC' | 'Player';
  appearance: string;
  currentAction: string;
  myRelation?: {
    trust: number;
    impression: string;
    lastInteraction: string;
  };
}

export interface PerceptionEnvironment {
  timeOfDay: string;        // "辰时 (07:00-09:00)"
  weather: WeatherType;
  season: SeasonType;
  temperature: string;
  dayNumber: number;
}

export type WeatherType = 'sunny' | 'cloudy' | 'rainy' | 'foggy' | 'stormy';
export type SeasonType = 'spring' | 'summer' | 'autumn' | 'winter';

export interface ReachableLocation {
  name: string;
  description: string;
  distance: string;
}

export interface MarketBrief {
  todayPrices: Record<string, number>;
  hotItems: string[];
  news: string[];
}

export interface RelevantMemory {
  time: string;
  event: string;
}

// ==================== 工具系统 ====================

export interface ToolCall {
  tool: ToolName;
  args: Record<string, any>;
  reasoning: string;
}

export type ToolName =
  | 'move_to'
  | 'talk_to'
  | 'gossip'
  | 'work_fish'
  | 'work_farm'
  | 'work_mine'
  | 'work_chop'
  | 'work_herb'
  | 'work_waiter'
  | 'work_craft'
  | 'buy'
  | 'sell'
  | 'propose_trade'
  | 'lend_money'
  | 'repay_debt'
  | 'eat'
  | 'sleep'
  | 'rest'
  | 'bathe'
  | 'drink_tea'
  | 'gamble'
  | 'challenge'
  | 'report'
  | 'apply_shop'
  | 'run_shop'
  | 'explore';

export interface ToolResult {
  success: boolean;
  message: string;
  data?: Record<string, unknown>;
  stateChanges?: Partial<AgentStatus> & { money?: number; location?: string };
}

// ==================== 对话系统 ====================

export interface AgentDialogue {
  id: string;
  speakerId: string;
  speakerName: string;
  listenerId: string;
  listenerName: string;
  content: string;
  intent: DialogueIntent;
  metadata: DialogueMetadata;
  day: number;
  timeOfDay: string;
  location: string;
  createdAt: string;
}

export type DialogueIntent =
  | { type: 'greet' }
  | { type: 'chat'; topic: string }
  | { type: 'propose_trade'; item: string; price: number }
  | { type: 'accept_trade' }
  | { type: 'reject_trade'; reason: string }
  | { type: 'ask_favor'; description: string }
  | { type: 'promise'; description: string }
  | { type: 'threat'; description: string }
  | { type: 'gossip'; target: string; content: string }
  | { type: 'invite_cooperation'; plan: string }
  | { type: 'report'; target: string; accusation: string }
  | { type: 'flirt' }
  | { type: 'apologize' }
  | { type: 'challenge' }
  | { type: 'persuade'; goal: string }
  | { type: 'farewell' };

export interface DialogueMetadata {
  location: string;
  whoElseIsHere: string[];
  emotion: string;
}

// ==================== 经济系统 ====================

export interface InventoryItem {
  name: string;
  type: ItemType;
  quantity: number;
  value: number;           // 单价
  quality?: Quality;
}

export type ItemType =
  | 'fish'
  | 'herb'
  | 'ore'
  | 'wood'
  | 'food'
  | 'medicine'
  | 'weapon'
  | 'armor'
  | 'tool'
  | 'material'
  | 'cloth'
  | 'alcohol';

export type Quality = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export interface MarketPrice {
  itemName: string;
  basePrice: number;
  currentPrice: number;
  supply: number;
  demand: number;
}

// ==================== 店铺系统 ====================

export interface Shop {
  id: string;
  name: string;
  type: ShopType;
  ownerId: string;
  ownerName: string;
  location: string;
  inventory: ShopInventoryItem[];
  prices: Record<string, number>;
  reputation: number;
  dailyRevenue: number;
  employees: string[];
  status: 'open' | 'closed' | 'bankrupt';
  createdAt: string;
}

export type ShopType =
  | 'grocery'      // 杂货铺 3000文
  | 'restaurant'   // 酒楼 5000文
  | 'pharmacy'     // 药铺 4000文
  | 'tailor'       // 裁缝铺 3000文
  | 'blacksmith'   // 铁匠铺 4000文
  | 'gambling'     // 赌坊 5000文
  | 'inn'          // 客栈（NPC固定）
  | 'clinic';      // 药铺（NPC固定）

export const SHOP_COSTS: Record<ShopType, number> = {
  grocery: 3000,
  restaurant: 5000,
  pharmacy: 4000,
  tailor: 3000,
  blacksmith: 4000,
  gambling: 5000,
  inn: 0,
  clinic: 0,
};

export interface ShopInventoryItem {
  itemName: string;
  quantity: number;
  costPrice: number;
}

export interface ShopBrief {
  id: string;
  name: string;
  type: ShopType;
  ownerName: string;
  isOpen: boolean;
}

export interface ShopApproval {
  approved: boolean;
  reason: string;
  conditions?: string;
}

// ==================== 主人指令系统 ====================

export interface OwnerDirective {
  id: string;
  agentId: string;
  content: string;
  priority: 'low' | 'medium' | 'high';
  expireAt?: string;
  createdAt: string;
  agentResponse?: {
    accepted: boolean;
    reasoning: string;
    respondedAt: string;
  };
}

// ==================== 地图系统 ====================

export interface GameLocation {
  name: string;
  description: string;
  capacity: number;
  availableActions: string[];
  connections: string[];      // 可直达的地点
  isNightAccessible: boolean; // 夜晚是否可进入
  specialNPC?: string;        // 绑定的特殊 NPC
  zone: ZoneType;
  pixelArt?: string;          // 像素图标标识
}

export type ZoneType =
  | 'village_center'
  | 'market'
  | 'dock'
  | 'mountain'
  | 'forest'
  | 'cave'
  | 'inn'
  | 'residential'
  | 'temple'
  | 'beach'
  | 'island';

// ==================== 时间系统 ====================

export interface GameTime {
  day: number;
  hour: number;             // 5-26 (卯时 05:00 到 寅时 03:00)
  timeOfDayName: string;    // 卯时、辰时、...
  season: SeasonType;
  weather: WeatherType;
}

export const TIME_PERIODS = [
  { name: '卯时', startHour: 5, endHour: 7 },
  { name: '辰时', startHour: 7, endHour: 9 },
  { name: '巳时', startHour: 9, endHour: 11 },
  { name: '午时', startHour: 11, endHour: 13 },
  { name: '未时', startHour: 13, endHour: 15 },
  { name: '申时', startHour: 15, endHour: 17 },
  { name: '酉时', startHour: 17, endHour: 19 },
  { name: '戌时', startHour: 19, endHour: 21 },
  { name: '亥时', startHour: 21, endHour: 23 },
  { name: '子时', startHour: 23, endHour: 1 },
  { name: '丑时', startHour: 1, endHour: 3 },
  { name: '寅时', startHour: 3, endHour: 5 },
] as const;

// ==================== 世界状态 ====================

export interface WorldState {
  time: GameTime;
  agents: Record<string, Agent>;
  locations: Record<string, GameLocation>;
  shops: Record<string, Shop>;
  events: WorldEvent[];
  dialogues: AgentDialogue[];
  marketPrices: Record<string, MarketPrice>;
}

export interface WorldEvent {
  id: string;
  type: 'action' | 'dialogue' | 'reasoning' | 'trade' | 'system' | 'directive' | 'relationship_change';
  day: number;
  timeOfDay: string;
  location?: string;  // 部分事件（reasoning、relationship_change、directive）可能没有地点
  agentId?: string;
  agentName?: string;
  targetId?: string;
  targetName?: string;
  content: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

// ==================== API 类型 ====================

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface JoinAgentRequest {
  name: string;
  personality: string;
  backstory: string;
  customPrompt?: string;
  ownerId: string;
}

export interface JoinAgentResponse {
  agentId: string;
  home: string;
  money: number;
  welcomeMessage: string;
}

export interface DirectiveRequest {
  content: string;
  priority: 'low' | 'medium' | 'high';
  expireAfter?: string;
}

// ==================== WebSocket 事件 ====================

// 服务端 → 客户端
export interface WSVillageTick {
  type: 'village:tick';
  data: {
    time: GameTime;
    agentCount: number;
    shopCount: number;
  };
}

export interface WSAgentAction {
  type: 'agent:action';
  data: {
    agentId: string;
    agentName: string;
    tool: string;
    args: Record<string, any>;
    result: ToolResult;
    reasoning: string;
  };
}

export interface WSAgentDialogue {
  type: 'agent:dialogue';
  data: AgentDialogue;
}

export interface WSAgentReasoning {
  type: 'agent:reasoning';
  data: {
    agentId: string;
    agentName: string;
    reasoning: string;
    timeOfDay: string;
    day: number;
  };
}

export interface WSWorldEvent {
  type: 'world:event';
  data: WorldEvent;
}

export interface WSRelationshipChange {
  type: 'agent:relationship';
  data: {
    agentId: string;
    targetId: string;
    trustChange: number;
    newTrust: number;
    reason: string;
  };
}

export interface WSDirectiveEvent {
  type: 'agent:directive';
  data: {
    agentId: string;
    directive: OwnerDirective;
    agentResponse?: OwnerDirective['agentResponse'];
  };
}

export type WSServerEvent =
  | WSVillageTick
  | WSAgentAction
  | WSAgentDialogue
  | WSAgentReasoning
  | WSWorldEvent
  | WSRelationshipChange
  | WSDirectiveEvent;
