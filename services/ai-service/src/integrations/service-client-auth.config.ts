import type { ServiceAuthKey } from '@lms/nestjs-common';

const serviceKeys: ReadonlyArray<Omit<ServiceAuthKey, 'secret'> & { secretEnv: string }> = [
  { keyId: 'learning-to-ai-g1r2-20261110', issuer: 'learning-service', audience: 'ai-service', secretEnv: 'AI_SERVICE_AUTH_SECRET_INBOUND_LEARNING',
    scopes: ['ai:operator:use', 'ai:companion:use', 'ai:capability:read', 'ai:capability:submit', 'ai:career:generate',
      'ai:metadata:generate', 'ai:metadata:generate:titles'],
    purposes: ['ai:operator:use', 'ai:companion:use', 'ai:capability:get', 'ai:capability:submit', 'ai:capability:profile'] },
  { keyId: 'course-to-ai-g1r2-20261110', issuer: 'course-service', audience: 'ai-service', secretEnv: 'AI_SERVICE_AUTH_SECRET_INBOUND_COURSE',
    scopes: ['ai:capability:read', 'ai:capability:submit', 'ai:metadata:generate', 'ai:metadata:generate:titles', 'ai:draft:generate'],
    purposes: ['ai:capability:get', 'ai:capability:submit', 'ai:capability:profile'] },
  { keyId: 'ai-background-replay-operator-dev-20261112', issuer: 'ai-replay-operator', audience: 'ai-service', secretEnv: 'AI_SERVICE_AUTH_SECRET_INBOUND_REPLAY',
    scopes: ['ai:jobs:replay'], purposes: ['ai-background-job-replay'] },
];

const clientKeys: ReadonlyArray<Omit<ServiceAuthKey, 'secret'> & { secretEnv: string }> = [
  { keyId: 'ai-to-learning-g1-20261110', issuer: 'ai-service', audience: 'learning-service', secretEnv: 'AI_SERVICE_AUTH_SECRET_LEARNING',
    scopes: ['agent-owner:admit', 'agent-owner:prepare', 'agent-owner:confirm', 'agent-owner:execute', 'agent-owner:receipt',
      'agent-owner:readback', 'agent-owner:invalidate', 'agent-owner:context', 'agent-owner:clone-cancel'],
    purposes: ['agent-owner:admit', 'agent-owner:prepare', 'agent-owner:confirm', 'agent-owner:execute', 'agent-owner:receipt',
      'agent-owner:readback', 'agent-owner:invalidate', 'agent-owner:context', 'agent-owner:clone-cancel'] },
  { keyId: 'ai-to-auth-g1-20261110', issuer: 'ai-service', audience: 'auth-service', secretEnv: 'AI_SERVICE_AUTH_SECRET_AUTH_ELIGIBILITY',
    scopes: ['auth:agent-eligibility:read'], purposes: ['auth-agent-eligibility-read'] },
  { keyId: 'ai-admin-actor-proof-dev-20261112', issuer: 'ai-service', audience: 'auth-service', secretEnv: 'AI_SERVICE_AUTH_SECRET_AUTH_ADMIN_PROOF',
    scopes: ['auth:admin-actor:verify'], purposes: ['auth-admin-actor-verify'] },
  { keyId: 'ai-to-course-g1-20261110', issuer: 'ai-service', audience: 'course-service', secretEnv: 'AI_SERVICE_AUTH_SECRET_COURSE',
    scopes: ['course:agent-public:read'], purposes: ['course-agent-snapshot'] },
];

function configuredKeys(entries: ReadonlyArray<Omit<ServiceAuthKey, 'secret'> & { secretEnv: string }>, env: NodeJS.ProcessEnv) {
  return entries.flatMap(({ secretEnv, ...metadata }) => {
    const secret = env[secretEnv]?.trim();
    return secret && secret.length >= 32 ? [{ ...metadata, secret }] : [];
  });
}

export function loadServiceAuthConfig(env: NodeJS.ProcessEnv = process.env) {
  return { audience: 'ai-service', keys: JSON.stringify(configuredKeys(serviceKeys, env)) };
}

export function loadServiceClientAuthConfig(env: NodeJS.ProcessEnv = process.env): string {
  return JSON.stringify(configuredKeys(clientKeys, env));
}
