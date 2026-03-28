import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { Agent, GameTime, WorldEvent, Shop, AgentDialogue, WSServerEvent } from '@sheng-yu-village/shared';
import { fetchAgents, fetchWorldState, fetchWorldEvents, fetchShops } from '@/utils/api';
import { socketService } from '@/utils/socket';

export const useWorldStore = defineStore('world', () => {
  // ========== State ==========
  const agents = ref<Agent[]>([]);
  const gameTime = ref<GameTime>({
    day: 1,
    hour: 5,
    timeOfDayName: '卯时',
    season: 'spring',
    weather: 'sunny',
  });
  const events = ref<WorldEvent[]>([]);
  const shops = ref<Shop[]>([]);
  const isConnected = ref(false);
  const isLoading = ref(false);
  const selectedAgentId = ref<string | null>(null);
  const speed = ref(1);

  // ========== Computed ==========
  const npcAgents = computed(() => agents.value.filter(a => a.type === 'npc'));
  const playerAgents = computed(() => agents.value.filter(a => a.type === 'player'));
  const agentMap = computed(() => {
    const map = new Map<string, Agent>();
    agents.value.forEach(a => map.set(a.id, a));
    return map;
  });
  const timeDisplay = computed(() => {
    const { day, timeOfDayName } = gameTime.value;
    const weatherText: Record<string, string> = {
      sunny: '☀ 晴', cloudy: '☁ 阴', rainy: '🌧 雨', foggy: '🌫 雾', stormy: '⛈ 暴风雨',
    };
    return `第 ${day} 天 · ${timeOfDayName} · ${weatherText[gameTime.value.weather] ?? ''}`;
  });

  // ========== Actions ==========
  async function initialize(): Promise<void> {
    isLoading.value = true;
    try {
      // 加载初始数据
      const [agentList, state, shopList, eventResult] = await Promise.all([
        fetchAgents(),
        fetchWorldState(),
        fetchShops(),
        fetchWorldEvents(),
      ]);
      agents.value = agentList;
      if (state) {
        gameTime.value = { ...gameTime.value, ...state };
      }
      shops.value = shopList;
      events.value = eventResult.events;

      // 连接 WebSocket
      socketService.connect();
      setupSocketListeners();
    } catch (error) {
      console.error('[WorldStore] Failed to initialize:', error);
    } finally {
      isLoading.value = false;
    }
  }

  function setupSocketListeners(): void {
    socketService.on('village:tick', (data: any) => {
      gameTime.value = { ...gameTime.value, ...data.time };
    });

    socketService.on('agent:action', (data: any) => {
      // 更新 Agent 状态
      const agent = agents.value.find(a => a.id === data.agentId);
      if (agent && data.result?.stateChanges) {
        const changes = data.result.stateChanges;
        if (changes.energy !== undefined) agent.status.energy = Math.max(0, Math.min(100, changes.energy));
        if (changes.hunger !== undefined) agent.status.hunger = Math.max(0, Math.min(100, changes.hunger));
        if (changes.mood !== undefined) agent.status.mood = Math.max(0, Math.min(100, changes.mood));
        if (changes.health !== undefined) agent.status.health = Math.max(0, Math.min(100, changes.health));
        if (changes.money !== undefined) agent.money = changes.money;
      }
      // 添加到事件流（结构化数据存入 metadata，content 仅保留可读文本）
      addEvent({
        id: `action_${Date.now()}`,
        type: 'action',
        day: gameTime.value.day,
        timeOfDay: gameTime.value.timeOfDayName,
        location: agent?.location ?? '',
        agentId: data.agentId,
        agentName: data.agentName,
        content: data.result?.message ?? `${data.agentName} 使用了 ${data.tool}`,
        metadata: {
          tool: data.tool,
          args: data.args,
          result: data.result,
          reasoning: data.reasoning,
        },
        createdAt: new Date().toISOString(),
      });
    });

    socketService.on('agent:dialogue', (data: any) => {
      const { speakerName, content, location } = data;
      addEvent({
        id: `dialogue_${Date.now()}`,
        type: 'dialogue',
        day: gameTime.value.day,
        timeOfDay: gameTime.value.timeOfDayName,
        location: location,
        agentId: data.speakerId,
        agentName: speakerName,
        targetId: data.listenerId,
        targetName: data.listenerName,
        content: `💬 ${speakerName} → ${data.listenerName}：${content}`,
        metadata: data,
        createdAt: new Date().toISOString(),
      });
    });

    socketService.on('agent:reasoning', (data: any) => {
      addEvent({
        id: `reasoning_${Date.now()}`,
        type: 'reasoning',
        day: data.day,
        timeOfDay: data.timeOfDay,
        agentId: data.agentId,
        agentName: data.agentName,
        content: `💭 ${data.agentName}：${data.reasoning}`,
        createdAt: new Date().toISOString(),
      });
    });

    socketService.on('agent:relationship', (data: any) => {
      addEvent({
        id: `rel_${Date.now()}`,
        type: 'relationship_change',
        day: gameTime.value.day,
        timeOfDay: gameTime.value.timeOfDayName,
        agentId: data.agentId,
        content: `⚡ ${data.agentId} → ${data.targetId} 信任度 ${data.trustChange > 0 ? '+' : ''}${data.trustChange}（${data.reason}）`,
        createdAt: new Date().toISOString(),
      });
    });

    socketService.on('agent:directive', (data: any) => {
      addEvent({
        id: `directive_${Date.now()}`,
        type: 'directive',
        day: gameTime.value.day,
        timeOfDay: gameTime.value.timeOfDayName,
        agentId: data.agentId,
        content: `📨 主人指令 → ${data.agentId}：${data.directive.content} → ${data.agentResponse ? (data.agentResponse.accepted ? '接受' : '拒绝') : '待处理'}`,
        createdAt: new Date().toISOString(),
      });
    });

    socketService.on('world:event', (data: any) => {
      addEvent(data);
    });

    isConnected.value = true;
  }

  function addEvent(event: WorldEvent): void {
    events.value.push(event);
    // 限制事件流长度（保留最新 500 条）
    if (events.value.length > 500) {
      events.value = events.value.slice(-500);
    }
  }

  function selectAgent(agentId: string | null): void {
    selectedAgentId.value = agentId;
    if (agentId) {
      socketService.subscribeAgent(agentId);
    }
  }

  // ========== Return ==========
  return {
    agents,
    gameTime,
    events,
    shops,
    isConnected,
    isLoading,
    selectedAgentId,
    speed,
    npcAgents,
    playerAgents,
    agentMap,
    timeDisplay,
    initialize,
    selectAgent,
    addEvent,
  };
});
