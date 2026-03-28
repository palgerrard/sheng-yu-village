/**
 * 自定义错误类
 */
export class AgentError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode: number = 500,
    public agentId?: string,
  ) {
    super(message);
    this.name = 'AgentError';
  }
}

// 错误码常量
export const AGENT_ERRORS = {
  NOT_FOUND: { code: 'AGENT_NOT_FOUND', statusCode: 404 },
  INVALID_ACTION: { code: 'INVALID_ACTION', statusCode: 400 },
  INSUFFICIENT_FUNDS: { code: 'INSUFFICIENT_FUNDS', statusCode: 400 },
  INSUFFICIENT_ENERGY: { code: 'INSUFFICIENT_ENERGY', statusCode: 400 },
  LOCATION_UNREACHABLE: { code: 'LOCATION_UNREACHABLE', statusCode: 400 },
  TOOL_CONDITION_NOT_MET: { code: 'TOOL_CONDITION_NOT_MET', statusCode: 400 },
  LLM_CALL_FAILED: { code: 'LLM_CALL_FAILED', statusCode: 503 },
  DIRECTIVE_NOT_FOUND: { code: 'DIRECTIVE_NOT_FOUND', statusCode: 404 },
} as const;

/**
 * 便捷错误构造方法（供 EconomyService / ShopService / DirectiveService 等使用）
 */
export const Errors = {
  agentNotFound(agentId: string): AgentError {
    return new AgentError(
      `Agent not found: ${agentId}`,
      AGENT_ERRORS.NOT_FOUND.code,
      AGENT_ERRORS.NOT_FOUND.statusCode,
      agentId,
    );
  },

  insufficientFunds(agentId: string, required: number, available: number): AgentError {
    return new AgentError(
      `Insufficient funds for agent ${agentId}: required ${required}, available ${available}`,
      AGENT_ERRORS.INSUFFICIENT_FUNDS.code,
      AGENT_ERRORS.INSUFFICIENT_FUNDS.statusCode,
      agentId,
    );
  },

  directiveNotFound(directiveId: string): AgentError {
    return new AgentError(
      `Directive not found: ${directiveId}`,
      AGENT_ERRORS.DIRECTIVE_NOT_FOUND.code,
      AGENT_ERRORS.DIRECTIVE_NOT_FOUND.statusCode,
    );
  },

  invalidAction(message: string, agentId?: string): AgentError {
    return new AgentError(
      message,
      AGENT_ERRORS.INVALID_ACTION.code,
      AGENT_ERRORS.INVALID_ACTION.statusCode,
      agentId,
    );
  },

  llmCallFailed(reason: string, agentId?: string): AgentError {
    return new AgentError(
      `LLM call failed: ${reason}`,
      AGENT_ERRORS.LLM_CALL_FAILED.code,
      AGENT_ERRORS.LLM_CALL_FAILED.statusCode,
      agentId,
    );
  },
};
