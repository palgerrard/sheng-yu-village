/**
 * PixiJS 像素地图主引擎（PixiJS v7 API）
 * 
 * 整合所有渲染层，提供：
 * - 地图初始化
 * - 昼夜光照系统
 * - 天气粒子效果（雨/雾）
 * - 相机平移/缩放
 * - Agent 实时同步
 * - 点击交互
 */

import * as PIXI from 'pixi.js';
import type { Agent, GameTime, WeatherType } from '@sheng-yu-village/shared';
import {
  MAP_WIDTH, MAP_HEIGHT, TILE_SIZE,
  WEATHER_EFFECTS, getDaylightFactor, BUILDINGS,
} from './map-config';
import {
  createGroundLayer,
  createBuildingsLayer,
  createDecorationsLayer,
  createLabelsLayer,
} from './tile-renderer';
import { AgentSpriteManager } from './agent-sprites';

export class VillageMapEngine {
  private app: PIXI.Application | null = null;
  private worldContainer!: PIXI.Container;
  private weatherLayer!: PIXI.Container;
  private lightOverlay!: PIXI.Graphics;
  private buildingLights!: PIXI.Container;
  private agentManager!: AgentSpriteManager;

  // 相机状态
  private cameraX = 0;
  private cameraY = 0;
  private cameraZoom = 1;
  private isDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private cameraStartX = 0;
  private cameraStartY = 0;

  // 当前状态
  private currentHour = 12;
  private currentWeather: WeatherType = 'sunny';
  private rainDrops: PIXI.Graphics[] = [];
  private fogSprites: PIXI.Graphics[] = [];

  // 回调
  private onAgentClickCallback?: (agentId: string) => void;

  /**
   * 初始化引擎
   */
  async init(container: HTMLElement): Promise<void> {
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    this.app = new PIXI.Application({
      width,
      height,
      backgroundColor: 0x1a1a2e,
      antialias: false,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    });

    container.appendChild(this.app.view as HTMLCanvasElement);

    // 创建世界容器
    this.worldContainer = new PIXI.Container();
    this.worldContainer.name = 'world';
    this.app.stage.addChild(this.worldContainer);

    // 添加各渲染层
    const groundLayer = createGroundLayer();
    this.worldContainer.addChild(groundLayer);

    const buildingsLayer = createBuildingsLayer();
    this.worldContainer.addChild(buildingsLayer);

    const decorationsLayer = createDecorationsLayer();
    this.worldContainer.addChild(decorationsLayer);

    const labelsLayer = createLabelsLayer();
    this.worldContainer.addChild(labelsLayer);

    // Agent 层
    this.agentManager = new AgentSpriteManager();
    this.worldContainer.addChild(this.agentManager.container);

    // 建筑灯光层
    this.buildingLights = new PIXI.Container();
    this.buildingLights.name = 'building-lights';
    this.createBuildingLights();
    this.worldContainer.addChild(this.buildingLights);

    // 光照叠加层
    this.lightOverlay = new PIXI.Graphics();
    this.lightOverlay.name = 'light-overlay';
    this.worldContainer.addChild(this.lightOverlay);

    // 天气粒子层
    this.weatherLayer = new PIXI.Container();
    this.weatherLayer.name = 'weather-layer';
    this.app.stage.addChild(this.weatherLayer);

    // 初始化相机位置
    this.cameraX = MAP_WIDTH / 2 - width / 2;
    this.cameraY = MAP_HEIGHT / 2 - height / 2;
    this.updateCamera();

    // 绑定交互事件
    this.setupInteraction();

    // 启动游戏循环
    this.app.ticker.add((dt) => this.gameLoop(dt));
  }

  /**
   * 设置交互
   */
  private setupInteraction(): void {
    if (!this.app) return;

    const stage = this.app.stage;
    stage.eventMode = 'static';
    stage.hitArea = new PIXI.Rectangle(0, 0, this.app.screen.width, this.app.screen.height);

    stage.on('pointerdown', (e: PIXI.FederatedPointerEvent) => {
      if (e.target === stage) {
        this.isDragging = true;
        this.dragStartX = e.globalX;
        this.dragStartY = e.globalY;
        this.cameraStartX = this.cameraX;
        this.cameraStartY = this.cameraY;
      }
    });

    stage.on('pointermove', (e: PIXI.FederatedPointerEvent) => {
      if (!this.isDragging) return;
      const dx = e.globalX - this.dragStartX;
      const dy = e.globalY - this.dragStartY;
      this.cameraX = this.cameraStartX - dx / this.cameraZoom;
      this.cameraY = this.cameraStartY - dy / this.cameraZoom;
      this.clampCamera();
      this.updateCamera();
    });

    stage.on('pointerup', () => { this.isDragging = false; });
    stage.on('pointerupoutside', () => { this.isDragging = false; });

    // 滚轮缩放
    (this.app.view as HTMLCanvasElement).addEventListener('wheel', (e: WheelEvent) => {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
      this.cameraZoom = Math.max(0.5, Math.min(3, this.cameraZoom * zoomFactor));
      this.clampCamera();
      this.updateCamera();
    }, { passive: false });

    // Agent 点击
    this.agentManager.setClickHandler((agentId) => {
      this.onAgentClickCallback?.(agentId);
    });
  }

  private clampCamera(): void {
    if (!this.app) return;
    const sw = this.app.screen.width / this.cameraZoom;
    const sh = this.app.screen.height / this.cameraZoom;
    this.cameraX = Math.max(0, Math.min(MAP_WIDTH - sw, this.cameraX));
    this.cameraY = Math.max(0, Math.min(MAP_HEIGHT - sh, this.cameraY));
  }

  private updateCamera(): void {
    this.worldContainer.scale.set(this.cameraZoom);
    this.worldContainer.position.set(
      -this.cameraX * this.cameraZoom,
      -this.cameraY * this.cameraZoom,
    );
  }

  private createBuildingLights(): void {
    for (const b of BUILDINGS) {
      if (!b.hasLight) continue;
      const light = new PIXI.Graphics();
      const cx = (b.x + b.width / 2) * TILE_SIZE;
      const cy = (b.y + b.height / 2) * TILE_SIZE;
      const radius = Math.max(b.width, b.height) * TILE_SIZE;

      light.beginFill(0xF0C040, 0.12);
      light.drawCircle(cx, cy, radius);
      light.endFill();
      light.beginFill(0xFFE4B5, 0.08);
      light.drawCircle(cx, cy, radius * 0.6);
      light.endFill();

      light.visible = false;
      this.buildingLights.addChild(light);
    }
  }

  private gameLoop(dt: number): void {
    this.agentManager.update(dt);
    this.updateWeatherParticles(dt);
  }

  // ==================== 公开 API ====================

  onAgentClick(callback: (agentId: string) => void): void {
    this.onAgentClickCallback = callback;
  }

  syncAgents(agents: Agent[]): void {
    this.agentManager.syncAgents(agents);
  }

  updateTime(gameTime: GameTime): void {
    this.currentHour = gameTime.hour;
    this.currentWeather = gameTime.weather;
    this.updateLighting();
    this.updateWeather();
  }

  highlightAgent(agentId: string | null): void {
    this.agentManager.highlightAgent(agentId);
  }

  focusAgent(agentId: string): void {
    const pos = this.agentManager.getAgentPosition(agentId);
    if (!pos || !this.app) return;
    const sw = this.app.screen.width / this.cameraZoom;
    const sh = this.app.screen.height / this.cameraZoom;
    this.cameraX = pos.x - sw / 2;
    this.cameraY = pos.y - sh / 2;
    this.clampCamera();
    this.updateCamera();
  }

  showAgentAction(agentId: string, actionText: string): void {
    this.agentManager.showAgentBubble(agentId, actionText);
  }

  zoom(factor: number): void {
    this.cameraZoom = Math.max(0.5, Math.min(3, this.cameraZoom * factor));
    this.clampCamera();
    this.updateCamera();
  }

  resetView(viewWidth: number, viewHeight: number): void {
    this.cameraZoom = 1;
    this.cameraX = MAP_WIDTH / 2 - viewWidth / 2;
    this.cameraY = MAP_HEIGHT / 2 - viewHeight / 2;
    this.clampCamera();
    this.updateCamera();
  }

  resize(width: number, height: number): void {
    if (!this.app) return;
    this.app.renderer.resize(width, height);
    this.app.stage.hitArea = new PIXI.Rectangle(0, 0, width, height);
    this.clampCamera();
    this.updateCamera();
  }

  destroy(): void {
    this.agentManager?.destroy();
    this.app?.destroy(true, { children: true });
    this.app = null;
  }

  // ==================== 光照系统 ====================

  private updateLighting(): void {
    const { brightness, tint } = getDaylightFactor(this.currentHour);

    this.lightOverlay.clear();
    if (brightness < 1.0) {
      const color = tint === 0xFFFFFF ? 0x000033 : tint;
      const alpha = (1 - brightness) * 0.6;
      this.lightOverlay.beginFill(color, alpha);
      this.lightOverlay.drawRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
      this.lightOverlay.endFill();
    }

    const isNight = this.currentHour < 6 || this.currentHour > 19;
    for (const child of this.buildingLights.children) {
      child.visible = isNight;
    }
  }

  // ==================== 天气系统 ====================

  private updateWeather(): void {
    this.clearWeatherParticles();

    const effect = WEATHER_EFFECTS[this.currentWeather];
    if (!effect.particleType) return;

    if (effect.particleType === 'rain') {
      this.createRainParticles();
    } else if (effect.particleType === 'fog') {
      this.createFogParticles();
    }
  }

  private clearWeatherParticles(): void {
    for (const drop of this.rainDrops) drop.destroy();
    this.rainDrops = [];
    for (const fog of this.fogSprites) fog.destroy();
    this.fogSprites = [];
    this.weatherLayer.removeChildren();
  }

  private createRainParticles(): void {
    if (!this.app) return;
    const count = this.currentWeather === 'stormy' ? 200 : 100;
    const sw = this.app.screen.width;
    const sh = this.app.screen.height;

    for (let i = 0; i < count; i++) {
      const drop = new PIXI.Graphics();
      drop.beginFill(0x8888CC, 0.5);
      drop.drawRect(0, 0, 1, 6);
      drop.endFill();
      drop.position.set(Math.random() * sw, Math.random() * sh);
      this.weatherLayer.addChild(drop);
      this.rainDrops.push(drop);
    }
  }

  private createFogParticles(): void {
    if (!this.app) return;
    const count = 20;
    const sw = this.app.screen.width;
    const sh = this.app.screen.height;

    for (let i = 0; i < count; i++) {
      const fog = new PIXI.Graphics();
      const radius = 40 + Math.random() * 60;
      fog.beginFill(0xCCCCCC, 0.08 + Math.random() * 0.06);
      fog.drawCircle(0, 0, radius);
      fog.endFill();
      fog.position.set(Math.random() * sw, Math.random() * sh);
      this.weatherLayer.addChild(fog);
      this.fogSprites.push(fog);
    }
  }

  private updateWeatherParticles(_dt: number): void {
    if (!this.app) return;
    const sh = this.app.screen.height;
    const sw = this.app.screen.width;

    for (const drop of this.rainDrops) {
      drop.y += 4 + Math.random() * 2;
      drop.x -= 1;
      if (drop.y > sh) {
        drop.y = -10;
        drop.x = Math.random() * sw;
      }
    }

    for (const fog of this.fogSprites) {
      fog.x += 0.3 + Math.random() * 0.2;
      if (fog.x > sw + 80) {
        fog.x = -80;
      }
    }
  }
}
