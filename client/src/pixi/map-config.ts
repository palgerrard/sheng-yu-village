/**
 * 盛渔村像素地图配置
 * 
 * 地图采用 32x32 像素瓦片系统
 * 整体地图尺寸: 40x30 tiles = 1280x960 像素
 * 
 * 布局参考仙剑一余杭镇地图风格:
 * - 左上: 后山/山神庙/十里坡（山区）
 * - 中上: 树林/农田
 * - 中央: 村中心/主街/茅屋区
 * - 右侧: 市集/店铺群（洪记药铺/铁匠铺/皇甫英家）
 * - 下方: 码头/沙滩/海面
 * - 右下: 仙灵岛（海上孤岛）
 */

export const TILE_SIZE = 32;
export const MAP_COLS = 40;
export const MAP_ROWS = 30;
export const MAP_WIDTH = MAP_COLS * TILE_SIZE;   // 1280
export const MAP_HEIGHT = MAP_ROWS * TILE_SIZE;  // 960

// ==================== 瓦片类型 ====================

export type TileType =
  | 'grass'        // 草地
  | 'path'         // 石板路
  | 'dirt'         // 泥地
  | 'sand'         // 沙滩
  | 'water'        // 水面
  | 'deep_water'   // 深水
  | 'mountain'     // 山体
  | 'forest'       // 树林
  | 'farmland'     // 农田
  | 'bridge'       // 桥
  | 'floor'        // 室内地板
  ;

// 瓦片颜色映射（程序化生成，无需外部素材）
export const TILE_COLORS: Record<TileType, { base: number; variant: number; dark: number }> = {
  grass:      { base: 0x4a7c59, variant: 0x3d6b4a, dark: 0x2d4e36 },
  path:       { base: 0x8b7355, variant: 0x7a6548, dark: 0x5a4a35 },
  dirt:       { base: 0x6b5a3e, variant: 0x5e4f36, dark: 0x453a28 },
  sand:       { base: 0xc2a645, variant: 0xb09838, dark: 0x8a7830 },
  water:      { base: 0x2e6b8a, variant: 0x256080, dark: 0x1a4560 },
  deep_water: { base: 0x1a4560, variant: 0x153a52, dark: 0x0f2a3e },
  mountain:   { base: 0x6b6b6b, variant: 0x5a5a5a, dark: 0x404040 },
  forest:     { base: 0x2d5e3a, variant: 0x24502f, dark: 0x1a3a22 },
  farmland:   { base: 0x5e7a3a, variant: 0x506b30, dark: 0x3a5022 },
  bridge:     { base: 0x8b6b4a, variant: 0x7a5e40, dark: 0x5e4830 },
  floor:      { base: 0x6b5a4a, variant: 0x5e5040, dark: 0x453a30 },
};

// ==================== 建筑物类型 ====================

export interface BuildingDef {
  name: string;
  locationKey: string;    // 对应 LOCATIONS 中的 key
  x: number;              // 瓦片坐标 x
  y: number;              // 瓦片坐标 y
  width: number;          // 占据瓦片宽度
  height: number;         // 占据瓦片高度
  color: number;          // 建筑主色
  roofColor: number;      // 屋顶颜色
  doorX: number;          // 门的相对 x 偏移（瓦片）
  doorY: number;          // 门的相对 y 偏移（瓦片）
  icon: string;           // emoji 图标
  hasLight: boolean;      // 夜晚是否亮灯
  label: string;          // 显示名称
  style: 'inn' | 'shop' | 'house' | 'temple' | 'dock' | 'special';
}

// ==================== 地点区域定义 ====================

export interface LocationArea {
  locationKey: string;
  name: string;
  // 区域边界（瓦片坐标）
  bounds: { x: number; y: number; w: number; h: number };
  // Agent 可站立的点（瓦片坐标）
  standPoints: Array<{ x: number; y: number }>;
  // 地面类型
  groundType: TileType;
  // 装饰物
  decorations: Decoration[];
}

export interface Decoration {
  type: 'tree' | 'rock' | 'lantern' | 'well' | 'fence' | 'boat' | 'sign' | 'flower'
    | 'barrel' | 'crate' | 'flag' | 'shrine' | 'ox' | 'pond' | 'bench' | 'statue';
  x: number;   // 瓦片坐标
  y: number;
  color?: number;
}

// ==================== 建筑物定义 ====================

export const BUILDINGS: BuildingDef[] = [
  {
    name: '逍遥客栈',
    locationKey: '逍遥客栈',
    x: 14, y: 10,
    width: 5, height: 4,
    color: 0x8B4513, roofColor: 0xB22222,
    doorX: 2, doorY: 3,
    icon: '🏨', hasLight: true,
    label: '逍遥客栈',
    style: 'inn',
  },
  {
    name: '洪记药铺',
    locationKey: '洪记药铺',
    x: 26, y: 11,
    width: 3, height: 3,
    color: 0x556B2F, roofColor: 0x2E4A1E,
    doorX: 1, doorY: 2,
    icon: '💊', hasLight: true,
    label: '洪记药铺',
    style: 'shop',
  },
  {
    name: '铁匠铺',
    locationKey: '铁匠铺',
    x: 30, y: 11,
    width: 3, height: 3,
    color: 0x4A4A4A, roofColor: 0x333333,
    doorX: 1, doorY: 2,
    icon: '🔨', hasLight: true,
    label: '铁匠铺',
    style: 'shop',
  },
  {
    name: '皇甫英家',
    locationKey: '皇甫英家',
    x: 29, y: 7,
    width: 3, height: 2,
    color: 0x5C5040, roofColor: 0x3E3630,
    doorX: 1, doorY: 1,
    icon: '🏚️', hasLight: true,
    label: '皇甫英家',
    style: 'house',
  },
  {
    name: '山神庙',
    locationKey: '山神庙',
    x: 5, y: 4,
    width: 3, height: 3,
    color: 0x6B5A4A, roofColor: 0xB8860B,
    doorX: 1, doorY: 2,
    icon: '⛩️', hasLight: false,
    label: '山神庙',
    style: 'temple',
  },
  // 茅屋区有多个小茅屋
  {
    name: '茅屋1',
    locationKey: '茅屋区',
    x: 10, y: 14,
    width: 2, height: 2,
    color: 0x8B7355, roofColor: 0x6B5A3E,
    doorX: 0, doorY: 1,
    icon: '🏠', hasLight: true,
    label: '',
    style: 'house',
  },
  {
    name: '茅屋2',
    locationKey: '茅屋区',
    x: 13, y: 15,
    width: 2, height: 2,
    color: 0x8B7355, roofColor: 0x6B5A3E,
    doorX: 0, doorY: 1,
    icon: '', hasLight: true,
    label: '',
    style: 'house',
  },
  {
    name: '茅屋3',
    locationKey: '茅屋区',
    x: 8, y: 16,
    width: 2, height: 2,
    color: 0x8B7355, roofColor: 0x6B5A3E,
    doorX: 0, doorY: 1,
    icon: '', hasLight: true,
    label: '',
    style: 'house',
  },
];

// ==================== 地点区域定义 ====================

export const LOCATION_AREAS: LocationArea[] = [
  // --- 山区 ---
  {
    locationKey: '后山',
    name: '后山',
    bounds: { x: 0, y: 0, w: 10, h: 8 },
    standPoints: [
      { x: 2, y: 3 }, { x: 4, y: 5 }, { x: 7, y: 2 }, { x: 6, y: 6 },
      { x: 3, y: 6 }, { x: 8, y: 4 },
    ],
    groundType: 'mountain',
    decorations: [
      { type: 'rock', x: 1, y: 1 },
      { type: 'rock', x: 5, y: 0 },
      { type: 'tree', x: 0, y: 4, color: 0x2D5E3A },
      { type: 'tree', x: 8, y: 1, color: 0x3D6B4A },
      { type: 'flower', x: 6, y: 4, color: 0xE94560 },
    ],
  },
  {
    locationKey: '山神庙',
    name: '山神庙',
    bounds: { x: 3, y: 2, w: 7, h: 6 },
    standPoints: [
      { x: 4, y: 6 }, { x: 6, y: 7 }, { x: 5, y: 5 }, { x: 7, y: 6 },
    ],
    groundType: 'dirt',
    decorations: [
      { type: 'shrine', x: 5, y: 3 },
      { type: 'lantern', x: 4, y: 3, color: 0xE94560 },
      { type: 'lantern', x: 6, y: 3, color: 0xE94560 },
    ],
  },
  {
    locationKey: '十里坡',
    name: '十里坡',
    bounds: { x: 0, y: 6, w: 8, h: 5 },
    standPoints: [
      { x: 1, y: 7 }, { x: 3, y: 8 }, { x: 5, y: 7 }, { x: 2, y: 9 },
      { x: 6, y: 9 }, { x: 4, y: 10 },
    ],
    groundType: 'grass',
    decorations: [
      { type: 'rock', x: 0, y: 8 },
      { type: 'flower', x: 3, y: 7, color: 0xF0C040 },
      { type: 'flower', x: 5, y: 9, color: 0xE94560 },
      { type: 'tree', x: 7, y: 7, color: 0x4A7C59 },
    ],
  },
  // --- 树林/农田 ---
  {
    locationKey: '树林',
    name: '树林',
    bounds: { x: 6, y: 4, w: 8, h: 6 },
    standPoints: [
      { x: 8, y: 5 }, { x: 10, y: 6 }, { x: 7, y: 7 }, { x: 12, y: 5 },
      { x: 9, y: 8 }, { x: 11, y: 7 },
    ],
    groundType: 'forest',
    decorations: [
      { type: 'tree', x: 6, y: 4, color: 0x2D5E3A },
      { type: 'tree', x: 8, y: 4, color: 0x3D6B4A },
      { type: 'tree', x: 10, y: 4, color: 0x2D5E3A },
      { type: 'tree', x: 12, y: 4, color: 0x24502F },
      { type: 'tree', x: 7, y: 6, color: 0x3D6B4A },
      { type: 'tree', x: 11, y: 6, color: 0x2D5E3A },
      { type: 'tree', x: 13, y: 5, color: 0x24502F },
    ],
  },
  {
    locationKey: '农田',
    name: '农田',
    bounds: { x: 6, y: 10, w: 7, h: 5 },
    standPoints: [
      { x: 7, y: 11 }, { x: 9, y: 12 }, { x: 11, y: 11 }, { x: 8, y: 13 },
    ],
    groundType: 'farmland',
    decorations: [
      { type: 'ox', x: 10, y: 12 },
      { type: 'fence', x: 6, y: 10 },
      { type: 'fence', x: 12, y: 10 },
    ],
  },
  // --- 村庄核心 ---
  {
    locationKey: '村中心',
    name: '村中心',
    bounds: { x: 14, y: 14, w: 8, h: 5 },
    standPoints: [
      { x: 16, y: 15 }, { x: 18, y: 16 }, { x: 15, y: 17 },
      { x: 20, y: 15 }, { x: 17, y: 17 }, { x: 19, y: 16 },
      { x: 16, y: 18 }, { x: 20, y: 17 },
    ],
    groundType: 'path',
    decorations: [
      { type: 'tree', x: 17, y: 14, color: 0x4A7C59 },  // 大榕树
      { type: 'well', x: 19, y: 15 },
      { type: 'bench', x: 15, y: 16 },
      { type: 'lantern', x: 14, y: 14, color: 0xF0C040 },
      { type: 'lantern', x: 21, y: 14, color: 0xF0C040 },
    ],
  },
  {
    locationKey: '逍遥客栈',
    name: '逍遥客栈',
    bounds: { x: 13, y: 9, w: 7, h: 5 },
    standPoints: [
      { x: 15, y: 13 }, { x: 17, y: 13 }, { x: 14, y: 12 },
      { x: 18, y: 12 }, { x: 16, y: 12 },
    ],
    groundType: 'path',
    decorations: [
      { type: 'lantern', x: 13, y: 10, color: 0xE94560 },
      { type: 'lantern', x: 19, y: 10, color: 0xE94560 },
      { type: 'sign', x: 14, y: 13 },
      { type: 'barrel', x: 19, y: 12 },
    ],
  },
  {
    locationKey: '主街',
    name: '主街',
    bounds: { x: 19, y: 10, w: 7, h: 4 },
    standPoints: [
      { x: 20, y: 11 }, { x: 22, y: 12 }, { x: 24, y: 11 },
      { x: 21, y: 12 }, { x: 23, y: 11 }, { x: 25, y: 12 },
    ],
    groundType: 'path',
    decorations: [
      { type: 'lantern', x: 20, y: 10, color: 0xF0C040 },
      { type: 'lantern', x: 24, y: 10, color: 0xF0C040 },
      { type: 'crate', x: 25, y: 11 },
    ],
  },
  {
    locationKey: '茅屋区',
    name: '茅屋区',
    bounds: { x: 7, y: 13, w: 8, h: 6 },
    standPoints: [
      { x: 9, y: 15 }, { x: 11, y: 16 }, { x: 12, y: 14 },
      { x: 10, y: 17 }, { x: 8, y: 14 },
    ],
    groundType: 'dirt',
    decorations: [
      { type: 'flower', x: 9, y: 14, color: 0xF0C040 },
      { type: 'barrel', x: 12, y: 16 },
      { type: 'fence', x: 7, y: 18 },
    ],
  },
  // --- 市集/商铺区 ---
  {
    locationKey: '市集',
    name: '市集',
    bounds: { x: 24, y: 6, w: 8, h: 5 },
    standPoints: [
      { x: 25, y: 8 }, { x: 27, y: 7 }, { x: 29, y: 8 },
      { x: 26, y: 9 }, { x: 28, y: 9 }, { x: 31, y: 8 },
    ],
    groundType: 'path',
    decorations: [
      { type: 'flag', x: 24, y: 6, color: 0xE94560 },
      { type: 'crate', x: 26, y: 7 },
      { type: 'barrel', x: 30, y: 7 },
      { type: 'sign', x: 25, y: 6 },
    ],
  },
  {
    locationKey: '洪记药铺',
    name: '洪记药铺',
    bounds: { x: 25, y: 10, w: 5, h: 5 },
    standPoints: [
      { x: 26, y: 14 }, { x: 28, y: 13 }, { x: 27, y: 14 },
    ],
    groundType: 'path',
    decorations: [
      { type: 'flower', x: 25, y: 14, color: 0x556B2F },
    ],
  },
  {
    locationKey: '铁匠铺',
    name: '铁匠铺',
    bounds: { x: 29, y: 10, w: 5, h: 5 },
    standPoints: [
      { x: 30, y: 14 }, { x: 32, y: 13 }, { x: 31, y: 14 },
    ],
    groundType: 'path',
    decorations: [
      { type: 'barrel', x: 33, y: 13 },
    ],
  },
  {
    locationKey: '皇甫英家',
    name: '皇甫英家',
    bounds: { x: 28, y: 5, w: 5, h: 4 },
    standPoints: [
      { x: 29, y: 8 }, { x: 31, y: 8 },
    ],
    groundType: 'grass',
    decorations: [
      { type: 'flower', x: 28, y: 6, color: 0xA855F7 },
      { type: 'flower', x: 32, y: 6, color: 0xA855F7 },
    ],
  },
  // --- 海岸线 ---
  {
    locationKey: '码头',
    name: '码头',
    bounds: { x: 14, y: 19, w: 10, h: 5 },
    standPoints: [
      { x: 15, y: 20 }, { x: 17, y: 21 }, { x: 19, y: 20 },
      { x: 21, y: 21 }, { x: 16, y: 22 }, { x: 20, y: 22 },
    ],
    groundType: 'path',
    decorations: [
      { type: 'boat', x: 16, y: 23 },
      { type: 'boat', x: 20, y: 23 },
      { type: 'barrel', x: 14, y: 20 },
      { type: 'crate', x: 23, y: 20 },
    ],
  },
  {
    locationKey: '沙滩',
    name: '沙滩',
    bounds: { x: 8, y: 20, w: 8, h: 5 },
    standPoints: [
      { x: 9, y: 21 }, { x: 11, y: 22 }, { x: 13, y: 21 },
      { x: 10, y: 23 }, { x: 12, y: 23 },
    ],
    groundType: 'sand',
    decorations: [
      { type: 'rock', x: 8, y: 22 },
      { type: 'rock', x: 14, y: 23 },
    ],
  },
  {
    locationKey: '仙灵岛',
    name: '仙灵岛',
    bounds: { x: 32, y: 20, w: 7, h: 7 },
    standPoints: [
      { x: 34, y: 22 }, { x: 36, y: 23 }, { x: 35, y: 24 },
    ],
    groundType: 'grass',
    decorations: [
      { type: 'tree', x: 33, y: 21, color: 0xA855F7 },
      { type: 'tree', x: 37, y: 21, color: 0xA855F7 },
      { type: 'pond', x: 35, y: 22 },
      { type: 'flower', x: 34, y: 24, color: 0xF0C040 },
      { type: 'flower', x: 36, y: 24, color: 0xEC4899 },
    ],
  },
];

// ==================== 道路路径定义 ====================

// 连接各地点的石板路坐标
export const ROAD_TILES: Array<{ x: number; y: number }> = [
  // 主街横向道路 (y=12, x: 14->33)
  ...Array.from({ length: 20 }, (_, i) => ({ x: 14 + i, y: 12 })),
  // 村中心到主街 (x=18, y: 12->15)
  ...Array.from({ length: 4 }, (_, i) => ({ x: 18, y: 12 + i })),
  // 主街到市集 (x=28, y: 6->12)
  ...Array.from({ length: 7 }, (_, i) => ({ x: 28, y: 6 + i })),
  // 村中心到码头 (x=18, y: 15->20)
  ...Array.from({ length: 6 }, (_, i) => ({ x: 18, y: 15 + i })),
  // 村中心到茅屋区 (x=14, y: 14->17)
  ...Array.from({ length: 4 }, (_, i) => ({ x: 14, y: 14 + i })),
  // 茅屋区到农田 (y=14, x: 7->14)
  ...Array.from({ length: 8 }, (_, i) => ({ x: 7 + i, y: 14 })),
  // 后山到树林 (y=8, x: 4->10)
  ...Array.from({ length: 7 }, (_, i) => ({ x: 4 + i, y: 8 })),
  // 树林到村庄 (x=12, y: 8->14)
  ...Array.from({ length: 7 }, (_, i) => ({ x: 12, y: 8 + i })),
  // 码头到沙滩 (y=21, x: 8->15)
  ...Array.from({ length: 8 }, (_, i) => ({ x: 8 + i, y: 21 })),
  // 逍遥客栈到村中心 (x=16, y: 13->15)
  ...Array.from({ length: 3 }, (_, i) => ({ x: 16, y: 13 + i })),
];

// ==================== Agent 颜色映射（与 AgentAvatar 一致）====================

export const AGENT_COLORS: Record<string, number> = {
  lixiaoyao:   0x3B82F6,  // 蓝
  lidaniang:   0xEF4444,  // 红
  zhaolinger:  0xA855F7,  // 紫
  linyueru:    0xEC4899,  // 粉
  anu:         0xF59E0B,  // 黄
  wangxiaohu:  0x22C55E,  // 绿
  dingxianglan: 0x14B8A6, // 青
  dingxiulan:  0xF97316,  // 橙
  huangfuying: 0x6B7280,  // 灰
  hongdaifu:   0x84CC16,  // 黄绿
  laowang:     0x78716C,  // 棕
};

export const DEFAULT_AGENT_COLOR = 0x6366F1; // 靛蓝（玩家）

// ==================== 天气视觉效果 ====================

export const WEATHER_EFFECTS = {
  sunny:  { overlayColor: 0x000000, overlayAlpha: 0,    particleType: null },
  cloudy: { overlayColor: 0x1a1a2e, overlayAlpha: 0.15, particleType: null },
  rainy:  { overlayColor: 0x1a1a3e, overlayAlpha: 0.25, particleType: 'rain' as const },
  foggy:  { overlayColor: 0xcccccc, overlayAlpha: 0.2,  particleType: 'fog' as const },
  stormy: { overlayColor: 0x0a0a1e, overlayAlpha: 0.35, particleType: 'rain' as const },
};

// ==================== 昼夜光照 ====================

export function getDaylightFactor(hour: number): { brightness: number; tint: number } {
  // hour: 5-29 (5=卯时起, 29=次日5点)
  if (hour >= 7 && hour <= 17) {
    // 白天 (辰时-酉时)
    return { brightness: 1.0, tint: 0xFFFFFF };
  } else if (hour >= 5 && hour < 7) {
    // 黎明
    const t = (hour - 5) / 2;
    return { brightness: 0.5 + t * 0.5, tint: 0xFFDDAA };
  } else if (hour > 17 && hour <= 19) {
    // 黄昏
    const t = (19 - hour) / 2;
    return { brightness: 0.5 + t * 0.5, tint: 0xFFAA77 };
  } else {
    // 夜晚
    return { brightness: 0.35, tint: 0x6688CC };
  }
}
