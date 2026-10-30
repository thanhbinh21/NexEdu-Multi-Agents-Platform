export class AgentRuntimeError extends Error {
  constructor(readonly code: string, readonly statusCode = 409) {
    super(code);
    this.name = 'AgentRuntimeError';
  }
}
