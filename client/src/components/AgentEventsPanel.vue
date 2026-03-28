<template>
  <div v-if="agentId" class="space-y-2">
    <template v-for="event in filteredEvents" :key="event.id">
      <!-- 对话 -->
      <div v-if="event.type === 'dialogue'" class="event-card dialogue">
        <div class="text-xs text-pal-muted">{{ event.timeOfDay }} · {{ event.location }}</div>
        <div v-if="event.agentId === agentId" class="text-blue-300">
          💬 我 → {{ event.targetName }}：{{ event.metadata?.content ?? '' }}
        </div>
        <div v-else class="text-green-300">
          💬 {{ event.agentName }} → 我：{{ event.metadata?.content ?? '' }}
        </div>
        <div v-if="event.metadata?.emotion" class="text-xs text-pal-muted mt-1">[{{ event.metadata.emotion }}]</div>
      </div>

      <!-- 内心独白 -->
      <div v-else-if="event.type === 'reasoning' && event.agentId === agentId" class="event-card reasoning">
        <div class="text-xs text-pal-muted">{{ event.timeOfDay }}</div>
        <div class="text-purple-300 italic">💭 {{ event.content }}</div>
      </div>

      <!-- 行为（结构化展示） -->
      <div v-else-if="event.type === 'action' && event.agentId === agentId" class="event-card action">
        <div class="flex items-center gap-1.5 mb-0.5">
          <span class="text-xs text-pal-muted">{{ event.timeOfDay }}</span>
          <span v-if="event.metadata?.tool" class="action-tool-badge">{{ getToolLabel(event.metadata.tool) }}</span>
        </div>
        <div class="text-pal-text text-sm">{{ formatActionContent(event) }}</div>
        <div v-if="hasStateChanges(event)" class="flex flex-wrap gap-1 mt-1">
          <span v-for="(value, key) in getStateChanges(event)" :key="key"
                class="state-change-tag" :class="getStateChangeClass(key as string, value)">
            {{ getStateLabel(key as string) }} {{ formatStateValue(key as string, value) }}
          </span>
        </div>
      </div>
    </template>

    <div v-if="filteredEvents.length === 0" class="text-center text-pal-muted py-4 text-sm">
      选择一个 Agent 查看事件
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useWorldStore } from '@/stores/world';
import type { WorldEvent } from '@sheng-yu-village/shared';

const props = defineProps<{ agentId: string }>();
const worldStore = useWorldStore();

const filteredEvents = computed(() =>
  worldStore.events.filter(e =>
    e.agentId === props.agentId || e.targetId === props.agentId
  ).slice(-50)
);

const toolLabelMap: Record<string, string> = {
  eat: '进食', rest: '休息', sleep: '睡觉', move_to: '移动', talk_to: '对话',
  work: '工作', fish: '钓鱼', farm: '耕种', mine: '挖矿', craft: '制作',
  trade: '交易', buy: '购买', sell: '出售', give: '赠予', steal: '偷窃',
  explore: '探索', meditate: '冥想', practice: '练功', read: '阅读', write: '写作',
  cook: '烹饪', gather: '采集', hunt: '打猎', heal: '治疗', pray: '祈祷',
  sing: '唱歌', dance: '跳舞', gamble: '赌博',
};

function getToolLabel(tool?: string): string {
  return tool ? (toolLabelMap[tool] ?? tool) : '行为';
}

function formatActionContent(event: WorldEvent): string {
  const msg = event.metadata?.result?.message;
  if (msg && typeof msg === 'string') return msg;
  const content = event.content ?? '';
  if (content.includes('→') && content.includes('"success"')) {
    const arrowIdx = content.indexOf('→');
    const jsonPart = content.substring(arrowIdx + 1).trim();
    try {
      const parsed = JSON.parse(jsonPart);
      if (parsed.message) return parsed.message;
    } catch { /* ignore */ }
  }
  return content;
}

function hasStateChanges(event: WorldEvent): boolean {
  const changes = event.metadata?.result?.stateChanges;
  return changes && Object.keys(changes).length > 0;
}

function getStateChanges(event: WorldEvent): Record<string, number> {
  return event.metadata?.result?.stateChanges ?? {};
}

const stateLabelMap: Record<string, string> = {
  energy: '⚡精力', hunger: '🍖饥饿', mood: '😊心情', health: '❤️生命', money: '💰金钱', location: '📍位置',
};

function getStateLabel(key: string): string {
  return stateLabelMap[key] ?? key;
}

function formatStateValue(key: string, value: any): string {
  if (key === 'location') return String(value);
  if (key === 'money') return String(value) + '文';
  return String(value);
}

function getStateChangeClass(key: string, value: any): string {
  if (key === 'location') return 'tag-neutral';
  if (key === 'money') return 'tag-gold';
  const num = Number(value);
  if (num >= 80) return 'tag-good';
  if (num >= 40) return 'tag-warn';
  return 'tag-danger';
}
</script>
