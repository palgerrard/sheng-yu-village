import { env } from '../utils/env';
import { logger } from '../utils/logger';

/**
 * Lazy-initializing factory for the LLM client.
 * When LLM_API_KEY is 'mock' or unset, uses MockLLMClient (no real API calls).
 * Otherwise, uses the real LLMClient (智谱 GLM-4.7).
 */
function createClient() {
  if (!env.LLM_API_KEY || env.LLM_API_KEY === 'mock') {
    logger.warn('⚠️ Using MockLLMClient - no real LLM calls will be made');
    const { MockLLMClient } = require('./MockLLMClient');
    return new MockLLMClient();
  }
  const { LLMClient } = require('./LLMClient');
  return new LLMClient();
}

export const llmClient = createClient();
