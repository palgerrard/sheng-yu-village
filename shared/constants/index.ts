// ==================== 地图常量 ====================

import type { GameLocation, ShopType } from '../types';

// 地图地点定义
export const LOCATIONS: Record<string, GameLocation> = {
  '逍遥客栈': {
    name: '逍遥客栈',
    description: '余杭镇最大的客栈，老板娘李大娘经营多年。大堂热闹非凡，弥漫着饭菜的香味。这里也是全村的社交中心。',
    capacity: 20,
    availableActions: ['eat', 'drink_tea', 'sleep', 'chat', 'work_waiter', 'rest'],
    connections: ['主街', '村中心', '茅屋区'],
    isNightAccessible: true,
    specialNPC: '李大娘',
    zone: 'inn',
  },
  '码头': {
    name: '码头',
    description: '阳光照耀下的渔港码头，海风带着咸腥味。几艘渔船停泊在岸边，渔夫们正在整理渔网。远处海面波光粼粼。',
    capacity: 15,
    availableActions: ['fish', 'chat', 'swim', 'explore_beach'],
    connections: ['沙滩', '主街', '市集'],
    isNightAccessible: false,
    zone: 'dock',
  },
  '市集': {
    name: '市集',
    description: '村里最热闹的地方，各种小贩叫卖声此起彼伏。有杂货铺、药铺等店铺，也有不少流动小摊。',
    capacity: 25,
    availableActions: ['buy', 'sell', 'chat', 'explore'],
    connections: ['主街', '皇甫英家', '逍遥客栈'],
    isNightAccessible: false,
    zone: 'market',
  },
  '村中心': {
    name: '村中心',
    description: '村子中央的小广场，一棵大榕树矗立其中。村民们常在这里歇脚闲聊。',
    capacity: 30,
    availableActions: ['chat', 'rest', 'explore'],
    connections: ['逍遥客栈', '主街', '茅屋区', '农田', '皇甫英家'],
    isNightAccessible: true,
    zone: 'village_center',
  },
  '茅屋区': {
    name: '茅屋区',
    description: '几间简朴的茅屋散落在村边。丁大伯一家住在这里，老王家也在附近。',
    capacity: 10,
    availableActions: ['sleep', 'rest', 'chat'],
    connections: ['村中心', '逍遥客栈', '农田'],
    isNightAccessible: true,
    zone: 'residential',
  },
  '后山': {
    name: '后山',
    description: '村子后面的山坡，草木茂盛。山上可以采药和挖矿，但听说最近不太平。',
    capacity: 8,
    availableActions: ['work_herb', 'work_mine', 'explore', 'work_chop'],
    connections: ['树林', '山神庙'],
    isNightAccessible: false,
    zone: 'mountain',
  },
  '树林': {
    name: '树林',
    description: '村子周围的一片小树林，树木不算高大但很茂密。可以伐木和散步。',
    capacity: 10,
    availableActions: ['work_chop', 'explore', 'rest'],
    connections: ['后山', '农田', '十里坡'],
    isNightAccessible: false,
    zone: 'forest',
  },
  '农田': {
    name: '农田',
    description: '村边的农田，四季轮作。田里有几头老牛在悠闲地吃草。',
    capacity: 8,
    availableActions: ['work_farm', 'rest'],
    connections: ['茅屋区', '村中心', '树林'],
    isNightAccessible: false,
    zone: 'village_center',
  },
  '沙滩': {
    name: '沙滩',
    description: '码头旁边的金色沙滩，海水清澈。偶尔能看到贝壳和海星。',
    capacity: 10,
    availableActions: ['swim', 'explore', 'rest', 'bathe'],
    connections: ['码头', '仙灵岛'],
    isNightAccessible: false,
    zone: 'beach',
  },
  '皇甫英家': {
    name: '皇甫英家',
    description: '市集旁边一间不起眼的小屋，门口摆着几盆兰花。看起来住着一个清贫的老人。',
    capacity: 3,
    availableActions: ['chat', 'rest'],
    connections: ['市集', '村中心'],
    isNightAccessible: true,
    specialNPC: '皇甫英',
    zone: 'residential',
  },
  '山神庙': {
    name: '山神庙',
    description: '一座古老的小庙，供奉着山神。香案上的香灰积了厚厚一层，似乎很久没人来过了。',
    capacity: 5,
    availableActions: ['explore', 'rest', 'chat'],
    connections: ['后山', '十里坡'],
    isNightAccessible: false,
    zone: 'temple',
  },
  '十里坡': {
    name: '十里坡',
    description: '余杭镇外的一处山坡，风景秀丽。据说李逍遥常来这里练剑。',
    capacity: 10,
    availableActions: ['explore', 'rest', 'work_chop'],
    connections: ['树林', '山神庙'],
    isNightAccessible: false,
    zone: 'mountain',
  },
  '仙灵岛': {
    name: '仙灵岛',
    description: '需要渡船才能到达的神秘小岛。岛上云雾缭绕，隐约能看到一座古朴的水池。',
    capacity: 5,
    availableActions: ['explore'],
    connections: ['沙滩'],
    isNightAccessible: false,
    zone: 'island',
  },
  '洪记药铺': {
    name: '洪记药铺',
    description: '洪大夫经营的小药铺，虽然不大但草药齐全。空气中弥漫着药材的苦香味。',
    capacity: 8,
    availableActions: ['buy', 'sell', 'chat'],
    connections: ['市集'],
    isNightAccessible: false,
    specialNPC: '洪大夫',
    zone: 'market',
  },
  '铁匠铺': {
    name: '铁匠铺',
    description: '炉火通明的铁匠铺，叮叮当当的打铁声不绝于耳。',
    capacity: 5,
    availableActions: ['buy', 'chat'],
    connections: ['市集'],
    isNightAccessible: false,
    zone: 'market',
  },
  '主街': {
    name: '主街',
    description: '连接村里各处的主要道路，两旁是各式店铺和民居。',
    capacity: 20,
    availableActions: ['chat', 'explore'],
    connections: ['逍遥客栈', '码头', '市集', '村中心'],
    isNightAccessible: true,
    zone: 'village_center',
  },
};

// 获取从 A 地到 B 地的路径（简化版：直连）
export function getReachableLocations(fromLocation: string): Array<{ name: string; description: string; distance: string }> {
  const loc = LOCATIONS[fromLocation];
  if (!loc) return [];

  return loc.connections.map(targetName => {
    const target = LOCATIONS[targetName];
    return {
      name: target.name,
      description: target.description.substring(0, 30) + '...',
      distance: '步行几分钟',
    };
  });
}

// ==================== 物品价格 ====================

export const BASE_PRICES: Record<string, number> = {
  // 鱼
  '鲤鱼': 80,
  '鲫鱼': 30,
  '泥鳅': 10,
  '大黄鱼': 150,
  // 草药
  '金银花': 50,
  '当归': 60,
  '灵芝': 200,
  '止血草': 20,
  // 矿石
  '铁矿': 100,
  '铜矿': 60,
  '金矿': 500,
  // 木材
  '松木': 20,
  '竹子': 15,
  '硬木': 40,
  // 食物
  '阳春面': 30,
  '白米饭': 15,
  '红烧鱼': 50,
  '腊八粥': 25,
  '白酒': 40,
  '茶水': 15,
  // 工具
  '鱼竿': 100,
  '锄头': 80,
  '柴刀': 60,
  // 布料
  '棉布': 40,
  '丝绸': 200,
  // 其他
  '药品': 50,
  '木剑': 150,
};

// 店铺费用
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

// ==================== 天气系统 ====================

export const WEATHER_TABLE = [
  { weather: 'sunny' as const, weight: 50 },
  { weather: 'cloudy' as const, weight: 25 },
  { weather: 'rainy' as const, weight: 15 },
  { weather: 'foggy' as const, weight: 8 },
  { weather: 'stormy' as const, weight: 2 },
];

// ==================== 时间常量 ====================

// 1 分钟现实时间 = 1 小时游戏时间
export const TICK_INTERVAL_MS = 5_000; // 5 seconds (dev/test speed)

// 游戏内一天的小时数（卯时 5:00 到 寅时 3:00）
export const DAY_START_HOUR = 5;
export const DAY_END_HOUR = 29; // 29 = 次日 5:00

// Agent 属性衰减/恢复常量
export const AGENT_CONSTANTS = {
  hungerPerTick: 5,        // 每小时饥饿 +5
  energyRestoredBySleep: 100,
  energyRestoredByRest: 20,
  energyCostMove: 5,
  energyCostTalk: 2,
  energyCostFish: 20,
  energyCostFarm: 20,
  energyCostMine: 25,
  energyCostChop: 20,
  energyCostHerb: 15,
  energyCostWaiter: 20,
  hungerCostEat: 30,       // 吃一顿减少饥饿 30
  moodGainBathe: 15,
  moodGainTea: 10,
  moodGainSleep: 10,
  initialPlayerMoney: 500,
  maxShortTermMemory: 20,
  maxLongTermMemory: 100,
  reflectionImportanceThreshold: 7,
};

// ==================== NPC 角色定义 ====================

export interface NPCPreset {
  id: string;
  name: string;
  age: number;
  gender: 'male' | 'female';
  role: string;
  personality: string;
  catchphrase?: string;
  backstory: string;
  initialLocation: string;
  home: string;
  initialMoney: number;
  skills: Partial<Record<string, number>>;
  shopId?: string;
  npcRole: string;
}

export const NPC_PRESETS: NPCPreset[] = [
  {
    id: 'lixiaoyao',
    name: '李逍遥',
    age: 19,
    gender: 'male',
    role: 'Hero',
    personality: '活泼、仗义、有点小聪明、贪玩、怕婶婶',
    catchphrase: '本大侠行不更名坐不改姓！',
    backstory: '余杭镇盛渔村的少年，从小被婶婶李大娘带大。父母（李三思、葛巧菱）年轻时是江湖侠侣，已故。逍遥在客栈帮忙打杂，梦想成为大侠。他会基本的越女剑法。',
    initialLocation: '逍遥客栈',
    home: '逍遥客栈',
    initialMoney: 200,
    skills: { sword: 30, speech: 60, fishing: 40 },
    npcRole: 'protagonist',
  },
  {
    id: 'lidaniang',
    name: '李大娘',
    age: 52,
    gender: 'female',
    role: 'Matriarch',
    personality: '严厉但慈爱、勤劳、传统、唠叨',
    catchphrase: '逍遥！你又偷懒！给我去洗碗！',
    backstory: '李逍遥的婶婶。丈夫去世后独自经营逍遥客栈。实际上是盛渔村的"民间村长"——大家有事都找她商量。会基本的掌法。',
    initialLocation: '逍遥客栈',
    home: '逍遥客栈',
    initialMoney: 3000,
    skills: { fist: 50, cooking: 80, speech: 70 },
    shopId: 'inn_xiaoyao',
    npcRole: 'village_leader',
  },
  {
    id: 'zhaolinger',
    name: '赵灵儿',
    age: 16,
    gender: 'female',
    role: 'Mystery',
    personality: '天真善良、温柔、有点胆小、内心坚强',
    catchphrase: '逍遥哥哥...',
    backstory: '仙灵岛灵族后裔，女娲后人。初来乍到，对人间一无所知，纯真可爱。',
    initialLocation: '码头',
    home: '茅屋区',
    initialMoney: 0,
    skills: { medicine: 20 },
    npcRole: 'mysterious_guest',
  },
  {
    id: 'linyueru',
    name: '林月如',
    age: 18,
    gender: 'female',
    role: 'Warrior',
    personality: '泼辣、刚强、刀子嘴豆腐心、争强好胜',
    catchphrase: '哼！本姑娘才不稀罕！',
    backstory: '苏州林家堡堡主林天南之女，自幼习武，使一柄银鞭。路过余杭镇，追查一件事。',
    initialLocation: '村中心',
    home: '逍遥客栈',
    initialMoney: 2000,
    skills: { blade: 70, combat: 65 },
    npcRole: 'traveling_warrior',
  },
  {
    id: 'anu',
    name: '阿奴',
    age: 14,
    gender: 'female',
    role: 'Trickster',
    personality: '活泼、调皮、古灵精怪、爱恶作剧',
    catchphrase: '嘻嘻，上当了吧！',
    backstory: '苗疆白苗族圣姑的弟子，精通蛊术和毒术。来余杭镇追踪某个人/物。看起来天真无害，实际上很精明。',
    initialLocation: '市集',
    home: '茅屋区',
    initialMoney: 300,
    skills: { medicine: 50, investigation: 40 },
    npcRole: 'mysterious_guest',
  },
  {
    id: 'wangxiaohu',
    name: '王小虎',
    age: 14,
    gender: 'male',
    role: 'YoungWarrior',
    personality: '热血、憨厚、重义气、有点笨',
    catchphrase: '逍遥哥哥好厉害！我也要变强！',
    backstory: '盛渔村盐贩老王的儿子，李逍遥的同乡和迷弟。梦想拜李逍遥为师。',
    initialLocation: '茅屋区',
    home: '茅屋区',
    initialMoney: 100,
    skills: { fist: 25, fishing: 30 },
    npcRole: 'village_youth',
  },
  {
    id: 'dingxianglan',
    name: '丁香兰',
    age: 20,
    gender: 'female',
    role: 'Craftsman',
    personality: '稳重、贤惠、心灵手巧',
    catchphrase: '（微笑不语）',
    backstory: '丁大伯的大女儿，秀兰的姐姐。擅长刺绣和裁缝，经常帮村里人缝补衣服。暗恋李逍遥但不说出口。',
    initialLocation: '茅屋区',
    home: '茅屋区',
    initialMoney: 300,
    skills: { tailoring: 70, cooking: 50 },
    npcRole: 'village_craftsman',
  },
  {
    id: 'dingxiulan',
    name: '丁秀兰',
    age: 17,
    gender: 'female',
    role: 'Romantic',
    personality: '活泼、爱幻想、手巧',
    catchphrase: '逍遥哥，这是我给你做的新鞋，试试合不合脚~',
    backstory: '丁大伯的小女儿，香兰的妹妹。对李逍遥有少女的暗恋。做的腊八粥是一绝。',
    initialLocation: '茅屋区',
    home: '茅屋区',
    initialMoney: 150,
    skills: { tailoring: 50, cooking: 70 },
    npcRole: 'village_girl',
  },
  {
    id: 'huangfuying',
    name: '皇甫英',
    age: 55,
    gender: 'male',
    role: 'Mentor',
    personality: '沉默寡言、内敛、有正义感、心事重重',
    catchphrase: '唉...往事不可追。',
    backstory: '师承鹰爪门，曾是叱咤江南的三大神捕之一。因断肠草毒入腑脏，被李逍遥的父母所救。退隐盛渔村，守护李逍遥。',
    initialLocation: '皇甫英家',
    home: '皇甫英家',
    initialMoney: 500,
    skills: { fist: 90, combat: 95, investigation: 60 },
    npcRole: 'hidden_master',
  },
  {
    id: 'hongdaifu',
    name: '洪大夫',
    age: 48,
    gender: 'male',
    role: 'Healer',
    personality: '和善、谨慎、有点胆小',
    catchphrase: '老朽尽力而为，但这个病...确实棘手。',
    backstory: '盛渔村唯一的医生，经营小药铺。医术一般但人好，常常给看不起病的村民免费看病。',
    initialLocation: '洪记药铺',
    home: '市集',
    initialMoney: 800,
    skills: { medicine: 60 },
    shopId: 'clinic_hong',
    npcRole: 'village_doctor',
  },
  {
    id: 'laowang',
    name: '老王',
    age: 45,
    gender: 'male',
    role: 'Merchant',
    personality: '老实巴交、爱吹牛、疼儿子',
    catchphrase: '当年啊，南盗侠救了我一命！咦，那小子怎么长得像...',
    backstory: '盛渔村的盐贩，王小虎的父亲。经常被小虎嫌弃。爱吹牛说自己被"南盗侠"救过。',
    initialLocation: '茅屋区',
    home: '茅屋区',
    initialMoney: 600,
    skills: { speech: 55, fishing: 35 },
    npcRole: 'village_merchant',
  },
];
