import { BoundedHttpError } from '@lms/nestjs-common';

type DependencyOwner = 'AUTH' | 'COURSE' | 'LEARNING';
type DependencyPhase = 'FETCH' | 'RESPONSE' | 'PARSE' | 'SCHEMA';

const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/u;
const SAFE_NETWORK_CODES = new Set([
  'ECONNRESET', 'ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH', 'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT',
]);

function safeId(value: string): string | undefined { return SAFE_ID.test(value) ? value : undefined; }

function safeNetworkCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const cause = (error as { cause?: unknown }).cause;
  if (!cause || typeof cause !== 'object' || !('code' in cause)) return undefined;
  const code = (cause as { code?: unknown }).code;
  return typeof code === 'string' && SAFE_NETWORK_CODES.has(code) ? code : undefined;
}

export function logAgentDependencyReadFailure(input: {
  owner: DependencyOwner;
  operation: string;
  phase: DependencyPhase;
  requestId?: string;
  traceId?: string;
  httpStatus?: number;
  error?: unknown;
}): void {
  const boundedError = input.error instanceof BoundedHttpError ? input.error : undefined;
  const httpStatus = Number.isInteger(input.httpStatus) && input.httpStatus! >= 100 && input.httpStatus! <= 599
    ? input.httpStatus : boundedError?.httpStatus;
  const origin = input.phase === 'FETCH' && !(input.error instanceof BoundedHttpError) ? 'NETWORK'
    : boundedError ? 'LOCAL_RUNTIME' : input.owner;
  console.warn('[AiAgentDependency] read failed', {
    code: 'AGENT_OWNER_READ_FAILED', origin, hop: `AI_TO_${input.owner}`, owner: input.owner,
    operation: input.operation, phase: input.phase, certainty: 'NOT_APPLICABLE',
    ...(httpStatus === undefined ? {} : { httpStatus }),
    ...(safeNetworkCode(input.error) ? { networkCode: safeNetworkCode(input.error) } : {}),
    ...(input.requestId && safeId(input.requestId) ? { requestId: input.requestId } : {}),
    ...(input.traceId && safeId(input.traceId) ? { traceId: input.traceId } : {}),
  });
}
