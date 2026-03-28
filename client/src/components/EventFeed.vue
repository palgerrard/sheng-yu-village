<template>
  <div class="flex flex-col h-full">
    <div class="px-3 py-2 text-xs font-bold text-pal-gold border-b border-pal-blue/20">实时事件流</div>
    <div ref="feedRef" class="flex-1 overflow-y-auto px-3 py-2 space-y-1.5">
      <template v-for="event in reversedEvents" :key="event.id">
        <!-- 时间分隔线 -->
        <div v-if="isNewTimePeriod(event)" class="event-time-divider">
          <span class="event-time-line"></span>
          <span class="event-time-label">第{{ event.day }}天 · {{ event.timeOfDay }}</span>
          <span class="event-time-line"></span>
        </div>

        <!-- 对话事件 -->
        <div v-if="event.type === 'dialogue'" class="event-card dialogue">
          <div class="flex items-center gap-1 mb-0.5">
            <span class="event-icon">💬</span>
            <span class="text-blue-400 font-medium">{{ event.agentName }}</span>
            <span class="text-pal-muted">→</span>
            <span class="text-green-400 font-medium">{{ event.targetName }}</span>
          </div>
          <div class="text-pal-text text-sm pl-5">{{ extractDialogueContent(event) }}</div>
          <div v-if="event.location" class="text-pal-muted text-xs pl-5 mt-0.5">📍 {{ event.location }}</div>
        </div>

        <!-- 行为事件（结构化展示） -->
        <div v-else-if="event.type === 'action'" class="event-card action">
          <div class="flex items-center gap-1.5 mb-0.5">
            <span class="event-icon">{{ getToolIcon(event.metadata?.tool) }}</span>
            <span class="text-blue-400 font-medium text-xs">{{ event.agentName }}</span>
            <span class="action-tool-badge">{{ getToolLabel(event.metadata?.tool) }}</span>
          </div>
          <!-- 行为消息 -->
          <div class="text-pal-text text-sm pl-5">{{ formatActionContent(event) }}</div>
          <!-- 对话参数 -->
          <div v-if="event.metadata?.args?.person" class="text-pal-muted text-xs pl-5 mt-0.5">
            对 <span class="text-green-400">{{ event.metadata.args.person }}</span> 说话
          </div>
          <!-- 移动目标 -->
          <div v-if="event.metadata?.args?.destination" class="text-pal-muted text-xs pl-5 mt-0.5">
            前往 <span class="text-yellow-300">{{ event.metadata.args.destination }}</span>
          </div>
          <!-- 状态变化标签 -->
          <div v-if="hasStateChanges(event)" class="flex flex-wrap gap-1 pl-5 mt-1">
            <span v-for="(value, key) in getStateChanges(event)" :key="key"
                  class="state-change-tag" :class="getStateChangeClass(key as string, value)">
              {{ getStateIcon(key as string) }} {{ getStateLabel(key as string) }} {{ formatStateValue(key as string, value) }}
            </span>
          </div>
        </div>

        <!-- 内心独白 -->
        <div v-else-if="event.type === 'reasoning'" class="event-card reasoning">
          <div class="flex items-center gap-1 mb-0.5">
            <span class="event-icon">💭</span>
            <span class="text-purple-400 font-medium text-xs">{{ event.agentName }}</span>
          </div>
          <div class="text-purple-300/80 text-sm italic pl-5">{{ extractReasoning(event) }}</div>
        </div>

        <!-- 关系变化 -->
        <div v-else-if="event.type === 'relationship_change'" class="event-card relationship_change">
          <div class="flex items-center gap-1">
            <span class="event-icon">⚡</span>
            <span class="text-pal-text text-sm">{{ event.content }}</span>
          </div>
        </div>

        <!-- 主人指令 -->
        <div v-else-if="event.type === 'directive'" class="event-card directive">
          <div class="flex items-center gap-1">
            <span class="event-icon">📨</span>
            <span class="text-pal-text text-sm">{{ event.content }}</span>
          </div>
        </div>

        <!-- 系统事件 -->
        <div v-else class="event-card system">
          <div class="flex items-center gap-1">
            <span class="event-icon">🔔</span>
            <span class="text-pal-muted text-sm">{{ event.content }}</span>
          </div>
        </div>
      </template>

      <div v-if="worldStore.events.length === 0" class="text-center text-pal-muted py-8 text-sm">
        等待事件...
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue';
import { useWorldStore } from '@/stores/world';
import type { WorldEvent } from '@sheng-yu-village/shared';

const worldStore = useWorldStore();
const feedRef = ref<HTMLElement | null>(null);

const reversedEvents = computed(() => [...worldStore.events].reverse());

let lastTimePeriod = '';

function isNewTimePeriod(event: WorldEvent): boolean {
  const key = `${event.day}_${event.timeOfDay}`;
  if (key !== lastTimePeriod) {
    lastTimePeriod = key;
    return true;
  }
  return false;
}

function extractDialogueContent(event: WorldEvent): string {
  const meta = event.metadata;
  if (meta?.content) return meta.content;
  return event.content.replace(/^💬.*?：/, '');
}

function extractReasoning(event: WorldEvent): string {
  const meta = event.metadata;
  if (meta?.reasoning) return meta.reasoning;
  return event.content.replace(/^💭.*?：/, '');
}

// ==================== 工具名映射 ====================

const toolIconMap: Record<string, string> = {
  eat: '🍜', rest: '😴', sleep: '🛏️', move_to: '🚶', talk_to: '🗣️',
  work: '⚒️', fish: '🎣', farm: '🌾', mine: '⛏️', craft: '🔨',
  trade: '💰', buy: '🛒', sell: '💸', give: '🎁', steal: '🗡️',
  explore: '🧭', meditate: '🧘', practice: '⚔️', read: '📖', write: '✍️',
  cook: '🍳', gather: '🌿', hunt: '🏹', heal: '💊', pray: '🙏',
  sing: '🎵', dance: '💃', gamble: '🎲',
};

const toolLabelMap: Record<string, string> = {
  eat: '进食', rest: '休息', sleep: '睡觉', move_to: '移动', talk_to: '对话',
  work: '工作', fish: '钓鱼', farm: '耕种', mine: '挖矿', craft: '制作',
  trade: '交易', buy: '购买', sell: '出售', give: '赠予', steal: '偷窃',
  explore: '探索', meditate: '冥想', practice: '练功', read: '阅读', write: '写作',
  cook: '烹饪', gather: '采集', hunt: '打猎', heal: '治疗', pray: '祈祷',
  sing: '唱歌', dance: '跳舞', gamble: '赌博',
};

function getToolIcon(tool?: string): string {
  return tool ? (toolIconMap[tool] ?? '🔧') : '🔧';
}

function getToolLabel(tool?: string): string {
  return tool ? (toolLabelMap[tool] ?? tool) : '行为';
}

// ==================== 行为内容格式化 ====================

function formatActionContent(event: WorldEvent): string {
  // 优先使用 metadata.result.message（结构化数据）
  const msg = event.metadata?.result?.message;
  if (msg && typeof msg === 'string') return msg;

  // 如果 content 是友好文本就直接用
  const content = event.content ?? '';
  // 检测旧格式：tool({...}) → {"success":...} 或纯 JSON
  if (content.includes('→') && content.includes('"success"')) {
    // 尝试从 → 后面提取 JSON 并解析 message
    const arrowIdx = content.indexOf('→');
    const jsonPart = content.substring(arrowIdx + 1).trim();
    try {
      const parsed = JSON.parse(jsonPart);
      if (parsed.message) return parsed.message;
    } catch { /* 解析失败就用原文 */ }
  }

  return content;
}

// ==================== 状态变化辅助 ====================

function hasStateChanges(event: WorldEvent): boolean {
  const changes = event.metadata?.result?.stateChanges;
  return changes && Object.keys(changes).length > 0;
}

function getStateChanges(event: WorldEvent): Record<string, number> {
  return event.metadata?.result?.stateChanges ?? {};
}

const stateIconMap: Record<string, string> = {
  energy: '⚡', hunger: '🍖', mood: '😊', health: '❤️', money: '💰', location: '📍',
};

const stateLabelMap: Record<string, string> = {
  energy: '精力', hunger: '饥饿', mood: '心情', health: '生命', money: '金钱', location: '位置',
};

function getStateIcon(key: string): string {
  return stateIconMap[key] ?? '📊';
}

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

// 自动滚动到底部
watch(() => worldStore.events.length, async () => {
  await nextTick();
  if (feedRef.value) {
    feedRef.value.scrollTop = feedRef.value.scrollHeight;
  }
});
</script>
