<template>
  <div class="h-screen flex flex-col bg-pal-dark overflow-hidden">
    <header class="flex items-center gap-2 md:gap-4 px-3 md:px-4 py-2 bg-pal-navy border-b border-pal-blue/30">
      <button @click="router.back()" class="text-pal-muted hover:text-pal-cream transition-colors shrink-0 text-sm md:text-base">
        ← <span class="hidden sm:inline">返回村庄</span>
      </button>
      <h2 class="text-base md:text-lg font-bold text-pal-gold shrink-0">对比视图</h2>
      <span class="text-xs text-pal-muted hidden sm:inline truncate">同时查看两个 Agent 对同一段互动的不同视角</span>
    </header>

    <!-- 移动端：Tab 切换 / 桌面端：左右并排 -->
    <div class="flex md:hidden items-center gap-2 px-3 py-2 border-b border-pal-blue/20">
      <button
        @click="compareMobileTab = 'left'"
        class="flex-1 py-1.5 rounded text-xs text-center transition-colors"
        :class="compareMobileTab === 'left' ? 'bg-pal-blue text-pal-gold' : 'bg-pal-gray text-pal-muted'"
      >Agent A</button>
      <button
        @click="compareMobileTab = 'right'"
        class="flex-1 py-1.5 rounded text-xs text-center transition-colors"
        :class="compareMobileTab === 'right' ? 'bg-pal-blue text-pal-gold' : 'bg-pal-gray text-pal-muted'"
      >Agent B</button>
    </div>

    <div class="flex-1 flex flex-col md:flex-row overflow-hidden">
      <!-- 左侧 Agent -->
      <div class="flex-1 flex flex-col border-r border-pal-blue/20" :class="{ 'hidden md:flex': compareMobileTab !== 'left' }">
        <div class="px-3 py-2 border-b border-pal-blue/20">
          <select v-model="leftAgentId" class="bg-pal-dark text-pal-cream rounded px-2 py-1 text-sm w-full">
            <option value="">选择 Agent...</option>
            <option v-for="agent in worldStore.agents" :key="agent.id" :value="agent.id">
              {{ agent.name }} ({{ agent.type === 'npc' ? 'NPC' : '玩家' }})
            </option>
          </select>
        </div>
        <div class="flex-1 overflow-y-auto p-3 space-y-2">
          <AgentEventsPanel :agentId="leftAgentId" />
        </div>
      </div>

      <!-- 右侧 Agent -->
      <div class="flex-1 flex flex-col" :class="{ 'hidden md:flex': compareMobileTab !== 'right' }">
        <div class="px-3 py-2 border-b border-pal-blue/20">
          <select v-model="rightAgentId" class="bg-pal-dark text-pal-cream rounded px-2 py-1 text-sm w-full">
            <option value="">选择 Agent...</option>
            <option v-for="agent in worldStore.agents" :key="agent.id" :value="agent.id">
              {{ agent.name }} ({{ agent.type === 'npc' ? 'NPC' : '玩家' }})
            </option>
          </select>
        </div>
        <div class="flex-1 overflow-y-auto p-3 space-y-2">
          <AgentEventsPanel :agentId="rightAgentId" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useWorldStore } from '@/stores/world';
import AgentEventsPanel from '@/components/AgentEventsPanel.vue';

const router = useRouter();
const worldStore = useWorldStore();

const leftAgentId = ref(worldStore.selectedAgentId ?? '');
const rightAgentId = ref('');
const compareMobileTab = ref<'left' | 'right'>('left');
</script>
