<template>
  <router-view />
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import { useWorldStore } from '@/stores/world';

const worldStore = useWorldStore();

onMounted(() => {
  worldStore.initialize();
});
</script>

<style>
/* 全局动画 */
@keyframes fadeIn {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}

.fade-in {
  animation: fadeIn 0.3s ease-out;
}

/* 像素字体（仅用于标题） */
.font-pixel-title {
  font-family: 'Press Start 2P', cursive;
  font-size: 12px;
  letter-spacing: 1px;
}
</style>
