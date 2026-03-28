import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { resolve } from 'path';
import { fileURLToPath } from 'url';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { initDatabase, closeDatabase, getDb } from './db/database';
import { seedDatabase } from './db/seed';
import { logger } from './utils/logger';
import { WorldEngine } from './engine/WorldEngine';

const __filename = fileURLToPath(import.meta.url);
const __dirname = resolve(__filename, '..');
dotenv.config({ path: resolve(__dirname, '../../.env') });

const app = express();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST', 'DELETE'],
  },
});

// 中间件
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// ========== 路由 ==========
import { agentRoutes } from './routes/agents';
import { shopRoutes } from './routes/shops';
import { worldRoutes } from './routes/world';

app.use('/api/agents', agentRoutes);
app.use('/api/shops', shopRoutes);
app.use('/api/world', worldRoutes);

// 健康检查
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ========== WebSocket ==========
io.on('connection', (socket) => {
  logger.info(`客户端连接: ${socket.id}`);

  socket.on('disconnect', () => {
    logger.info(`客户端断开: ${socket.id}`);
  });

  socket.on('subscribe:village', () => {
    socket.join('village');
    logger.info(`客户端 ${socket.id} 订阅村庄更新`);
  });

  socket.on('subscribe:agent', (agentId: string) => {
    socket.join(`agent:${agentId}`);
    logger.info(`客户端 ${socket.id} 订阅 Agent ${agentId}`);
  });
});

// ========== 初始化 ==========
let worldEngine: WorldEngine | null = null;

export function getWorldEngine(): WorldEngine | null {
  return worldEngine;
}

async function start() {
  try {
    // 1. 初始化数据库
    logger.info('正在初始化数据库...');
    const db = initDatabase();

    // 2. 种子数据
    logger.info('正在加载种子数据...');
    seedDatabase();

    // 3. 初始化世界引擎
    logger.info('正在初始化世界引擎...');
    worldEngine = new WorldEngine(io, db);
    await worldEngine.initialize();

    // 4. 注入 AgentEngine
    const { AgentEngine } = await import('./engine/AgentEngine');
    const agentEngine = new AgentEngine(db);
    worldEngine.setAgentEngine(agentEngine);
    logger.info('AgentEngine 已注入 WorldEngine');

    // 5. 启动世界引擎
    worldEngine.start();

    // 5. 启动 HTTP 服务器
    const PORT = parseInt(process.env.PORT || '3001', 10);
    httpServer.listen(PORT, () => {
      logger.info(`==================================================`);
      logger.info(`  盛渔村：虚拟人生 - 服务端已启动`);
      logger.info(`  端口: ${PORT}`);
      logger.info(`  环境: ${process.env.NODE_ENV || 'development'}`);
      logger.info(`==================================================`);
    });

    // 6. 优雅关闭
    const shutdown = async (signal: string) => {
      logger.info(`收到 ${signal} 信号，正在关闭...`);
      worldEngine?.stop();
      closeDatabase();
      httpServer.close();
      process.exit(0);
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    logger.error('启动失败', { error: (error as Error).message, stack: (error as Error).stack });
    process.exit(1);
  }
}

start();

export { io };
