/**
 * 瓦片地图渲染器（PixiJS v7 API）
 * 
 * 使用 PixiJS Graphics API 程序化生成所有像素素材
 * 不依赖外部精灵表或图片资源
 */

import * as PIXI from 'pixi.js';
import {
  TILE_SIZE, MAP_COLS, MAP_ROWS,
  TILE_COLORS, ROAD_TILES,
  BUILDINGS, LOCATION_AREAS,
  type TileType, type BuildingDef, type Decoration,
} from './map-config';

// ==================== 瓦片地图层 ====================

/**
 * 生成底层瓦片地图 —— 草地/泥地/沙滩/水面/山体的基底
 */
export function createGroundLayer(): PIXI.Container {
  const container = new PIXI.Container();
  container.name = 'ground-layer';

  // 第一步：填充默认草地底色
  const ground = new PIXI.Graphics();
  for (let row = 0; row < MAP_ROWS; row++) {
    for (let col = 0; col < MAP_COLS; col++) {
      const tileType = getBaseTileType(col, row);
      const colors = TILE_COLORS[tileType];
      const useVariant = ((col * 7 + row * 13) % 3) === 0;
      const color = useVariant ? colors.variant : colors.base;
      ground.beginFill(color);
      ground.drawRect(col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE);
      ground.endFill();
    }
  }
  container.addChild(ground);

  // 第二步：叠加道路
  const roads = new PIXI.Graphics();
  for (const tile of ROAD_TILES) {
    const colors = TILE_COLORS.path;
    const useVariant = ((tile.x * 5 + tile.y * 11) % 4) === 0;
    roads.beginFill(useVariant ? colors.variant : colors.base);
    roads.drawRect(tile.x * TILE_SIZE, tile.y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
    roads.endFill();
  }
  container.addChild(roads);

  // 第三步：叠加各区域的地面类型
  for (const area of LOCATION_AREAS) {
    if (area.groundType === 'grass') continue;
    const areaGround = new PIXI.Graphics();
    const colors = TILE_COLORS[area.groundType];
    const { x, y, w, h } = area.bounds;
    for (let row = y; row < y + h; row++) {
      for (let col = x; col < x + w; col++) {
        if (col < 0 || col >= MAP_COLS || row < 0 || row >= MAP_ROWS) continue;
        if (ROAD_TILES.some(r => r.x === col && r.y === row)) continue;
        const useVariant = ((col * 7 + row * 13) % 3) === 0;
        areaGround.beginFill(useVariant ? colors.variant : colors.base);
        areaGround.drawRect(col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        areaGround.endFill();
      }
    }
    container.addChild(areaGround);
  }

  return container;
}

/**
 * 根据坐标返回默认地面类型
 */
function getBaseTileType(col: number, row: number): TileType {
  if (row >= 24) return 'deep_water';
  if (row >= 22) return 'water';
  if (row >= 20 && col < 16) return 'sand';
  if (row < 4 && col < 10) return 'mountain';
  return 'grass';
}

// ==================== 建筑物层 ====================

export function createBuildingsLayer(): PIXI.Container {
  const container = new PIXI.Container();
  container.name = 'buildings-layer';

  for (const building of BUILDINGS) {
    const buildingSprite = drawBuilding(building);
    container.addChild(buildingSprite);
  }

  return container;
}

function drawBuilding(b: BuildingDef): PIXI.Container {
  const container = new PIXI.Container();
  container.name = `building-${b.locationKey}`;
  container.position.set(b.x * TILE_SIZE, b.y * TILE_SIZE);

  const w = b.width * TILE_SIZE;
  const h = b.height * TILE_SIZE;
  const g = new PIXI.Graphics();

  switch (b.style) {
    case 'inn':
      drawInn(g, w, h, b);
      break;
    case 'shop':
      drawShop(g, w, h, b);
      break;
    case 'house':
      drawHouse(g, w, h, b);
      break;
    case 'temple':
      drawTemple(g, w, h, b);
      break;
    default:
      drawHouse(g, w, h, b);
  }

  container.addChild(g);

  // 添加标签
  if (b.label) {
    const style = new PIXI.TextStyle({
      fontFamily: '"Noto Sans SC", sans-serif',
      fontSize: 10,
      fill: 0xF0C040,
      stroke: 0x000000,
      strokeThickness: 2,
      align: 'center',
    });
    const label = new PIXI.Text(b.label, style);
    label.anchor.set(0.5, 1);
    label.position.set(w / 2, -4);
    container.addChild(label);
  }

  return container;
}

function drawInn(g: PIXI.Graphics, w: number, h: number, b: BuildingDef): void {
  // 建筑主体
  g.beginFill(b.color);
  g.lineStyle(2, darken(b.color, 0.3));
  g.drawRect(4, h * 0.3, w - 8, h * 0.7);
  g.endFill();

  // 屋顶
  g.lineStyle(1, darken(b.roofColor, 0.3));
  g.beginFill(b.roofColor);
  g.moveTo(0, h * 0.3);
  g.lineTo(w / 2, 0);
  g.lineTo(w, h * 0.3);
  g.closePath();
  g.endFill();

  // 门
  const doorW = TILE_SIZE * 0.6;
  const doorH = TILE_SIZE * 0.9;
  const doorX = b.doorX * TILE_SIZE + (TILE_SIZE - doorW) / 2;
  g.lineStyle(0);
  g.beginFill(0x3E2723);
  g.drawRect(doorX, h - doorH, doorW, doorH);
  g.endFill();

  // 窗户
  const winSize = 10;
  g.lineStyle(1, 0x5C4033);
  g.beginFill(0x87CEEB);
  g.drawRect(16, h * 0.45, winSize, winSize);
  g.endFill();
  g.beginFill(0x87CEEB);
  g.drawRect(w - 26, h * 0.45, winSize, winSize);
  g.endFill();

  // 二楼窗户
  g.beginFill(0x87CEEB);
  g.drawRect(w / 2 - 6, h * 0.2, winSize, winSize);
  g.endFill();
  g.lineStyle(0);
}

function drawShop(g: PIXI.Graphics, w: number, h: number, b: BuildingDef): void {
  // 建筑主体
  g.lineStyle(1, darken(b.color, 0.3));
  g.beginFill(b.color);
  g.drawRect(2, h * 0.25, w - 4, h * 0.75);
  g.endFill();

  // 屋顶
  g.lineStyle(1, darken(b.roofColor, 0.3));
  g.beginFill(b.roofColor);
  g.drawRect(0, h * 0.15, w, h * 0.15);
  g.endFill();

  // 屋檐
  g.lineStyle(0);
  g.beginFill(b.roofColor);
  g.moveTo(-4, h * 0.15);
  g.lineTo(w + 4, h * 0.15);
  g.lineTo(w, h * 0.25);
  g.lineTo(0, h * 0.25);
  g.closePath();
  g.endFill();

  // 门
  const doorW = TILE_SIZE * 0.5;
  const doorH = TILE_SIZE * 0.7;
  const doorX = b.doorX * TILE_SIZE + (TILE_SIZE - doorW) / 2;
  g.beginFill(0x3E2723);
  g.drawRect(doorX, h - doorH, doorW, doorH);
  g.endFill();

  // 窗户
  g.lineStyle(1, 0x5C4033);
  g.beginFill(0x87CEEB);
  g.drawRect(6, h * 0.4, 8, 8);
  g.endFill();
  g.lineStyle(0);
}

function drawHouse(g: PIXI.Graphics, w: number, h: number, b: BuildingDef): void {
  // 茅屋主体
  g.lineStyle(1, darken(b.color, 0.3));
  g.beginFill(b.color);
  g.drawRect(2, h * 0.35, w - 4, h * 0.65);
  g.endFill();

  // 茅草屋顶
  g.lineStyle(0);
  g.beginFill(b.roofColor);
  g.moveTo(-2, h * 0.35);
  g.lineTo(w / 2, 0);
  g.lineTo(w + 2, h * 0.35);
  g.closePath();
  g.endFill();

  // 门
  const doorW = TILE_SIZE * 0.4;
  const doorH = TILE_SIZE * 0.6;
  const doorX = b.doorX * TILE_SIZE + (TILE_SIZE - doorW) / 2;
  g.beginFill(0x2C1810);
  g.drawRect(doorX, h - doorH, doorW, doorH);
  g.endFill();
}

function drawTemple(g: PIXI.Graphics, w: number, h: number, b: BuildingDef): void {
  // 庙宇主体
  g.lineStyle(2, darken(b.color, 0.3));
  g.beginFill(b.color);
  g.drawRect(4, h * 0.3, w - 8, h * 0.7);
  g.endFill();

  // 弯曲屋顶
  g.lineStyle(0);
  g.beginFill(b.roofColor);
  g.moveTo(-4, h * 0.3);
  g.quadraticCurveTo(w / 4, -h * 0.1, w / 2, h * 0.05);
  g.quadraticCurveTo(w * 3 / 4, -h * 0.1, w + 4, h * 0.3);
  g.lineTo(w - 2, h * 0.3);
  g.lineTo(w / 2, h * 0.1);
  g.lineTo(2, h * 0.3);
  g.closePath();
  g.endFill();

  // 门
  const doorW = TILE_SIZE * 0.6;
  const doorH = TILE_SIZE * 0.8;
  g.lineStyle(1, 0xB8860B);
  g.beginFill(0x3E2723);
  g.drawRect(w / 2 - doorW / 2, h - doorH, doorW, doorH);
  g.endFill();
  g.lineStyle(0);
}

// ==================== 装饰物层 ====================

export function createDecorationsLayer(): PIXI.Container {
  const container = new PIXI.Container();
  container.name = 'decorations-layer';

  for (const area of LOCATION_AREAS) {
    for (const deco of area.decorations) {
      const decoSprite = drawDecoration(deco);
      if (decoSprite) container.addChild(decoSprite);
    }
  }

  return container;
}

function drawDecoration(deco: Decoration): PIXI.Container | null {
  const container = new PIXI.Container();
  const g = new PIXI.Graphics();
  const px = deco.x * TILE_SIZE;
  const py = deco.y * TILE_SIZE;

  switch (deco.type) {
    case 'tree': {
      const color = deco.color ?? 0x2D5E3A;
      // 树干
      g.beginFill(0x5C4033);
      g.drawRect(px + 12, py + 16, 8, 16);
      g.endFill();
      // 树冠
      g.beginFill(color);
      g.drawCircle(px + 16, py + 12, 14);
      g.endFill();
      g.beginFill(darken(color, 0.1));
      g.drawCircle(px + 10, py + 14, 10);
      g.endFill();
      g.beginFill(darken(color, 0.15));
      g.drawCircle(px + 22, py + 14, 10);
      g.endFill();
      break;
    }
    case 'rock': {
      g.lineStyle(1, 0x555555);
      g.beginFill(0x6B6B6B);
      g.drawEllipse(px + 16, py + 22, 14, 10);
      g.endFill();
      g.lineStyle(0);
      g.beginFill(0x7B7B7B);
      g.drawEllipse(px + 12, py + 20, 8, 6);
      g.endFill();
      break;
    }
    case 'lantern': {
      const lColor = deco.color ?? 0xE94560;
      // 灯笼杆
      g.beginFill(0x5C4033);
      g.drawRect(px + 14, py + 4, 4, 12);
      g.endFill();
      // 灯笼体
      g.lineStyle(1, darken(lColor, 0.3));
      g.beginFill(lColor);
      g.drawRoundedRect(px + 8, py + 16, 16, 14, 3);
      g.endFill();
      // 灯光效果
      g.lineStyle(0);
      g.beginFill(lColor, 0.3);
      g.drawCircle(px + 16, py + 23, 6);
      g.endFill();
      break;
    }
    case 'well': {
      g.lineStyle(2, 0x444444);
      g.beginFill(0x555555);
      g.drawCircle(px + 16, py + 20, 12);
      g.endFill();
      g.lineStyle(0);
      g.beginFill(0x2E6B8A);
      g.drawCircle(px + 16, py + 20, 8);
      g.endFill();
      // 井架
      g.beginFill(0x5C4033);
      g.drawRect(px + 6, py + 4, 4, 16);
      g.drawRect(px + 22, py + 4, 4, 16);
      g.drawRect(px + 6, py + 4, 20, 3);
      g.endFill();
      break;
    }
    case 'fence': {
      g.beginFill(0x8B6B4A);
      for (let i = 0; i < 3; i++) {
        g.drawRect(px + i * 12, py + 10, 4, 22);
      }
      g.drawRect(px, py + 14, 28, 3);
      g.drawRect(px, py + 24, 28, 3);
      g.endFill();
      break;
    }
    case 'boat': {
      g.lineStyle(1, 0x5C4033);
      g.beginFill(0x8B6B4A);
      g.moveTo(px, py + 16);
      g.quadraticCurveTo(px + 16, py + 28, px + 32, py + 16);
      g.lineTo(px + 28, py + 10);
      g.lineTo(px + 4, py + 10);
      g.closePath();
      g.endFill();
      // 桅杆
      g.lineStyle(0);
      g.beginFill(0x5C4033);
      g.drawRect(px + 14, py - 4, 3, 18);
      g.endFill();
      break;
    }
    case 'sign': {
      g.beginFill(0x5C4033);
      g.drawRect(px + 12, py + 12, 4, 20);
      g.endFill();
      g.lineStyle(1, 0x5C4033);
      g.beginFill(0x8B6B4A);
      g.drawRoundedRect(px + 4, py + 4, 24, 12, 2);
      g.endFill();
      g.lineStyle(0);
      break;
    }
    case 'flower': {
      const fColor = deco.color ?? 0xEC4899;
      g.beginFill(fColor);
      g.drawCircle(px + 16, py + 20, 5);
      g.drawCircle(px + 12, py + 18, 3);
      g.drawCircle(px + 20, py + 18, 3);
      g.endFill();
      // 茎
      g.beginFill(0x4A7C59);
      g.drawRect(px + 15, py + 24, 2, 8);
      g.endFill();
      break;
    }
    case 'barrel': {
      g.beginFill(0x6B4A2A);
      g.drawEllipse(px + 16, py + 24, 10, 6);
      g.endFill();
      g.lineStyle(1, 0x5C4033);
      g.beginFill(0x8B6B4A);
      g.drawRect(px + 6, py + 12, 20, 12);
      g.endFill();
      g.lineStyle(0);
      g.beginFill(0x444444);
      g.drawRect(px + 6, py + 16, 20, 2);
      g.endFill();
      break;
    }
    case 'crate': {
      g.lineStyle(1, 0x5C4033);
      g.beginFill(0x8B7355);
      g.drawRect(px + 4, py + 8, 24, 24);
      g.endFill();
      g.lineStyle(0);
      g.beginFill(0x6B5A3E);
      g.drawRect(px + 4, py + 18, 24, 2);
      g.drawRect(px + 14, py + 8, 2, 24);
      g.endFill();
      break;
    }
    case 'flag': {
      const fColor = deco.color ?? 0xE94560;
      g.beginFill(0x5C4033);
      g.drawRect(px + 14, py, 3, 32);
      g.endFill();
      g.beginFill(fColor);
      g.moveTo(px + 17, py + 2);
      g.lineTo(px + 30, py + 6);
      g.lineTo(px + 17, py + 14);
      g.closePath();
      g.endFill();
      break;
    }
    case 'shrine': {
      g.lineStyle(1, 0x5C4033);
      g.beginFill(0x8B6B4A);
      g.drawRect(px + 8, py + 18, 16, 12);
      g.endFill();
      g.lineStyle(0);
      g.beginFill(0xCCCCCC);
      g.drawRect(px + 14, py + 8, 2, 12);
      g.endFill();
      g.beginFill(0xCCCCCC, 0.4);
      g.drawCircle(px + 15, py + 4, 3);
      g.endFill();
      break;
    }
    case 'ox': {
      g.beginFill(0x6B4A2A);
      g.drawEllipse(px + 16, py + 20, 14, 10);
      g.endFill();
      g.beginFill(0x5C3A1E);
      g.drawCircle(px + 28, py + 18, 7);
      g.endFill();
      g.lineStyle(2, 0xAAAAAA);
      g.moveTo(px + 26, py + 12);
      g.lineTo(px + 24, py + 8);
      g.moveTo(px + 30, py + 12);
      g.lineTo(px + 32, py + 8);
      g.lineStyle(0);
      break;
    }
    case 'pond': {
      g.lineStyle(1, 0x1A6B7A);
      g.beginFill(0x2E8B9A);
      g.drawEllipse(px + 16, py + 20, 16, 10);
      g.endFill();
      g.lineStyle(0);
      g.beginFill(0xFFFFFF, 0.2);
      g.drawEllipse(px + 12, py + 18, 4, 2);
      g.endFill();
      break;
    }
    case 'bench': {
      g.beginFill(0x8B6B4A);
      g.drawRect(px + 2, py + 20, 28, 6);
      g.endFill();
      g.beginFill(0x5C4033);
      g.drawRect(px + 4, py + 20, 4, 12);
      g.drawRect(px + 24, py + 20, 4, 12);
      g.endFill();
      break;
    }
    case 'statue': {
      g.beginFill(0x888888);
      g.drawRect(px + 8, py + 18, 16, 14);
      g.endFill();
      g.beginFill(0x999999);
      g.drawRect(px + 10, py + 6, 12, 14);
      g.endFill();
      g.beginFill(0xAAAAAA);
      g.drawCircle(px + 16, py + 4, 6);
      g.endFill();
      break;
    }
    default:
      return null;
  }

  container.addChild(g);
  return container;
}

// ==================== 区域标签层 ====================

export function createLabelsLayer(): PIXI.Container {
  const container = new PIXI.Container();
  container.name = 'labels-layer';

  for (const area of LOCATION_AREAS) {
    const { bounds } = area;
    const cx = (bounds.x + bounds.w / 2) * TILE_SIZE;
    const cy = (bounds.y + 0.5) * TILE_SIZE;

    const hasBuilding = BUILDINGS.some(
      b => b.locationKey === area.locationKey && b.label
    );
    if (hasBuilding) continue;

    const style = new PIXI.TextStyle({
      fontFamily: '"Noto Sans SC", sans-serif',
      fontSize: 11,
      fill: 0xF5E6C8,
      stroke: 0x000000,
      strokeThickness: 3,
      align: 'center',
      letterSpacing: 1,
    });
    const label = new PIXI.Text(area.name, style);
    label.anchor.set(0.5, 0.5);
    label.position.set(cx, cy);
    container.addChild(label);
  }

  return container;
}

// ==================== 辅助函数 ====================

function darken(color: number, amount: number): number {
  const r = Math.max(0, ((color >> 16) & 0xFF) * (1 - amount)) | 0;
  const g = Math.max(0, ((color >> 8) & 0xFF) * (1 - amount)) | 0;
  const b = Math.max(0, (color & 0xFF) * (1 - amount)) | 0;
  return (r << 16) | (g << 8) | b;
}
