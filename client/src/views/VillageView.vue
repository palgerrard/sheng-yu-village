<template>
  <div class="h-screen flex flex-col bg-pal-dark overflow-hidden">
    <!-- 顶部栏 -->
    <header class="flex items-center justify-between px-2 md:px-4 py-2 bg-pal-navy border-b border-pal-blue/30">
      <h1 class="font-pixel-title text-pal-gold text-sm md:text-base shrink-0">盛渔村</h1>
      <div class="flex items-center gap-2 md:gap-4 text-xs md:text-sm min-w-0">
        <span class="text-pal-cream truncate">{{ worldStore.timeDisplay }}</span>
        <span class="text-pal-muted hidden sm:inline">人口 {{ worldStore.agents.length }}/20</span>
        <div class="flex gap-1">
          <button
            v-for="s in [1, 2, 4]"
            :key="s"
            @click="setSpeed(s)"
            class="px-1.5 md:px-2 py-0.5 rounded text-xs transition-colors"
            :class="worldStore.speed === s ? 'bg-pal-gold text-pal-dark' : 'bg-pal-gray text-pal-muted hover:bg-pal-blue'"
          >
            {{ s }}x
          </button>
        </div>
        <span v-if="!worldStore.isConnected" class="text-pal-red text-xs">● 离线</span>
        <span v-else class="text-pal-green text-xs">● 在线</span>
      </div>
    </header>

    <!-- 桌面端：三栏布局 -->
    <div class="flex-1 hidden md:flex overflow-hidden">
      <!-- 左栏：Agent 列表 -->
      <aside class="w-56 border-r border-pal-blue/30 flex flex-col">
        <AgentList />
      </aside>

      <!-- 中栏：像素地图 -->
      <main class="flex-1 flex flex-col">
        <VillageMap />
      </main>

      <!-- 右栏：事件流 -->
      <aside class="w-80 border-l border-pal-blue/30 flex flex-col">
        <EventFeed />
      </aside>
    </div>

    <!-- 移动端：单面板 + 底部 Tab -->
    <div class="flex-1 flex flex-col md:hidden overflow-hidden">
      <!-- 内容区域 -->
      <div class="flex-1 overflow-hidden relative">
        <div v-show="mobileTab === 'map'" class="absolute inset-0 flex flex-col">
          <VillageMap />
        </div>
        <div v-show="mobileTab === 'agents'" class="absolute inset-0 flex flex-col overflow-y-auto">
          <AgentList />
        </div>
        <div v-show="mobileTab === 'events'" class="absolute inset-0 flex flex-col overflow-y-auto">
          <EventFeed />
        </div>
      </div>

      <!-- 底部 Tab 栏 -->
      <nav class="flex border-t border-pal-blue/30 bg-pal-navy safe-area-bottom">
        <button
          v-for="tab in mobileTabs"
          :key="tab.key"
          @click="mobileTab = tab.key"
          class="flex-1 flex flex-col items-center gap-0.5 py-2 transition-colors"
          :class="mobileTab === tab.key ? 'text-pal-gold' : 'text-pal-muted'"
        >
          <span class="text-lg leading-none">{{ tab.icon }}</span>
          <span class="text-[10px]">{{ tab.label }}</span>
          <span
            v-if="tab.key === 'events' && unreadEvents > 0"
            class="absolute -top-1 right-1/4 min-w-[16px] h-4 px-1 rounded-full bg-pal-red text-white text-[10px] flex items-center justify-center"
          >{{ unreadEvents > 99 ? '99+' : unreadEvents }}</span>
        </button>
      </nav>
    </div>

    <!-- 底部栏（仅桌面端） -->
    <footer class="hidden md:flex px-4 py-1.5 bg-pal-navy border-t border-pal-blue/30 text-xs text-pal-muted items-center gap-6">
      <span>村庄总资产: {{ totalMoney }} 文</span>
      <span>今日交易: {{ todayEvents.filter(e => e.type === 'dialogue').length }}</span>
      <span>店铺: {{ worldStore.shops.length }} 家</span>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useWorldStore } from '@/stores/world';
import AgentList from '@/components/AgentList.vue';
import VillageMap from '@/views/VillageMap.vue';
import EventFeed from '@/components/EventFeed.vue';

const worldStore = useWorldStore();

// 移动端 Tab 状态
const mobileTab = ref<'map' | 'agents' | 'events'>('map');
const lastSeenEventCount = ref(0);

const mobileTabs = [
  { key: 'map' as const, icon: '🗺️', label: '地图' },
  { key: 'agents' as const, icon: '👥', label: '角色' },
  { key: 'events' as const, icon: '📜', label: '事件' },
];

// 未读事件计数
const unreadEvents = computed(() => {
  if (mobileTab.value === 'events') return 0;
  return Math.max(0, worldStore.events.length - lastSeenEventCount.value);
});

// 切换到事件 Tab 时清除未读
watch(mobileTab, (tab) => {
  if (tab === 'events') {
    lastSeenEventCount.value = worldStore.events.length;
  }
});

const totalMoney = computed(() =>
  worldStore.agents.reduce((sum, a) => sum + a.money, 0)
);

const todayEvents = computed(() =>
  worldStore.events.filter(e => e.day === worldStore.gameTime.day)
);

function setSpeed(s: number) {
  worldStore.speed = s;
}
</script>
