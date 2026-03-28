import dotenv from 'dotenv';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = resolve(__filename, '..');
dotenv.config({ path: resolve(__dirname, '../../../.env') });

import { z } from 'zod';

const envSchema = z.object({
  /** 智谱 AI API Key，从 open.bigmodel.cn 获取 */
  LLM_API_KEY: z.string().default('mock'),
  /** 后端服务端口 */
  PORT: z.coerce.number().default(3001),
  /** 前端地址（CORS 白名单） */
  CLIENT_URL: z.string().default('http://localhost:5173'),
  /** 运行环境 */
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  /** 日志级别 */
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).default('debug'),
  /** SQLite 数据库路径 */
  DB_PATH: z.string().default('./data/village.db'),
});

export type Env = z.infer<typeof envSchema>;

function validateEnv(): Env {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    const missingVars = result.error.issues
      .map((issue) => {
        const path = issue.path.join('.');
        return `- ${path}: ${issue.message}`;
      })
      .join('\n');
    throw new Error(`Environment variable validation failed:\n${missingVars}`);
  }

  return result.data;
}

export const env = validateEnv();
