/**
 * Agent 精灵系统（PixiJS v7 API）
 * 
 * 为每个 Agent 生成像素小人，支持：
 * - 32x32 像素角色
 * - 平滑移动动画
 * - 名牌标签
 * - 高亮选中
 * - 状态气泡
 */

import * as PIXI from 'pixi.js';
import type { Agent } from '@sheng-yu-village/shared';
import {
  TILE_SIZE, LOCATION_AREAS, AGENT_COLORS, DEFAULT_AGENT_COLOR,
} from './map-config';

// ==================== Agent 精灵类 ====================

export class AgentSprite {
  public container: PIXI.Container;
  public agentId: string;
  public agentName: string;
  public location: string;

  private body: PIXI.Graphics;
  private nameLabel: PIXI.Text;
  private statusBubble: PIXI.Container;
  private highlightRing: PIXI.Graphics;
  private shadow: PIXI.Graphics;

  private targetX = 0;
  private targetY = 0;
  private isMoving = false;
  private moveSpeed = 2;
  private color: number;

  constructor(agent: Agent) {
    this.agentId = agent.id;
    this.agentName = agent.name;
    this.location = agent.location;
    this.color = AGENT_COLORS[agent.id] ?? DEFAULT_AGENT_COLOR;

    this.container = new PIXI.Container();
    this.container.name = `agent-${agent.id}`;
    this.container.eventMode = 'static';
    this.container.cursor = 'pointer';

    // 阴影
    this.shadow = new PIXI.Graphics();
    this.shadow.beginFill(0x000000, 0.25);
    this.shadow.drawEllipse(0, 14, 10, 4);
    this.shadow.endFill();
    this.container.addChild(this.shadow);

    // 角色身体
    this.body = new PIXI.Graphics();
    this.drawCharacter(agent.gender);
    this.container.addChild(this.body);

    // 高亮环
    this.highlightRing = new PIXI.Graphics();
    this.highlightRing.lineStyle(2, 0xF0C040, 0.8);
    this.highlightRing.drawCircle(0, 14, 16);
    this.highlightRing.visible = false;
    this.container.addChild(this.highlightRing);

    // 名牌
    const nameStyle = new PIXI.TextStyle({
      fontFamily: '"Noto Sans SC", sans-serif',
      fontSize: 9,
      fill: 0xFFFFFF,
      stroke: 0x000000,
      strokeThickness: 2,
      align: 'center',
    });
    this.nameLabel = new PIXI.Text(agent.name, nameStyle);
    this.nameLabel.anchor.set(0.5, 1);
    this.nameLabel.position.set(0, -18);
    this.container.addChild(this.nameLabel);

    // 状态气泡（默认隐藏）
    this.statusBubble = new PIXI.Container();
    this.statusBubble.visible = false;
    this.container.addChild(this.statusBubble);

    // 初始位置
    const pos = this.getLocationPosition(agent.location, agent.id);
    this.container.position.set(pos.x, pos.y);
    this.targetX = pos.x;
    this.targetY = pos.y;
  }

  /**
   * 绘制像素角色
   */
  private drawCharacter(gender: string): void {
    const g = this.body;
    const c = this.color;
    const skinColor = 0xFFDDB3;

    // 头部
    g.lineStyle(1, darkenColor(skinColor, 0.15));
    g.beginFill(skinColor);
    g.drawCircle(0, -8, 7);
    g.endFill();

    // 头发
    g.lineStyle(0);
    g.beginFill(0x2C1810);
    if (gender === 'female') {
      g.moveTo(-7, -10);
      g.quadraticCurveTo(-9, -4, -6, 0);
      g.lineTo(-5, -6);
      g.quadraticCurveTo(-7, -10, 0, -15);
      g.quadraticCurveTo(7, -10, 5, -6);
      g.lineTo(6, 0);
      g.quadraticCurveTo(9, -4, 7, -10);
      g.closePath();
    } else {
      g.moveTo(-7, -10);
      g.quadraticCurveTo(0, -17, 7, -10);
      g.lineTo(6, -7);
      g.lineTo(-6, -7);
      g.closePath();
    }
    g.endFill();

    // 眼睛
    g.beginFill(0x1A1A1A);
    g.drawCircle(-3, -9, 1.5);
    g.drawCircle(3, -9, 1.5);
    g.endFill();

    // 身体（衣服）
    g.lineStyle(1, darkenColor(c, 0.2));
    g.beginFill(c);
    g.drawRoundedRect(-8, -1, 16, 12, 2);
    g.endFill();

    // 腰带
    g.lineStyle(0);
    g.beginFill(darkenColor(c, 0.3));
    g.drawRect(-8, 5, 16, 2);
    g.endFill();

    // 腿
    g.beginFill(0x4A4A4A);
    g.drawRect(-6, 11, 5, 6);
    g.drawRect(1, 11, 5, 6);
    g.endFill();

    // 脚
    g.beginFill(0x3E2723);
    g.drawRect(-7, 16, 6, 2);
    g.drawRect(1, 16, 6, 2);
    g.endFill();
  }

  /**
   * 更新 Agent 位置（触发平滑移动）
   */
  public updateLocation(newLocation: string): void {
    if (newLocation === this.location) return;
    this.location = newLocation;

    const pos = this.getLocationPosition(newLocation, this.agentId);
    this.targetX = pos.x;
    this.targetY = pos.y;
    this.isMoving = true;
  }

  /**
   * 每帧更新（平滑移动）
   */
  public update(_dt: number): void {
    if (!this.isMoving) return;

    const dx = this.targetX - this.container.x;
    const dy = this.targetY - this.container.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist < this.moveSpeed) {
      this.container.position.set(this.targetX, this.targetY);
      this.isMoving = false;
    } else {
      const vx = (dx / dist) * this.moveSpeed;
      const vy = (dy / dist) * this.moveSpeed;
      this.container.x += vx;
      this.container.y += vy;
    }
  }

  /**
   * 设置高亮
   */
  public setHighlight(highlighted: boolean): void {
    this.highlightRing.visible = highlighted;
    this.container.zIndex = highlighted ? 100 : 0;
  }

  /**
   * 显示状态气泡
   */
  public showStatusBubble(text: string, duration = 3000): void {
    this.statusBubble.removeChildren();

    const style = new PIXI.TextStyle({
      fontFamily: '"Noto Sans SC", sans-serif',
      fontSize: 8,
      fill: 0xFFFFFF,
    });
    const label = new PIXI.Text(text, style);
    label.anchor.set(0.5, 0.5);

    const padding = 4;
    const w = label.width + padding * 2;
    const h = label.height + padding * 2;
    const bg = new PIXI.Graphics();
    bg.beginFill(0x000000, 0.7);
    bg.drawRoundedRect(-w / 2, -h / 2, w, h, 4);
    bg.endFill();

    this.statusBubble.addChild(bg, label);
    this.statusBubble.position.set(0, -30);
    this.statusBubble.visible = true;

    setTimeout(() => {
      this.statusBubble.visible = false;
    }, duration);
  }

  /**
   * 获取 Agent 在某地点的站立位置（像素坐标）
   */
  private getLocationPosition(locationName: string, agentId: string): { x: number; y: number } {
    const area = LOCATION_AREAS.find(a => a.locationKey === locationName);
    if (!area || area.standPoints.length === 0) {
      if (area) {
        return {
          x: (area.bounds.x + area.bounds.w / 2) * TILE_SIZE + TILE_SIZE / 2,
          y: (area.bounds.y + area.bounds.h / 2) * TILE_SIZE + TILE_SIZE / 2,
        };
      }
      return { x: 400, y: 400 };
    }

    const hash = hashString(agentId);
    const idx = hash % area.standPoints.length;
    const point = area.standPoints[idx];
    const offsetX = ((hash >> 8) % 16) - 8;
    const offsetY = ((hash >> 16) % 12) - 6;

    return {
      x: point.x * TILE_SIZE + TILE_SIZE / 2 + offsetX,
      y: point.y * TILE_SIZE + TILE_SIZE / 2 + offsetY,
    };
  }

  public destroy(): void {
    this.container.destroy({ children: true });
  }
}

// ==================== Agent 管理器 ====================

export class AgentSpriteManager {
  public container: PIXI.Container;
  private sprites: Map<string, AgentSprite> = new Map();
  private onAgentClick?: (agentId: string) => void;

  constructor() {
    this.container = new PIXI.Container();
    this.container.name = 'agents-layer';
    this.container.sortableChildren = true;
  }

  public setClickHandler(handler: (agentId: string) => void): void {
    this.onAgentClick = handler;
  }

  public syncAgents(agents: Agent[]): void {
    const currentIds = new Set(agents.map(a => a.id));

    for (const [id, sprite] of this.sprites) {
      if (!currentIds.has(id)) {
        sprite.destroy();
        this.container.removeChild(sprite.container);
        this.sprites.delete(id);
      }
    }

    for (const agent of agents) {
      let sprite = this.sprites.get(agent.id);
      if (!sprite) {
        sprite = new AgentSprite(agent);
        sprite.container.on('pointerdown', () => {
          this.onAgentClick?.(agent.id);
        });
        this.sprites.set(agent.id, sprite);
        this.container.addChild(sprite.container);
      } else {
        sprite.updateLocation(agent.location);
      }
    }
  }

  public update(dt: number): void {
    for (const sprite of this.sprites.values()) {
      sprite.update(dt);
    }
  }

  public highlightAgent(agentId: string | null): void {
    for (const [id, sprite] of this.sprites) {
      sprite.setHighlight(id === agentId);
    }
  }

  public getAgentPosition(agentId: string): { x: number; y: number } | null {
    const sprite = this.sprites.get(agentId);
    if (!sprite) return null;
    return { x: sprite.container.x, y: sprite.container.y };
  }

  public showAgentBubble(agentId: string, text: string): void {
    const sprite = this.sprites.get(agentId);
    if (sprite) {
      sprite.showStatusBubble(text);
    }
  }

  public destroy(): void {
    for (const sprite of this.sprites.values()) {
      sprite.destroy();
    }
    this.sprites.clear();
    this.container.destroy({ children: true });
  }
}

// ==================== 辅助函数 ====================

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash);
}

function darkenColor(color: number, amount: number): number {
  const r = Math.max(0, ((color >> 16) & 0xFF) * (1 - amount)) | 0;
  const g = Math.max(0, ((color >> 8) & 0xFF) * (1 - amount)) | 0;
  const b = Math.max(0, (color & 0xFF) * (1 - amount)) | 0;
  return (r << 16) | (g << 8) | b;
}
