<template>
  <div class="p-2">
    <div class="text-center mb-1">
      {{ label }}
    </div>
    <div class="h-2 bg-pal-dark rounded-full overflow-hidden">
      <div
        class="h-full rounded-full transition-all duration-300"
        :style="{ width: `${percentage}%`, backgroundColor: colorValue }"
      ></div>
    </div>
    <div class="text-right text-xs mt-0.5" :style="{ color: colorValue }">
      {{ displayValue }}{{ unit ? ` ${unit}` : '' }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  label: string;
  value: number;
  max?: number;
  min?: number;
  color?: string;
  unit?: string;
}>();

const maxVal = computed(() => props.max ?? 100);
const minVal = computed(() => props.min ?? 0);
const percentage = computed(() => {
  const range = maxVal.value - minVal.value;
  if (range === 0) return 50;
  return Math.max(0, Math.min(100, ((props.value - minVal.value) / range) * 100));
});

const displayValue = computed(() => {
  if (props.value >= 1000) return Math.floor(props.value).toLocaleString();
  return Math.floor(props.value);
});

const colorMap: Record<string, string> = {
  gold: '#f0c040',
  red: '#ef4444',
  orange: '#f97316',
  green: '#22c55e',
  blue: '#3b82f6',
  purple: '#a855f7',
};

const colorValue = computed(() => {
  if (props.color && colorMap[props.color]) return colorMap[props.color];
  return '#6b7280';
});
</script>
