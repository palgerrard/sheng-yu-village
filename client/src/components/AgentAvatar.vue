<template>
  <div
    class="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border-2 shrink-0"
    :style="{ backgroundColor: bgColor, borderColor: borderColor, color: textColor }"
    :title="agent.name ?? ''"
  >
    {{ (agent.name ?? '?').charAt(0) }}
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { Agent } from '@sheng-yu-village/shared';

const props = defineProps<{
  agent: Partial<Pick<Agent, 'id' | 'name' | 'type' | 'gender' | 'status'>>;
}>();

const bgColor = computed(() => {
  switch (props.agent.id) {
    case 'lixiaoyao': return '#3b82f6';      // 蓝
    case 'lidaniang': return '#ef4444';       // 红
    case 'zhaolinger': return '#a855f7';      // 紫
    case 'linyueru': return '#ec4899';        // 粉
    case 'anu': return '#f59e0b';             // 黄
    case 'wangxiaohu': return '#22c55e';      // 绿
    case 'dingxianglan': return '#14b8a6';    // 青
    case 'dingxiulan': return '#f97316';      // 橙
    case 'huangfuying': return '#6b7280';     // 灰
    case 'hongdaifu': return '#84cc16';       // 黄绿
    case 'laowang': return '#78716c';         // 棕
    default: return '#6366f1';                // 靛蓝（玩家）
  }
});

const borderColor = computed(() => {
  return props.agent.type === 'player' ? '#22c55e' : bgColor.value;
});

const textColor = computed(() => '#ffffff');
</script>
