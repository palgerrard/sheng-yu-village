import axios from 'axios';
import type { ApiResponse, Agent, WorldEvent, Shop, OwnerDirective, MemoryEntry, AgentDialogue, Relationship } from '@sheng-yu-village/shared';

const api = axios.create({
  baseURL: '/api',
  timeout: 10000,
});

// ========== Agent API ==========

export async function fetchAgents(): Promise<Agent[]> {
  const { data } = await api.get<ApiResponse<Agent[]>>('/agents');
  return data.data ?? [];
}

export async function fetchAgent(id: string): Promise<Agent> {
  const { data } = await api.get<ApiResponse<Agent>>(`/agents/${id}`);
  return data.data!;
}

export async function joinAgent(params: {
  name: string;
  personality: string;
  backstory: string;
  ownerId: string;
}): Promise<any> {
  const { data } = await api.post<ApiResponse>('/agents/join', params);
  return data.data;
}

export async function fetchAgentMemories(id: string, type?: 'short' | 'long'): Promise<MemoryEntry[]> {
  const { data } = await api.get<ApiResponse<MemoryEntry[]>>(`/agents/${id}/memories`, { params: { type } });
  return data.data ?? [];
}

export async function fetchAgentDialogues(id: string, page?: number): Promise<{ dialogues: AgentDialogue[]; total: number }> {
  const { data } = await api.get(`/agents/${id}/dialogues`, { params: { page, limit: 50 } });
  return data.data ?? { dialogues: [], total: 0 };
}

export async function fetchAgentActions(id: string, page?: number): Promise<any> {
  const { data } = await api.get(`/agents/${id}/actions`, { params: { page, limit: 50 } });
  return data.data ?? { actions: [], total: 0 };
}

export async function fetchAgentRelationships(id: string): Promise<Record<string, Relationship>> {
  const { data } = await api.get<ApiResponse<Record<string, Relationship>>>(`/agents/${id}/relationships`);
  return data.data ?? {};
}

// ========== Directive API ==========

export async function addDirective(agentId: string, content: string, priority: 'low' | 'medium' | 'high'): Promise<OwnerDirective> {
  const { data } = await api.post<ApiResponse<OwnerDirective>>(`/agents/${agentId}/directive`, { content, priority });
  return data.data!;
}

export async function fetchDirectives(agentId: string): Promise<OwnerDirective[]> {
  const { data } = await api.get<ApiResponse<OwnerDirective[]>>(`/agents/${agentId}/directives`);
  return data.data ?? [];
}

export async function deleteDirective(agentId: string, directiveId: string): Promise<void> {
  await api.delete(`/agents/${agentId}/directive/${directiveId}`);
}

// ========== Shop API ==========

export async function fetchShops(): Promise<Shop[]> {
  const { data } = await api.get<ApiResponse<Shop[]>>('/shops');
  return data.data ?? [];
}

// ========== World API ==========

export async function fetchWorldState(): Promise<any> {
  const { data } = await api.get<ApiResponse>('/world/state');
  return data.data;
}

export async function fetchWorldEvents(page?: number, type?: string): Promise<{ events: WorldEvent[]; total: number }> {
  const { data } = await api.get('/world/events', { params: { page, limit: 100, type } });
  return data.data ?? { events: [], total: 0 };
}

export async function setWorldSpeed(speed: number): Promise<void> {
  await api.post('/world/speed', { speed });
}

export async function pauseWorld(): Promise<void> {
  await api.post('/world/pause');
}

export async function resumeWorld(): Promise<void> {
  await api.post('/world/resume');
}

export default api;
