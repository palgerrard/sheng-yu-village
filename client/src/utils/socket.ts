import { io, Socket } from 'socket.io-client';
import type { WSServerEvent } from '@sheng-yu-village/shared';

class SocketService {
  private socket: Socket | null = null;
  private listeners: Map<string, Set<(data: any) => void>> = new Map();

  connect(): void {
    if (this.socket?.connected) return;

    this.socket = io({
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 10,
    });

    this.socket.on('connect', () => {
      console.log('[Socket] Connected');
      this.socket!.emit('subscribe:village');
    });

    this.socket.on('disconnect', () => {
      console.log('[Socket] Disconnected');
    });

    // 注册所有事件监听
    this.setupEventListeners();
  }

  private setupEventListeners(): void {
    const events = [
      'village:tick',
      'agent:action',
      'agent:dialogue',
      'agent:reasoning',
      'world:event',
      'agent:relationship',
      'agent:directive',
    ] as const;

    for (const event of events) {
      this.socket!.on(event, (data: any) => {
        const handlers = this.listeners.get(event);
        if (handlers) {
          handlers.forEach(handler => handler(data));
        }
      });
    }
  }

  on(event: string, handler: (data: any) => void): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(handler);

    // 返回取消订阅函数
    return () => {
      this.listeners.get(event)?.delete(handler);
    };
  }

  subscribeAgent(agentId: string): void {
    this.socket?.emit('subscribe:agent', agentId);
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.listeners.clear();
  }

  get connected(): boolean {
    return this.socket?.connected ?? false;
  }
}

export const socketService = new SocketService();
