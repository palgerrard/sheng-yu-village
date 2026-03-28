import OpenAI from 'openai';
import { logger } from '../utils/logger';

// ==================== 类型定义 ====================

/**
 * 支持的模型列表
 * - glm-4.7: 旗舰版，复杂决策和对话生成（混合思考模型）
 * - glm-4.7-flash: 轻量版，日常决策（混合思考模型，免费）
 * - glm-4-flash: 非思考模型，简单快速任务（免费）
 *
 * 注意：GLM-4.7 系列是混合思考模型，响应中有 reasoning_content（思考过程）+ content（最终输出）
 * 需要足够的 max_tokens 来容纳思考过程 + 最终输出，否则 content 可能为空
 */
type ModelName = 'glm-4.7' | 'glm-4.7-flash' | 'glm-4-flash';

interface ChatOptions {
  model?: ModelName;
  temperature?: number;
  maxTokens?: number;
  timeout?: number;
  retries?: number;
}

interface ChatJSONOptions {
  model?: ModelName;
  temperature?: number;
}

/** GLM-4.7 系列混合思考模型的响应结构 */
interface GLMResponse {
  reasoning_content?: string;
  content?: string;
}

/**
 * 判断模型是否为混合思考模型
 * 思考模型需要更大的 max_tokens，因为会先"思考"再输出
 */
function isThinkingModel(model: ModelName): boolean {
  return model === 'glm-4.7' || model === 'glm-4.7-flash';
}

// ==================== LLMClient ====================

/**
 * 智谱 AI GLM LLM 客户端
 *
 * 使用智谱 AI 开放平台，兼容 OpenAI SDK 协议。
 * - API Base: https://open.bigmodel.cn/api/paas/v4
 * - 旗舰模型: glm-4.7（复杂决策、对话生成）
 * - 轻量模型: glm-4.7-flash（日常决策、免费、思考模型）
 * - 基础模型: glm-4-flash（简单任务、免费、非思考）
 *
 * GLM-4.7 系列是混合思考模型：
 * - 响应中包含 reasoning_content（思考过程，不计入 content）
 * - content 字段包含最终输出
 * - 需要足够的 max_tokens（建议 1024+）来容纳思考+输出
 *
 * @see https://open.bigmodel.cn/dev/api/normal-model/glm-4
 */
class LLMClient {
  private client: OpenAI;
  private defaultModel: ModelName = 'glm-4-flash'; // 默认使用非思考的快速模型
  private readonly complexModel: ModelName = 'glm-4.7-flash'; // 复杂决策使用思考模型
  private defaultTimeout: number = 60_000; // 60 seconds（思考模型需要更长时间）
  private defaultRetries: number = 3;

  constructor() {
    const apiKey = process.env.LLM_API_KEY;
    if (!apiKey || apiKey === 'mock') {
      logger.warn('LLM_API_KEY 未设置或为 mock 值，LLM 调用将失败。请设置环境变量。');
    }

    this.client = new OpenAI({
      apiKey: apiKey || 'mock',
      baseURL: 'https://open.bigmodel.cn/api/paas/v4',
    });

    logger.info(`LLM 客户端已初始化，baseURL: https://open.bigmodel.cn/api/paas/v4，默认模型: ${this.defaultModel}`);
  }

  /**
   * 发送聊天请求，返回原始文本
   */
  async chat(
    systemPrompt: string,
    userMessage: string,
    options?: ChatOptions,
  ): Promise<string> {
    const model = options?.model ?? this.defaultModel;
    const temperature = options?.temperature ?? 0.7;
    // 思考模型需要更多 tokens：至少 1024 以容纳思考过程 + 输出
    const maxTokens = options?.maxTokens ?? (isThinkingModel(model) ? 2048 : 1024);
    const timeout = options?.timeout ?? this.defaultTimeout;
    const maxRetries = options?.retries ?? this.defaultRetries;

    return this.callWithRetry(
      async () => {
        const response = await this.client.chat.completions.create(
          {
            model,
            temperature,
            max_tokens: maxTokens,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userMessage },
            ],
          },
          { timeout },
        );

        const message = response.choices[0]?.message as GLMResponse | undefined;
        const content = message?.content;
        const reasoning = message?.reasoning_content;

        // 记录思考过程（如果有），便于调试
        if (reasoning) {
          logger.debug(`[LLM 思考过程] ${reasoning.substring(0, 200)}...`);
        }

        if (!content || content.trim().length === 0) {
          // 思考模型可能因为 max_tokens 不够导致 content 为空
          if (reasoning && isThinkingModel(model)) {
            logger.warn(
              `LLM 思考模型 ${model} 的 content 为空（可能 max_tokens 不足，思考消耗了所有 token）。` +
              `尝试增加 max_tokens 或使用非思考模型 glm-4-flash。`,
            );
          }
          throw new Error('LLM 返回了空内容');
        }

        return content;
      },
      model,
      maxRetries,
    );
  }

  /**
   * 发送聊天请求，解析返回值为结构化 JSON
   *
   * 对于 GLM-4.7 系列思考模型：
   * - 不使用 response_format: json_object（思考模型可能不兼容）
   * - 通过 system prompt 指令引导 JSON 输出
   * - 增大 max_tokens 确保思考+输出完整
   *
   * 对于 GLM-4-Flash 非思考模型：
   * - 使用 response_format: json_object 确保格式
   */
  async chatJSON<T>(
    systemPrompt: string,
    userMessage: string,
    options?: ChatJSONOptions,
  ): Promise<T> {
    const model = options?.model ?? this.complexModel; // JSON 输出默认用思考模型
    const temperature = options?.temperature ?? 0.3;

    // 在 system prompt 末尾追加 JSON 指令
    const mdBlock = '`' + '`' + '`';
    const jsonSystemPrompt = `${systemPrompt}\n\n【重要输出规则】\n你必须严格按照 JSON 格式输出，不要包含任何其他文本。\n不要使用 Markdown 代码块（不要用 ${mdBlock}json 或 ${mdBlock}）。直接输出纯 JSON。`;

    const maxTokens = isThinkingModel(model) ? 4096 : 2048; // JSON 输出需要更多 tokens

    const raw = await this.callWithRetry(
      async () => {
        // 思考模型不使用 response_format，非思考模型使用
        const requestOptions: Record<string, unknown> = {
          model,
          temperature,
          max_tokens: maxTokens,
          messages: [
            { role: 'system', content: jsonSystemPrompt },
            { role: 'user', content: userMessage },
          ],
        };

        if (!isThinkingModel(model)) {
          requestOptions.response_format = { type: 'json_object' };
        }

        const response = await this.client.chat.completions.create(
          requestOptions as unknown as OpenAI.ChatCompletionCreateParamsNonStreaming,
          { timeout: this.defaultTimeout * 3 }, // JSON 输出给更长超时
        );

        const message = response.choices[0]?.message as GLMResponse | undefined;
        const content = message?.content;
        const reasoning = message?.reasoning_content;

        if (reasoning) {
          logger.debug(`[LLM JSON 思考过程] ${reasoning.substring(0, 200)}...`);
        }

        if (!content || content.trim().length === 0) {
          if (reasoning && isThinkingModel(model)) {
            logger.warn(
              `LLM JSON 思考模型 ${model} content 为空。思考过程: ${reasoning.substring(0, 300)}`,
            );
          }
          throw new Error('LLM 返回了空内容');
        }

        return content;
      },
      model,
      this.defaultRetries,
    );

    try {
      // 清理可能的 Markdown 代码块包裹（GLM-4.7-flash 偶尔会包裹）
      const cleaned = raw
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      return JSON.parse(cleaned) as T;
    } catch {
      logger.error(`LLM JSON 解析失败，原始内容: ${raw.substring(0, 500)}`);
      throw new Error(`LLM 返回了无效的 JSON: ${raw.substring(0, 200)}`);
    }
  }

  /**
   * 带指数退避重试的请求封装
   */
  private async callWithRetry<T>(
    fn: () => Promise<T>,
    model: ModelName,
    maxRetries: number,
  ): Promise<T> {
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        // 不重试的错误类型
        if (
          lastError.message.includes('LLM_API_KEY') ||
          lastError.message.includes('Authentication') ||
          lastError.message.includes('invalid_api_key')
        ) {
          throw lastError;
        }

        // 最后一次尝试失败，直接抛出
        if (attempt === maxRetries) {
          break;
        }

        // 指数退避：1s, 2s, 4s
        const delay = Math.pow(2, attempt) * 1000;
        logger.warn(
          `LLM 调用失败 (${model}, 第 ${attempt + 1} 次): ${lastError.message}，${delay}ms 后重试`,
        );
        await this.sleep(delay);
      }
    }

    throw lastError;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// 导出类和单例
export { LLMClient };
export type { ModelName, ChatOptions, ChatJSONOptions };
export const llmClient = new LLMClient();
