<template>
  <div class="flex-1 relative bg-pal-dark overflow-hidden">
    <!-- PixiJS Canvas 容器 -->
    <div ref="mapContainer" class="w-full h-full"></div>

    <!-- 地图 HUD 叠加层 -->
    <div class="absolute top-2 md:top-3 left-2 md:left-3 flex flex-col gap-2 pointer-events-none">
      <!-- 缩放控制 -->
      <div class="pointer-events-auto flex flex-col gap-1">
        <button
          @click="zoomIn"
          class="w-8 h-8 md:w-7 md:h-7 bg-pal-navy/80 border border-pal-blue/40 rounded text-pal-cream text-sm hover:bg-pal-blue/60 active:bg-pal-blue/80 transition-colors"
          title="放大"
        >+</button>
        <button
          @click="zoomOut"
          class="w-8 h-8 md:w-7 md:h-7 bg-pal-navy/80 border border-pal-blue/40 rounded text-pal-cream text-sm hover:bg-pal-blue/60 active:bg-pal-blue/80 transition-colors"
          title="缩小"
        >-</button>
        <button
          @click="resetView"
          class="w-8 h-8 md:w-7 md:h-7 bg-pal-navy/80 border border-pal-blue/40 rounded text-pal-cream text-[10px] hover:bg-pal-blue/60 active:bg-pal-blue/80 transition-colors"
          title="重置视角"
        >R</button>
      </div>
    </div>

    <!-- 右下角提示（仅桌面端） -->
    <div class="absolute bottom-3 right-3 pointer-events-none hidden md:block">
      <div class="bg-pal-navy/80 border border-pal-blue/30 rounded px-3 py-2">
        <div class="text-[10px] text-pal-muted space-y-0.5">
          <div>拖拽平移 / 滚轮缩放</div>
          <div>点击角色查看详情</div>
        </div>
      </div>
    </div>

    <!-- 底部 Agent 位置快览（桌面端完整版 / 移动端精简版） -->
    <div class="absolute bottom-2 md:bottom-3 left-2 md:left-3 pointer-events-none">
      <div class="bg-pal-navy/80 border border-pal-blue/30 rounded px-2 md:px-3 py-1.5 md:py-2 max-w-[200px] md:max-w-xs">
        <div class="text-[10px] text-pal-gold mb-1 font-medium">角色位置</div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-0.5">
          <div
            v-for="agent in worldStore.agents.slice(0, isMobile ? 6 : 12)"
            :key="agent.id"
            class="flex items-center gap-1 cursor-pointer pointer-events-auto hover:text-pal-gold transition-colors"
            @click="focusOnAgent(agent.id)"
          >
            <span
              class="w-2 h-2 rounded-full shrink-0"
              :style="{ backgroundColor: getAgentColor(agent.id) }"
            ></span>
            <span class="text-[10px] text-pal-cream truncate">{{ agent.name }}</span>
            <span class="text-[9px] text-pal-muted truncate hidden md:inline">{{ agent.location }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 加载中状态 -->
    <div v-if="isLoading" class="absolute inset-0 flex items-center justify-center bg-pal-dark/80 z-10">
      <div class="text-center">
        <div class="font-pixel text-pal-gold text-sm mb-2 animate-pulse">加载中...</div>
        <div class="text-xs text-pal-muted">正在生成像素地图</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, nextTick, computed } from 'vue';
import { useRouter } from 'vue-router';
import { useWorldStore } from '@/stores/world';
import { VillageMapEngine } from '@/pixi/village-map-engine';
import { AGENT_COLORS, DEFAULT_AGENT_COLOR } from '@/pixi/map-config';

const worldStore = useWorldStore();
const router = useRouter();

const mapContainer = ref<HTMLElement | null>(null);
const isLoading = ref(true);
const windowWidth = ref(window.innerWidth);

const isMobile = computed(() => windowWidth.value < 768);

let engine: VillageMapEngine | null = null;
let resizeObserver: ResizeObserver | null = null;

function handleWindowResize() {
  windowWidth.value = window.innerWidth;
}

// ==================== 生命周期 ====================

onMounted(async () => {
  window.addEventListener('resize', handleWindowResize);
  await nextTick();
  if (!mapContainer.value) return;

  try {
    engine = new VillageMapEngine();
    await engine.init(mapContainer.value);

    // 设置 Agent 点击 → 跳转详情页
    engine.onAgentClick((agentId) => {
      worldStore.selectAgent(agentId);
      router.push({ name: 'agent-detail', params: { id: agentId } });
    });

    // 首次同步 Agent 数据
    if (worldStore.agents.length > 0) {
      engine.syncAgents(worldStore.agents);
    }

    // 首次同步时间
    engine.updateTime(worldStore.gameTime);

    isLoading.value = false;

    // 监听容器大小变化
    resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        engine?.resize(width, height);
      }
    });
    resizeObserver.observe(mapContainer.value);
  } catch (err) {
    console.error('[VillageMap] PixiJS 初始化失败:', err);
    isLoading.value = false;
  }
});

onUnmounted(() => {
  window.removeEventListener('resize', handleWindowResize);
  resizeObserver?.disconnect();
  engine?.destroy();
  engine = null;
});

// ==================== 数据监听 ====================

// 监听 Agent 列表变化
watch(
  () => worldStore.agents,
  (agents) => {
    engine?.syncAgents(agents);
  },
  { deep: true },
);

// 监听游戏时间变化（光照/天气）
watch(
  () => worldStore.gameTime,
  (time) => {
    engine?.updateTime(time);
  },
  { deep: true },
);

// 监听选中 Agent
watch(
  () => worldStore.selectedAgentId,
  (agentId) => {
    engine?.highlightAgent(agentId);
    if (agentId) {
      engine?.focusAgent(agentId);
    }
  },
);

// 监听 Agent 行为事件，显示气泡
watch(
  () => worldStore.events.length,
  () => {
    const latest = worldStore.events[worldStore.events.length - 1];
    if (latest && latest.agentId && (latest.type === 'action' || latest.type === 'dialogue')) {
      const shortText = latest.content.length > 20
        ? latest.content.substring(0, 20) + '...'
        : latest.content;
      engine?.showAgentAction(latest.agentId, shortText);
    }
  },
);

// ==================== 操作方法 ====================

function zoomIn(): void {
  engine?.zoom(1.2);
}

function zoomOut(): void {
  engine?.zoom(1 / 1.2);
}

function resetView(): void {
  const w = mapContainer.value?.clientWidth ?? 800;
  const h = mapContainer.value?.clientHeight ?? 600;
  engine?.resetView(w, h);
}

function focusOnAgent(agentId: string): void {
  engine?.highlightAgent(agentId);
  engine?.focusAgent(agentId);
  worldStore.selectAgent(agentId);
}

function getAgentColor(agentId: string): string {
  const color = AGENT_COLORS[agentId] ?? DEFAULT_AGENT_COLOR;
  return '#' + color.toString(16).padStart(6, '0');
}
</script>
