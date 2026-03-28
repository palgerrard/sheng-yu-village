<template>
  <div class="flex flex-col h-full">
    <div class="px-3 py-2 text-xs font-bold text-pal-gold border-b border-pal-blue/20">NPC 角色</div>
    <div class="flex-1 overflow-y-auto">
      <div
        v-for="agent in worldStore.npcAgents"
        :key="agent.id"
        @click="goToAgent(agent.id)"
        class="flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-pal-blue/20 transition-colors"
        :class="{ 'bg-pal-blue/10': worldStore.selectedAgentId === agent.id }"
      >
        <AgentAvatar :agent="agent" />
        <div class="min-w-0 flex-1">
          <div class="text-sm truncate" :class="getTextColor(agent)">{{ agent.name }}</div>
          <div class="text-xs text-pal-muted truncate">{{ agent.location }}</div>
        </div>
        <div class="flex flex-col items-end gap-0.5">
          <div class="flex items-center gap-1">
            <span v-if="agent.status.energy < 20" class="text-xs text-red-400" title="精力低">💤</span>
            <span v-if="agent.status.hunger > 70" class="text-xs text-yellow-400" title="饥饿">🍞</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 玩家 Agent 区域 -->
    <div v-if="worldStore.playerAgents.length > 0" class="px-3 py-2 text-xs font-bold text-pal-green border-b border-pal-blue/20 border-t border-t-pal-blue/20">
      玩家 Agent ({{ worldStore.playerAgents.length }})
    </div>
    <div v-if="worldStore.playerAgents.length > 0" class="max-h-40 overflow-y-auto">
      <div
        v-for="agent in worldStore.playerAgents"
        :key="agent.id"
        @click="goToAgent(agent.id)"
        class="flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-pal-green/10 transition-colors"
        :class="{ 'bg-pal-green/10': worldStore.selectedAgentId === agent.id }"
      >
        <AgentAvatar :agent="agent" />
        <div class="min-w-0 flex-1">
          <div class="text-sm text-pal-green truncate">{{ agent.name }}</div>
          <div class="text-xs text-pal-muted truncate">{{ agent.location }}</div>
        </div>
      </div>
    </div>

    <!-- 加入村庄按钮 -->
    <div class="p-2 border-t border-pal-blue/20">
      <button
        @click="showJoinDialog = true"
        class="w-full btn-game text-xs text-center"
      >
        + 加入村庄
      </button>
    </div>

    <!-- 加入村庄弹窗 -->
    <Teleport to="body">
      <div v-if="showJoinDialog" class="fixed inset-0 bg-black/60 flex items-center justify-center z-50" @click.self="showJoinDialog = false">
        <div class="bg-pal-navy border border-pal-blue/40 rounded-lg p-6 w-[400px] max-w-[90vw]">
          <h3 class="text-pal-gold font-bold mb-4">加入盛渔村</h3>
          <div class="space-y-3">
            <div>
              <label class="text-xs text-pal-muted mb-1 block">角色名 *</label>
              <input v-model="joinForm.name" placeholder="输入你的角色名" maxlength="10"
                class="w-full bg-pal-dark text-pal-cream border border-pal-blue/30 rounded px-3 py-2 text-sm focus:border-pal-gold focus:outline-none" />
            </div>
            <div>
              <label class="text-xs text-pal-muted mb-1 block">性格描述</label>
              <input v-model="joinForm.personality" placeholder="如：善良、勇敢、狡猾..." maxlength="50"
                class="w-full bg-pal-dark text-pal-cream border border-pal-blue/30 rounded px-3 py-2 text-sm focus:border-pal-gold focus:outline-none" />
            </div>
            <div>
              <label class="text-xs text-pal-muted mb-1 block">背景故事</label>
              <textarea v-model="joinForm.backstory" placeholder="你的来历..." rows="2" maxlength="200"
                class="w-full bg-pal-dark text-pal-cream border border-pal-blue/30 rounded px-3 py-2 text-sm focus:border-pal-gold focus:outline-none resize-none" />
            </div>
          </div>
          <div class="flex gap-2 mt-4 justify-end">
            <button @click="showJoinDialog = false" class="btn-game text-xs">取消</button>
            <button @click="handleJoin" :disabled="!joinForm.name || isJoining" class="btn-game btn-game-primary text-xs disabled:opacity-50">
              {{ isJoining ? '加入中...' : '加入' }}
            </button>
          </div>
          <div v-if="joinError" class="text-xs text-pal-red mt-2">{{ joinError }}</div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue';
import { useRouter } from 'vue-router';
import { useWorldStore } from '@/stores/world';
import { joinAgent, fetchAgents } from '@/utils/api';
import AgentAvatar from '@/components/AgentAvatar.vue';
import type { Agent } from '@sheng-yu-village/shared';

const router = useRouter();
const worldStore = useWorldStore();

const showJoinDialog = ref(false);
const isJoining = ref(false);
const joinError = ref('');
const joinForm = reactive({
  name: '',
  personality: '',
  backstory: '',
});

function goToAgent(id: string) {
  router.push({ name: 'agent-detail', params: { id } });
}

function getTextColor(agent: Agent): string {
  if (agent.status.energy < 20) return 'text-red-400';
  if (agent.status.hunger > 70) return 'text-yellow-400';
  return 'text-pal-text';
}

async function handleJoin() {
  if (!joinForm.name.trim()) return;
  isJoining.value = true;
  joinError.value = '';
  try {
    await joinAgent({
      name: joinForm.name.trim(),
      personality: joinForm.personality || '性格随和的旅人',
      backstory: joinForm.backstory || '一个路过的旅人，决定在盛渔村定居。',
      ownerId: 'player_1',
    });
    // 刷新 Agent 列表
    worldStore.agents = await fetchAgents();
    showJoinDialog.value = false;
    joinForm.name = '';
    joinForm.personality = '';
    joinForm.backstory = '';
  } catch (error: any) {
    joinError.value = error?.response?.data?.error || '加入失败，请稍后重试';
  } finally {
    isJoining.value = false;
  }
}
</script>
