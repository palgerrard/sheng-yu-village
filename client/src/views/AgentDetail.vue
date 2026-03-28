<template>
  <div class="h-screen flex flex-col bg-pal-dark overflow-hidden">
    <!-- 顶部 -->
    <header class="flex items-center gap-2 md:gap-4 px-3 md:px-4 py-2 bg-pal-navy border-b border-pal-blue/30">
      <button @click="router.back()" class="text-pal-muted hover:text-pal-cream transition-colors shrink-0 text-sm md:text-base">
        ← <span class="hidden sm:inline">返回村庄</span>
      </button>
      <div v-if="agent" class="flex items-center gap-2 md:gap-3 min-w-0">
        <AgentAvatar v-if="agent" :agent="agent" />
        <div class="min-w-0">
          <h2 class="text-base md:text-lg font-bold truncate">{{ agent.name }}</h2>
          <span class="text-xs" :class="agent.type === 'npc' ? 'text-pal-gold' : 'text-pal-green'">
            {{ agent.type === 'npc' ? 'NPC' : '玩家' }} · {{ agent.age }}岁 · {{ agent.gender === 'male' ? '男' : '女' }}
          </span>
        </div>
      </div>
      <div v-else class="text-pal-muted">加载中...</div>
    </header>

    <div v-if="agent" class="flex-1 overflow-y-auto px-3 md:px-4 py-3 space-y-3 md:space-y-4">
      <!-- 属性面板 -->
      <div class="bg-pal-navy rounded-lg p-3 md:p-4">
        <div class="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
          <AttributeBar label="💰 金币" :value="agent.money" :max="5000" color="gold" unit="文" />
          <AttributeBar label="❤ 精力" :value="agent.status.energy" :max="100" color="red" />
          <AttributeBar label="🍞 饱食" :value="100 - agent.status.hunger" :max="100" color="orange" />
          <AttributeBar label="😊 心情" :value="agent.status.mood" :max="100" color="green" />
          <AttributeBar label="💪 健康" :value="agent.status.health" :max="100" color="blue" />
          <AttributeBar label="⭐ 声望" :value="agent.reputation" :min="-100" :max="100" color="purple" />
        </div>
        <div class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-pal-muted">
          <span>📍 {{ agent.location }}</span>
          <span>🏠 {{ agent.home }}</span>
          <span>📅 第{{ agent.dayJoined }}天入住</span>
        </div>
      </div>

      <!-- Tab 切换（移动端可横向滚动） -->
      <div class="flex gap-1 border-b border-pal-blue/20 overflow-x-auto scrollbar-hide -mx-3 px-3 md:mx-0 md:px-0">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          @click="activeTab = tab.key"
          class="px-3 py-2 text-sm transition-colors whitespace-nowrap shrink-0"
          :class="activeTab === tab.key ? 'text-pal-gold border-b-2 border-pal-gold' : 'text-pal-muted hover:text-pal-cream'"
        >
          {{ tab.label }}
        </button>
        <button
          v-if="agent.type === 'player'"
          @click="showCompare"
          class="ml-auto text-xs text-pal-muted hover:text-pal-cream transition-colors shrink-0"
        >
          对比视图 ⟷
        </button>
      </div>

      <!-- Tab 内容 -->
      <div class="min-h-[300px]">
        <div v-if="activeTab === 'actions'" class="space-y-1">
          <div v-for="(event, i) in actionEvents" :key="i" class="text-sm py-1">
            <span class="text-pal-muted text-xs">第{{ event.day }}天 {{ event.timeOfDay }}</span>
            <span class="text-pal-text">{{ event.content }}</span>
          </div>
          <div v-if="actionEvents.length === 0" class="text-center text-pal-muted py-4 text-sm">暂无行为记录</div>
        </div>

        <div v-else-if="activeTab === 'dialogues'" class="space-y-2">
          <div v-for="(event, i) in dialogueEvents" :key="i" class="bg-pal-navy/50 rounded p-2">
            <div class="text-xs text-pal-muted mb-1">第{{ event.day }}天 · {{ event.timeOfDay }} · {{ event.location }}</div>
            <div class="text-sm text-pal-text">💬 {{ event.metadata?.content ?? event.content }}</div>
            <div class="text-xs text-pal-muted mt-1" v-if="event.metadata?.emotion">[{{ event.metadata.emotion }}]</div>
          </div>
          <div v-if="dialogueEvents.length === 0" class="text-center text-pal-muted py-4 text-sm">暂无对话记录</div>
        </div>

        <div v-else-if="activeTab === 'reasoning'" class="space-y-2">
          <div v-for="(event, i) in reasoningEvents" :key="i" class="bg-purple-900/20 border border-purple-500/20 rounded p-2">
            <div class="text-xs text-pal-muted mb-1">第{{ event.day }}天 {{ event.timeOfDay }}</div>
            <div class="text-sm text-purple-300 italic">💭 {{ event.content }}</div>
          </div>
          <div v-if="reasoningEvents.length === 0" class="text-center text-pal-muted py-4 text-sm">暂无内心独白</div>
        </div>

        <div v-else-if="activeTab === 'memory'" class="space-y-1">
          <div v-for="(mem, i) in memories" :key="i" class="text-sm py-1">
            <span class="text-yellow-400">★ 重要度 {{ mem.importance }}</span>
            <span class="text-pal-muted text-xs ml-2">第{{ mem.day }}天</span>
            <div class="text-pal-text">{{ mem.whatHappened }}</div>
          </div>
          <div v-if="memories.length === 0" class="text-center text-pal-muted py-4 text-sm">暂无记忆</div>
        </div>

        <div v-else-if="activeTab === 'relationships'" class="space-y-2">
          <div v-for="(rel, targetId) in relationships" :key="targetId" class="flex items-center gap-3 bg-pal-navy/50 rounded p-2">
            <AgentAvatar :agent="{ id: targetId as string, name: rel.impression || targetId as string, type: 'npc', gender: 'male', status: { health: 100, energy: 100, mood: 50, hunger: 0 } }" />
            <div class="flex-1">
              <div class="text-sm text-pal-cream">{{ (rel as any).name ?? targetId }}</div>
              <div class="text-xs text-pal-muted">信任: <span :class="rel.trust >= 0 ? 'text-green-400' : 'text-red-400'">{{ rel.trust }}</span> · {{ rel.interactions }} 次互动</div>
            </div>
          </div>
          <div v-if="Object.keys(relationships).length === 0" class="text-center text-pal-muted py-4 text-sm">暂无关系记录</div>
        </div>
      </div>

      <!-- 玩家 Agent 的主人指令 -->
      <div v-if="agent.type === 'player'" class="bg-pal-navy rounded-lg p-4">
        <h3 class="text-sm font-bold text-pal-red mb-2">📨 主人指令</h3>
        <div v-if="directives.length > 0" class="space-y-2">
          <div v-for="d in directives" :key="d.id" class="text-sm bg-pal-dark rounded p-2">
            <div class="text-pal-text">"{{ d.content }}"</div>
            <div class="flex gap-2 text-xs mt-1">
              <span :class="d.priority === 'high' ? 'text-red-400' : d.priority === 'medium' ? 'text-yellow-400' : 'text-pal-muted'">
                {{ d.priority }}
              </span>
              <span v-if="d.agentResponse" :class="d.agentResponse.accepted ? 'text-green-400' : 'text-red-400'">
                {{ d.agentResponse.accepted ? '已接受' : '已拒绝' }}：{{ d.agentResponse.reasoning }}
              </span>
            </div>
          </div>
        </div>
        <div v-else class="text-sm text-pal-muted">暂无指令</div>
      </div>

      <!-- 背包 -->
      <div class="bg-pal-navy rounded-lg p-4">
        <h3 class="text-sm font-bold text-pal-cream mb-2">🎒 背包</h3>
        <div v-if="agent.inventory && agent.inventory.length > 0" class="flex flex-wrap gap-2">
          <span v-for="(item, i) in agent.inventory" :key="i" class="text-xs bg-pal-dark px-2 py-1 rounded">
            {{ item.name }} x{{ item.quantity }}
          </span>
        </div>
        <div v-else class="text-sm text-pal-muted">空空如也</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useWorldStore } from '@/stores/world';
import { fetchAgent, fetchAgentMemories, fetchDirectives } from '@/utils/api';
import AgentAvatar from '@/components/AgentAvatar.vue';
import AttributeBar from '@/components/AttributeBar.vue';
import type { Agent, WorldEvent, MemoryEntry, OwnerDirective } from '@sheng-yu-village/shared';

const router = useRouter();
const route = useRoute();
const worldStore = useWorldStore();

const agent = ref<Agent | null>(null);
const memories = ref<MemoryEntry[]>([]);
const directives = ref<OwnerDirective[]>([]);
const activeTab = ref('actions');

const tabs = [
  { key: 'actions', label: '行为记录' },
  { key: 'dialogues', label: '对话记录' },
  { key: 'reasoning', label: '内心独白' },
  { key: 'memory', label: '记忆' },
  { key: 'relationships', label: '关系' },
];

const relationships = computed(() => agent.value?.relationships ?? {});

const actionEvents = computed(() =>
  worldStore.events.filter(e => e.agentId === agent.value?.id && (e.type === 'action' || e.type === 'system'))
);

const dialogueEvents = computed(() =>
  worldStore.events.filter(e =>
    (e.agentId === agent.value?.id || e.targetId === agent.value?.id) && e.type === 'dialogue'
  )
);

const reasoningEvents = computed(() =>
  worldStore.events.filter(e => e.agentId === agent.value?.id && e.type === 'reasoning')
);

function showCompare() {
  router.push({ name: 'agent-compare' });
}

async function loadAgent() {
  const id = route.params.id as string;
  if (!id) return;
  try {
    agent.value = await fetchAgent(id);
    memories.value = await fetchAgentMemories(id);
    if (agent.value?.type === 'player') {
      directives.value = await fetchDirectives(id);
    }
  } catch (error) {
    console.error('Failed to load agent:', error);
  }
}

onMounted(loadAgent);
watch(() => route.params.id, loadAgent);
</script>
