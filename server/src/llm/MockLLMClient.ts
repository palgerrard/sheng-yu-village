import { logger } from '../utils/logger';

// ==================== Types ====================

interface MockToolCall {
  tool: string;
  args: Record<string, any>;
  reasoning: string;
}

interface MockDialogue {
  content: string;
  intent: { type: string; [key: string]: any };
  emotion: string;
}

// ==================== Predefined Response Mapping ====================

// Location-based decision mapping for mock mode
const MOCK_DECISIONS: Record<string, MockToolCall> = {
  '逍遥客栈': { tool: 'work_waiter', args: {}, reasoning: '客栈还有很多客人要招呼，我先帮忙干活吧。' },
  '码头': { tool: 'work_fish', args: {}, reasoning: '今天天气不错，去码头钓鱼。' },
  '后山': { tool: 'work_herb', args: {}, reasoning: '后山草木茂盛，去采些草药吧。' },
  '市集': { tool: 'explore', args: {}, reasoning: '去市集逛逛，看看有什么新鲜的。' },
  default: { tool: 'rest', args: {}, reasoning: '没什么特别的事，先休息一会儿。' },
};

// ==================== MockLLMClient ====================

export class MockLLMClient {
  /**
   * Mock chat - returns a simple text response.
   */
  async chat(systemPrompt: string, userMessage: string, _options?: any): Promise<string> {
    logger.info('[MockLLM] chat() called - generating mock response');

    // Simulate network latency
    await this.sleep(50);

    return '这是一个模拟的回复。';
  }

  /**
   * Mock chatJSON - returns structured JSON based on prompt context.
   */
  async chatJSON<T>(systemPrompt: string, userMessage: string, _options?: any): Promise<T> {
    logger.info('[MockLLM] chatJSON() called - generating mock JSON response');

    // Simulate network latency
    await this.sleep(100);

    // Decision request
    if (systemPrompt.includes('决策规则')) {
      const decision = this.pickDecision(userMessage);
      return decision as unknown as T;
    }

    // Dialogue request (output rules but not reflection/review)
    if (systemPrompt.includes('输出规则') && !systemPrompt.includes('回顾')) {
      return {
        content: '嘿，你好呀！今天天气不错呢。',
        intent: { type: 'greet' },
        emotion: '开心',
      } as unknown as T;
    }

    // Reflection/review request
    if (systemPrompt.includes('回顾')) {
      return {
        summary: '今天过得很平淡，没什么特别的事发生。',
        importantEvents: [
          { event: '在村里闲逛', importance: 3 },
          { event: '和别人聊了聊天', importance: 4 },
          { event: '吃了顿饭', importance: 2 },
        ],
        relationshipUpdates: [],
      } as unknown as T;
    }

    // Default: empty JSON
    return {} as T;
  }

  /**
   * Pick a mock decision based on location keywords in the user message.
   */
  private pickDecision(userMessage: string): MockToolCall {
    for (const [location, decision] of Object.entries(MOCK_DECISIONS)) {
      if (location !== 'default' && userMessage.includes(location)) {
        return decision;
      }
    }
    return MOCK_DECISIONS.default;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
