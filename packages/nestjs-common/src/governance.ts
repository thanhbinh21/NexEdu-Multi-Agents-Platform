import crypto from 'node:crypto';
import { SetMetadata } from '@nestjs/common';

export const GOVERNANCE_POLICY_VERSION = 'platform-governance.v1';
export const INTERNAL_SCOPES_METADATA_KEY = 'internal_scopes';

export type GovernanceCommandEnvelope = {
  commandId: string;
  idempotencyKey: string;
  command: string;
  actorId: string;
  actorRole: string;
  reason: string;
  policyVersion: string;
  traceId: string;
  expectedVersion?: number;
  evidenceRefs?: string[];
  issuedAt: string;
};

export type InternalScope =
  | 'auth:user:read'
  | 'auth:user:broadcast-read'
  | 'auth:creator:read'
  | 'auth:audit:write'
  | 'auth:admin-actor:verify'
  | 'auth:admin-grants:read'
  | 'auth:admin-reauth:consume'
  | 'auth:ai-reauth:consume'
  | 'auth:config:read'
  | 'auth:support:read'
  | 'ai:jobs:replay'
  | 'course:read'
  | 'course:creator-path:manifest:read'
  | 'learning:read'
  | 'learning:ai:metadata'
  | 'ai:admin-learning:read'
  | 'learning:assessment:read'
  | 'learning:producer:preflight'
  | 'learning:quiz:check'
  | 'learning:quiz:regrade'
  | 'learning:retrieval-definition:read'
  | 'learning:certificate:revoke'
  | 'learning:completion:read'
  | 'learning:enrollment:revoke'
  | 'learning:completion:reconcile'
  | 'learning:ops-metrics:read'
  | 'learning:companion-attachment:authorize'
  | 'learning:enrollment:check'
  | 'learning:creator-path:grant'
  | 'learning:enrollment:reconcile'
  | 'learning:reconciliation:read'
  | 'course:reconciliation:read'
  | 'course:reconciliation:repair'
  | 'payment:order:read'
  | 'payment:ops-metrics:read'
  | 'media:readiness:read'
  | 'media:transcription:read'
  | 'media:storage:remediate'
  | 'media:companion-attachment:manage'
  | 'notification:security:deliver'
  | 'notification:reminder:write'
  | 'notification:delivery:recover'
  | 'notification:write'
  | 'dlq:replay'
  | 'ai:companion:use'
  | 'ai:operator:use'
  | 'ai:metadata:generate'
  | 'ai:transcription:generate'
  | 'ai:creator-path-thumbnail:generate'
  | 'ai:career:generate'
  | 'ai:draft-assistance:generate'
  | 'ai:capability:read'
  | 'ai:capability:submit'
  | 'agent-owner:admit'
  | 'agent-owner:prepare'
  | 'agent-owner:confirm'
  | 'agent-owner:execute'
  | 'agent-owner:receipt'
  | 'agent-owner:readback'
  | 'agent-owner:invalidate'
  | 'agent-owner:clone-cancel'
  | 'agent-owner:context'
  | 'course:agent-public:read'
  | 'auth:account-status:read';

export const InternalScopes = (...scopes: InternalScope[]) =>
  SetMetadata(INTERNAL_SCOPES_METADATA_KEY, scopes);

export function createInternalToken(caller: string, secret = process.env.INTERNAL_SERVICE_SECRET || ''): string {
  return crypto.createHmac('sha256', secret).update(caller).digest('hex');
}

export function createGovernanceCommand(input: Omit<GovernanceCommandEnvelope, 'issuedAt' | 'policyVersion'> & { policyVersion?: string }): GovernanceCommandEnvelope {
  return {
    ...input,
    policyVersion: input.policyVersion || GOVERNANCE_POLICY_VERSION,
    issuedAt: new Date().toISOString(),
  };
}

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  return `{${Object.keys(value as Record<string, unknown>).sort().map((key) => `${JSON.stringify(key)}:${canonicalize((value as Record<string, unknown>)[key])}`).join(',')}}`;
}

export function hashEvidence(value: unknown): string {
  return crypto.createHash('sha256').update(canonicalize(value)).digest('hex');
}

export function internalHeaders(
  caller: string,
  traceId = '',
  secret = process.env.INTERNAL_SERVICE_SECRET || '',
): Record<string, string> {
  return {
    'x-internal-call': caller,
    'x-internal-secret': secret,
    'x-internal-token': createInternalToken(caller, secret),
    'x-trace-id': traceId,
  };
}
