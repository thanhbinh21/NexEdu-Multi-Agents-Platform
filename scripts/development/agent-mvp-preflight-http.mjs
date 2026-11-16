import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const origin = 'http://localhost:3000';
const actorId = process.env.AGENT_PREFLIGHT_ACTOR_ID;
const taskId = process.env.AGENT_PREFLIGHT_TASK_ID;
const requestId = process.env.AGENT_PREFLIGHT_REQUEST_ID;
const confirmId = process.env.AGENT_PREFLIGHT_CONFIRM_ID;
const foreignId = process.env.AGENT_PREFLIGHT_FOREIGN_ID;
const companionMode = process.argv.includes('--companion');
const qualificationManifest = process.env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON
  ? JSON.parse(process.env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON) : undefined;
const scopedActorId = companionMode ? qualificationManifest?.actorId : actorId;
assert(typeof scopedActorId === 'string' && scopedActorId.trim(), 'PREFLIGHT_ACTOR_REQUIRED');
if (companionMode) {
  assert(qualificationManifest?.version === 1 && qualificationManifest.mode === 'CHECK'
    && /^[0-9a-f-]{36}$/i.test(qualificationManifest.requestIds?.conversationCreate ?? '')
    && Array.isArray(qualificationManifest.requestIds?.companion) && qualificationManifest.requestIds.companion.length >= 1
    && qualificationManifest.requestIds.companion.every(value => /^[0-9a-f-]{36}$/i.test(value)), 'COMPANION_CHECK_MANIFEST_REQUIRED');
} else assert([taskId, requestId, confirmId, foreignId].every(value => /^[0-9a-f-]{36}$/i.test(value ?? '')), 'PREFLIGHT_SCOPE_REQUIRED');
const local = Object.fromEntries(fs.readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/)
  .filter(line => line && !line.startsWith('#') && line.includes('='))
  .map(line => { const at = line.indexOf('='); return [line.slice(0, at).trim(), line.slice(at + 1).trim().replace(/^['"]|['"]$/g, '')]; }));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'apps/web-client/.next/dev/server/server-reference-manifest.json'), 'utf8'));
const action = Object.entries(manifest.node).find(([, value]) => value.exportedName === 'loginAction')?.[0];
assert(action, 'LOGIN_ACTION_NOT_BUILT');
const login = await fetch(`${origin}/login`, { method: 'POST', headers: { Origin: origin,
  'Next-Action': action, 'Content-Type': 'application/json' },
  signal: AbortSignal.timeout(30_000),
  body: JSON.stringify([{ email: local.E2E_STUDENT_FREE_EMAIL, password: local.E2E_PASSWORD }]) });
const loginBody = await login.text();
assert(login.ok && loginBody.includes('"success":true'), 'CANONICAL_LOGIN_FAILED');
let cookie = login.headers.getSetCookie().map(value => value.split(';', 1)[0]).join('; ');
assert(cookie, 'LOGIN_SESSION_COOKIE_MISSING');
console.log(JSON.stringify({ gate: 'canonical-web-login', status: login.status }));

async function apiAt(base, endpoint, body, expectedActor = scopedActorId) {
  const response = await fetch(`${origin}/api/${base}/${endpoint}`, { method: body === undefined ? 'GET' : 'POST',
    signal: AbortSignal.timeout(30_000),
    headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json', 'x-expected-user-id': expectedActor },
    ...(body ? { body: JSON.stringify(body) } : {}) });
  const updated = response.headers.getSetCookie();
  if (updated.length) cookie = `${cookie}; ${updated.map(value => value.split(';', 1)[0]).join('; ')}`;
  const result = await response.json();
  console.log(JSON.stringify({ gate: endpoint, http: response.status, code: result.code,
    success: result.success, taskId: result.data?.taskId, status: result.data?.status, reason: result.data?.reason, traceId: result.trace_id }));
  return { response, result };
}
if (companionMode) {
  const capabilities = await apiAt('learning-companion', 'capabilities');
  assert(capabilities.response.ok && capabilities.result.data?.enabled === true, 'COMPANION_CAPABILITIES_UNAVAILABLE');
  const createRequestId = qualificationManifest.requestIds.conversationCreate;
  const created = await apiAt('learning-companion', 'conversations', { requestId: createRequestId,
    consent: { accepted: true, termsVersion: capabilities.result.data.termsVersion, profileVersion: capabilities.result.data.profileVersion } });
  const conversationId = created.result.data?.conversationId;
  assert(created.response.status === 201 && /^[0-9a-f-]{36}$/i.test(conversationId ?? ''), 'COMPANION_ADMISSION_FAILED');
  const conversation = await apiAt('learning-companion', `conversations/${conversationId}`);
  assert(conversation.response.ok && conversation.result.data?.conversationId === conversationId, 'COMPANION_READBACK_FAILED');
  const turnRequestId = qualificationManifest.requestIds.companion[0];
  const admitted = await apiAt('learning-companion', `conversations/${conversationId}/turns`, {
    requestId: turnRequestId, expectedRevision: conversation.result.data.revision, text: 'Summarize the current learning conversation in one short sentence.',
  });
  const turnId = admitted.result.data?.turnId;
  assert(admitted.response.status === 202 && /^[0-9a-f-]{36}$/i.test(turnId ?? ''), 'COMPANION_TURN_ADMISSION_FAILED');
  const [conversationReadback, turnReadback] = await Promise.all([
    apiAt('learning-companion', `conversations/${conversationId}`),
    apiAt('learning-companion', `conversations/${conversationId}/turns/${turnId}`),
  ]);
  assert(conversationReadback.response.ok && conversationReadback.result.data?.conversationId === conversationId,
    'COMPANION_CONVERSATION_READBACK_FAILED');
  assert(turnReadback.response.ok && turnReadback.result.data?.turnId === turnId, 'COMPANION_TURN_READBACK_FAILED');
  console.log(JSON.stringify({ gate: 'companion-check-http-preflight', verdict: 'PASS', conversationId, turnId,
    turnStatus: turnReadback.result.data.status, realProviderCallsAuthorized: 0 }));
} else {
const api = (endpoint, body, expectedActor) => apiAt('learning-operator', endpoint, body, expectedActor);
const capabilities = await api('capabilities');
assert(capabilities.response.ok && capabilities.result.data?.enabled, 'OPERATOR_CAPABILITIES_UNAVAILABLE');
const profile = capabilities.result.data;
const input = { requestId, kind: 'GOAL_TO_SKILLS', goal: 'Tôi muốn học SQL cơ bản. Hãy hỏi một câu để làm rõ mục tiêu.',
  consent: { accepted: true, profileVersion: profile.profileVersion, termsVersion: profile.termsVersion } };
const admitted = await api('tasks', input);
assert(admitted.response.ok && admitted.result.data?.taskId === taskId, 'ADMISSION_NOT_QUALIFIED');
const read = await api(`tasks/${taskId}`);
assert(read.response.ok && read.result.data?.taskId === taskId, 'PERSISTED_READBACK_NOT_QUALIFIED');
const byRequest = await api(`tasks?requestId=${requestId}`);
assert(byRequest.response.ok && byRequest.result.data?.taskId === taskId, 'REQUEST_READBACK_NOT_QUALIFIED');
const wrongActor = await api(`tasks/${taskId}`, undefined, 'foreign-preflight-actor');
assert(wrongActor.response.status === 409, 'ACTOR_BINDING_NOT_QUALIFIED');
const wrongTask = await api(`tasks/${foreignId}`);
assert(wrongTask.response.status === 403, 'TASK_SCOPE_NOT_QUALIFIED');
const denied = await api(`tasks/${taskId}/confirm`, { requestId: confirmId,
  expectedTaskRevision: read.result.data.taskRevision ?? read.result.data.revision ?? 1,
  operationId: foreignId, proposalRevision: 1, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64) });
assert(denied.response.status === 403, 'OWNER_CONFIRM_GUARD_NOT_QUALIFIED');
const foreign = await api('tasks', { ...input, requestId: foreignId });
assert(foreign.response.status === 403, 'REQUEST_SCOPE_GUARD_NOT_QUALIFIED');
console.log(JSON.stringify({ gate: 'http-preflight', verdict: 'PASS', taskId, realProviderCallsAuthorized: 0 }));
}
