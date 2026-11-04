import {
  AGENT_RUNTIME_ERROR_MESSAGES,
  agentRuntimeErrorReasonSchema,
  type AgentRuntimeErrorReason,
} from '@lms/types';

export const BUSINESS_ERROR_MESSAGES = AGENT_RUNTIME_ERROR_MESSAGES;

export function safeAgentErrorReason(code: string): AgentRuntimeErrorReason {
  const parsed = agentRuntimeErrorReasonSchema.safeParse(code);
  return parsed.success ? parsed.data : 'UNAVAILABLE';
}

export function safeAgentErrorMessage(code: string): string {
  return BUSINESS_ERROR_MESSAGES[safeAgentErrorReason(code)].message;
}

export function safeAgentStatusCode(code: string, fallbackStatus = 409): number {
  return BUSINESS_ERROR_MESSAGES[safeAgentErrorReason(code)]?.statusCode ?? fallbackStatus;
}

export class AgentRuntimeError extends Error {
  constructor(readonly code: string, readonly statusCode = 409) {
    super(safeAgentErrorMessage(code));
    this.name = 'AgentRuntimeError';
  }
}
