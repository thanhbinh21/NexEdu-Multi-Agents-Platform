import 'reflect-metadata';
import { Controller, Get, Module, type INestApplication, UseGuards } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deriveAgentTaskId } from '@lms/nestjs-common';
import { AGENT_QUALIFICATION_POLICY, AgentQualificationGuard, CompanionQualificationBindings, deriveLearningQualificationPolicy,
  parseAgentQualificationPolicy, resolveAgentQualificationPolicy } from '../../src/modules/agent-owner/facade/qualification-guard.js';

const runId = 'run-2026-11-13';
const actorId = 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a23';
const requestId = '44444444-4444-4444-8444-444444444444';
const taskId = deriveAgentTaskId(actorId, requestId);
const admissionPath = '/api/learning-operator/tasks';
const manifestRunId = '99999999-9999-4999-8999-999999999999';
const qualificationManifest = JSON.stringify({ version: 1, runId: manifestRunId, mode: 'CHECK', actorId: 'nexedu-canonical-student-free',
  requestIds: { conversationCreate: requestId, companion: ['55555555-5555-4555-8555-555555555555'], operator: '88888888-8888-4888-8888-888888888888' },
  limits: { maxPhysicalCalls: 6 } });

describe('Learning qualification policy derivation', () => {
  it('permits exact draft cancellation in CHECK integration while denying confirmation and malformed grants', () => {
    const base = JSON.parse(qualificationManifest);
    const task = deriveAgentTaskId(base.actorId, base.requestIds.operator);
    const cancelId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const manifest = { ...base, scope: 'OPERATOR_ONLY', draftOnlyIntegration: true,
      admissions: { operator: { requestId: base.requestIds.operator, kind: 'GOAL_TO_SKILLS', goal: 'SQL',
        consent: { accepted: true, termsVersion: 'unit-terms', profileVersion: 'unit-profile' } } },
      operatorDialogue: { replies: [] }, draftCancel: { requestId: cancelId }, resources: { taskId: task } };
    const policy = deriveLearningQualificationPolicy(JSON.stringify(manifest));
    const guard = new AgentQualificationGuard(policy, new CompanionQualificationBindings(policy));
    expect(guard.canActivate(context({ method: 'POST', path: `/api/learning-operator/tasks/${task}/cancel`,
      actor: base.actorId, requestedRun: manifestRunId, body: { requestId: cancelId, expectedTaskRevision: 2 } }))).toBe(true);
    expect(() => guard.canActivate(context({ method: 'POST', path: `/api/learning-operator/tasks/${task}/confirm`,
      actor: base.actorId, requestedRun: manifestRunId, body: { requestId: cancelId, expectedTaskRevision: 2 } }))).toThrow();
    for (const invalid of [{ mode: 'LIVE' }, { ownerApply: true }, { draftCancel: undefined }, { admissions: undefined }, { resources: { taskId } }]) {
      expect(() => deriveLearningQualificationPolicy(JSON.stringify({ ...manifest, ...invalid }))).toThrow();
    }
  });
  it('allows only declared clarification request IDs on the original task input route', () => {
    const replyId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const policy = deriveLearningQualificationPolicy(JSON.stringify({ ...JSON.parse(qualificationManifest), scope: 'OPERATOR_ONLY',
      operatorDialogue: { replies: [{ requestId: replyId, answer: 'PostgreSQL beginner' }] } }));
    const qualified = new AgentQualificationGuard(policy, new CompanionQualificationBindings(policy));
    expect(qualified.canActivate(context({ method: 'POST', path: `/api/learning-operator/tasks/${policy.taskIds[0]}/input`,
      actor: policy.actorId, requestedRun: manifestRunId, body: { requestId: replyId, expectedTaskRevision: 2, answer: 'PostgreSQL beginner' } }))).toBe(true);
    expect(() => qualified.canActivate(context({ method: 'POST', path: `/api/learning-operator/tasks/${policy.taskIds[0]}/input`,
      actor: policy.actorId, requestedRun: manifestRunId, body: { requestId: requestId } }))).toThrow();
  });
  it('allows one schema-valid Owner confirmation only for a LIVE bound Operator Apply grant', () => {
    const manifest = { ...JSON.parse(qualificationManifest), mode: 'LIVE', scope: 'OPERATOR_ONLY', ownerApply: true,
      operatorDialogue: { replies: [] }, resources: { taskId: deriveAgentTaskId('nexedu-canonical-student-free', '88888888-8888-4888-8888-888888888888') } };
    const policy = deriveLearningQualificationPolicy(JSON.stringify(manifest));
    expect(policy).toMatchObject({ ownerApply: true, taskIds: [manifest.resources.taskId] });
    const qualified = new AgentQualificationGuard(policy, new CompanionQualificationBindings(policy));
    const path = `/api/learning-operator/tasks/${manifest.resources.taskId}/confirm`;
    const body = { requestId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', expectedTaskRevision: 2,
      operationId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', proposalRevision: 1, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64) };
    expect(qualified.canActivate(context({ method: 'POST', path, actor: manifest.actorId, requestedRun: manifestRunId, body }))).toBe(true);
    expect(qualified.canActivate(context({ method: 'POST', path: path.replace('/confirm', '/cancel'), actor: manifest.actorId,
      requestedRun: manifestRunId, body: { requestId: body.requestId, expectedTaskRevision: 1 } }))).toBe(true);
    expect(() => qualified.canActivate(context({ method: 'POST', path, actor: 'other-actor', requestedRun: manifestRunId, body }))).toThrow();
    expect(() => qualified.canActivate(context({ method: 'POST', path: path.replace(manifest.resources.taskId, taskId),
      actor: manifest.actorId, requestedRun: manifestRunId, body }))).toThrow();
    expect(() => qualified.canActivate(context({ method: 'POST', path, actor: manifest.actorId, requestedRun: manifestRunId,
      body: { ...body, unexpected: true } }))).toThrow();
    for (const invalid of [{ mode: 'CHECK' }, { scope: undefined }, { operatorDialogue: undefined },
      { resources: { taskId: taskId } }]) {
      expect(() => deriveLearningQualificationPolicy(JSON.stringify({ ...manifest, ...invalid }))).toThrow('Invalid Learning qualification manifest');
    }
  });
  it('allows only an exact DRAFT cancellation under a separate no-Apply qualification grant', () => {
    const cancelId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const task = deriveAgentTaskId('nexedu-canonical-student-free', '88888888-8888-4888-8888-888888888888');
    const manifest = { ...JSON.parse(qualificationManifest), mode: 'LIVE', scope: 'OPERATOR_ONLY', draftCancel: { requestId: cancelId },
      operatorDialogue: { replies: [] }, resources: { taskId: task } };
    const policy = deriveLearningQualificationPolicy(JSON.stringify(manifest));
    expect(policy.taskIds).toEqual([task]);
    expect(policy.ownerApply).toBeUndefined();
    const qualified = new AgentQualificationGuard(policy, new CompanionQualificationBindings(policy));
    const path = `/api/learning-operator/tasks/${task}/cancel`;
    const body = { requestId: cancelId, expectedTaskRevision: 4 };
    expect(qualified.canActivate(context({ method: 'POST', path, actor: manifest.actorId, requestedRun: manifestRunId, body }))).toBe(true);
    expect(() => qualified.canActivate(context({ method: 'POST', path, actor: manifest.actorId, requestedRun: manifestRunId,
      body: { ...body, requestId } }))).toThrow();
    expect(() => qualified.canActivate(context({ method: 'POST', path: path.replace('/cancel', '/confirm'),
      actor: manifest.actorId, requestedRun: manifestRunId, body }))).toThrow();
  });
  it('allows one exact changed-goal message without permitting confirmation', () => {
    const messageId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const task = deriveAgentTaskId('nexedu-canonical-student-free', '88888888-8888-4888-8888-888888888888');
    const manifest = { ...JSON.parse(qualificationManifest), mode: 'LIVE', scope: 'OPERATOR_ONLY',
      operatorDialogue: { replies: [], changedGoal: { requestId: messageId, text: 'Use PostgreSQL instead' } }, resources: { taskId: task } };
    const policy = deriveLearningQualificationPolicy(JSON.stringify(manifest));
    const qualified = new AgentQualificationGuard(policy, new CompanionQualificationBindings(policy));
    const path = `/api/learning-operator/tasks/${task}/messages`;
    expect(qualified.canActivate(context({ method: 'POST', path, actor: manifest.actorId, requestedRun: manifestRunId,
      body: { requestId: messageId, expectedTaskRevision: 4, text: 'Use PostgreSQL instead' } }))).toBe(true);
    expect(() => qualified.canActivate(context({ method: 'POST', path, actor: manifest.actorId, requestedRun: manifestRunId,
      body: { requestId: messageId, expectedTaskRevision: 4, text: 'Different goal' } }))).toThrow();
    expect(() => qualified.canActivate(context({ method: 'POST', path: `/api/learning-operator/tasks/${task}/confirm`,
      actor: manifest.actorId, requestedRun: manifestRunId, body: { requestId: messageId } }))).toThrow();
  });
  it('binds Companion-only routes and turn payloads to the frozen public refs', () => {
    const refs = [{ kind: 'PUBLIC_ROADMAP', id: 'roadmap.sql' }];
    const turnIds = ['55555555-5555-4555-8555-555555555555', '66666666-6666-4666-8666-666666666666'];
    const manifest = { ...JSON.parse(qualificationManifest), scope: 'COMPANION_ONLY',
      requestIds: { ...JSON.parse(qualificationManifest).requestIds, companion: [...JSON.parse(qualificationManifest).requestIds.companion, '66666666-6666-4666-8666-666666666666'] },
      admissions: { conversation: { requestId, consent: { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' } },
        companion: turnIds.map((id, index) => ({ requestId: id, expectedRevision: index + 1, text: index ? 'Explain that part' : 'Explain SQL',
          ...(index === 0 ? { contextRefs: refs, contextSnapshot: [{ ref: refs[0], contentHash: 'a'.repeat(64) }] } : {}) })) } };
    const policy = deriveLearningQualificationPolicy(JSON.stringify(manifest));
    expect(policy.taskIds).toEqual([]);
    expect(policy.routes.some(route => route.path.includes('learning-operator'))).toBe(false);
    const bindings = new CompanionQualificationBindings(policy);
    const qualified = new AgentQualificationGuard(policy, bindings);
    const conversationId = '77777777-7777-4777-8777-777777777777';
    qualified.recordConversation(policy.actorId, requestId, conversationId);
    expect(qualified.canActivate(context({ method: 'GET', path: '/api/learning-companion/conversations', actor: policy.actorId,
      requestedRun: manifestRunId, body: null }))).toBe(true);
    expect(() => qualified.canActivate(context({ method: 'GET', path: '/api/learning-companion/conversations', actor: 'foreign-actor',
      requestedRun: manifestRunId, body: null }))).toThrow();
    const turnPath = `/api/learning-companion/conversations/${conversationId}/turns`;
    expect(qualified.canActivate(context({ method: 'POST', path: turnPath, actor: policy.actorId, requestedRun: manifestRunId,
      body: manifest.admissions.companion[0] }))).toBe(true);
    expect(() => qualified.canActivate(context({ method: 'POST', path: turnPath, actor: policy.actorId, requestedRun: manifestRunId,
      body: { ...manifest.admissions.companion[0], contextRefs: [{ kind: 'MY_ROADMAP', id: taskId }] } }))).toThrow();
  });
  it('excludes Companion admissions from an Operator-only manifest', () => {
    const policy = deriveLearningQualificationPolicy(JSON.stringify({ ...JSON.parse(qualificationManifest), scope: 'OPERATOR_ONLY' }));
    expect(policy.companion).toBeUndefined();
    expect(policy.requestIds).toEqual(['88888888-8888-4888-8888-888888888888']);
    expect(policy.routes.some(route => route.path.includes('learning-companion'))).toBe(false);
  });
  it('binds the exact Operator admission including its backup consent profile', () => {
    const base = JSON.parse(qualificationManifest);
    const task = deriveAgentTaskId(base.actorId, base.requestIds.operator);
    const admission = { requestId: base.requestIds.operator, kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL',
      consent: { accepted: true, termsVersion: 'gemini-terms-v1', profileVersion: 'gemini-profile-v1' },
      backupConsent: { accepted: true, termsVersion: 'openrouter-terms-v1', profileVersion: 'openrouter-profile-v1' } };
    const manifest = { ...base, scope: 'OPERATOR_ONLY', operatorDialogue: { replies: [] },
      resources: { taskId: task }, admissions: { operator: admission },
      openRouterRoute: { profileVersion: 'openrouter-profile-v1', endpointTag: 'antdigital/fp8' } };
    const policy = deriveLearningQualificationPolicy(JSON.stringify(manifest));
    expect(policy.operatorAdmission).toEqual(admission);
    const qualified = new AgentQualificationGuard(policy, new CompanionQualificationBindings(policy));
    const path = '/api/learning-operator/tasks';
    expect(qualified.canActivate(context({ method: 'POST', path, actor: base.actorId, requestedRun: manifestRunId, body: admission }))).toBe(true);
    expect(() => qualified.canActivate(context({ method: 'POST', path, actor: base.actorId, requestedRun: manifestRunId,
      body: { ...admission, backupConsent: { ...admission.backupConsent, profileVersion: 'unapproved-profile' } } }))).toThrow();
    expect(() => qualified.canActivate(context({ method: 'POST', path, actor: base.actorId, requestedRun: manifestRunId,
      body: { ...admission, goal: 'Different task' } }))).toThrow();
  });
  it('derives only the original companion and operator admissions and their exact read routes', () => {
    const policy = deriveLearningQualificationPolicy(qualificationManifest);

    expect(policy).toMatchObject({ mode: 'INFERENCE_ONLY', runId: manifestRunId, actorId: 'nexedu-canonical-student-free',
      requestIds: [requestId, '55555555-5555-4555-8555-555555555555', '88888888-8888-4888-8888-888888888888'],
      companion: { createRequestId: requestId, turnRequestIds: ['55555555-5555-4555-8555-555555555555'] } });
    expect(policy.taskIds).toEqual([deriveAgentTaskId('nexedu-canonical-student-free', '88888888-8888-4888-8888-888888888888')]);
    expect(policy.routes).toContainEqual({ method: 'GET', path: '/api/learning-companion/capabilities' });
    expect(policy.routes).toContainEqual({ method: 'POST', path: '/api/learning-companion/conversations' });
    expect(policy.routes).toContainEqual({ method: 'GET', path: '/api/learning-operator/capabilities' });
    expect(policy.routes).toContainEqual({ method: 'POST', path: admissionPath });
    expect(policy.routes).toContainEqual({ method: 'GET', path: `/api/learning-operator/tasks/${policy.taskIds[0]}` });
    expect(policy.routes).toContainEqual({ method: 'POST', path: `/api/learning-operator/tasks/${policy.taskIds[0]}/confirm` });
    expect(policy.routes.some(({ path }) => path === '/api/learning-companion/conversations')).toBe(true);
    expect(policy.routes.some(({ path }) => path === '/api/learning-companion/conversations/11111111-1111-4111-8111-111111111111')).toBe(false);
    const qualified = new AgentQualificationGuard(policy, new CompanionQualificationBindings(policy));
    const manifestActor = 'nexedu-canonical-student-free';
    expect(qualified.canActivate(context({ method: 'GET', path: '/api/learning-operator/tasks', actor: manifestActor,
      requestedRun: manifestRunId, body: null, query: { requestId: '88888888-8888-4888-8888-888888888888' } }))).toBe(true);
    expect(() => qualified.canActivate(context({ method: 'GET', path: '/api/learning-operator/tasks', actor: manifestActor,
      requestedRun: manifestRunId, body: null, query: { requestId: '11111111-1111-4111-8111-111111111111' } }))).toThrow();
    expect(() => qualified.canActivate(context({ method: 'POST', path: `/api/learning-operator/tasks/${policy.taskIds[0]}/confirm`,
      actor: manifestActor, requestedRun: manifestRunId, body: null }))).toThrow();
  });

  it('rejects invalid manifests and conflicting explicit policies while preserving explicit-only policies', () => {
    expect(() => deriveLearningQualificationPolicy(JSON.stringify({ version: 1, runId, mode: 'CHECK', actorId: 'actor',
      requestIds: { conversationCreate: 'bad', companion: [], operator: requestId } }))).toThrow('Invalid Learning qualification manifest');
    const derived = deriveLearningQualificationPolicy(qualificationManifest);
    expect(resolveAgentQualificationPolicy(undefined, qualificationManifest)).toEqual(derived);
    expect(resolveAgentQualificationPolicy(JSON.stringify(derived), qualificationManifest)).toEqual(derived);
    expect(() => resolveAgentQualificationPolicy(JSON.stringify({ ...derived, actorId: 'other-actor' }), qualificationManifest))
      .toThrow('Conflicting Agent qualification policy and manifest');
    expect(resolveAgentQualificationPolicy(JSON.stringify({ mode: 'INFERENCE_ONLY', runId, actorId,
      requestIds: [requestId], taskIds: [taskId], routes: [{ method: 'GET', path: `/api/learning-operator/tasks/${taskId}` }] })))
      .toMatchObject({ actorId, requestIds: [requestId] });
  });
});

function guard(overrides: Record<string, unknown> = {}) {
  const policy = parseAgentQualificationPolicy(JSON.stringify({ mode: 'INFERENCE_ONLY', runId, actorId,
    requestIds: [requestId], taskIds: [taskId], routes: [
      { method: 'POST', path: admissionPath },
      { method: 'GET', path: admissionPath },
      { method: 'GET', path: `/api/learning-operator/tasks/${taskId}` },
      { method: 'POST', path: `/api/learning-operator/tasks/${taskId}/cancel` },
      { method: 'POST', path: `/api/learning-operator/tasks/${taskId}/confirm` },
      { method: 'POST', path: `/api/learning-companion/conversations/${taskId}/actions/roadmap` },
    ], ...overrides }));
  return new AgentQualificationGuard(policy, new CompanionQualificationBindings(policy));
}

function context({ method = 'POST', path = admissionPath, actor = actorId,
  requestedRun = runId, body = { requestId }, query, }: { method?: string; path?: string; actor?: string; requestedRun?: string | null; body?: unknown; query?: Record<string, unknown> } = {}) {
  const req = { method, originalUrl: path, path, headers: { 'x-user-id': actor,
    ...(requestedRun === null ? {} : { 'x-agent-qualification-run-id': requestedRun }) }, body, query };
  return { switchToHttp: () => ({ getRequest: () => req }) } as any;
}

describe('AgentQualificationGuard', () => {
  it('admits a start only for the exact actor, request and derived task in this process run', () => {
    const qualified = guard();
    expect(qualified.canActivate(context())).toBe(true);
    expect(qualified.canActivate(context({ requestedRun: null }))).toBe(true);
    expect(() => qualified.canActivate(context({ actor: 'another-actor' }))).toThrow();
    expect(() => qualified.canActivate(context({ requestedRun: 'another-run' }))).toThrow();
    expect(() => qualified.canActivate(context({ body: { requestId: '55555555-5555-4555-8555-555555555555' } }))).toThrow();
    const alternateRequest = '55555555-5555-4555-8555-555555555555';
    const onlyOriginalTask = guard({ requestIds: [requestId, alternateRequest] });
    expect(() => onlyOriginalTask.canActivate(context({ body: { requestId: alternateRequest } }))).toThrow();
  });

  it('admits only exact task read and cancel routes', () => {
    const qualified = guard();
    expect(qualified.canActivate(context({ method: 'GET', path: `/api/learning-operator/tasks/${taskId}`, body: undefined }))).toBe(true);
    expect(qualified.canActivate(context({ path: `/api/learning-operator/tasks/${taskId}/cancel` }))).toBe(true);
    expect(() => qualified.canActivate(context({ method: 'GET', path: '/api/learning-operator/tasks', body: null,
      query: { requestId: '55555555-5555-4555-8555-555555555555' } }))).toThrow();
    expect(() => qualified.canActivate(context({ method: 'GET', path: `/api/learning-operator/tasks/11111111-1111-4111-8111-111111111111`, body: undefined }))).toThrow();
  });
  it('allows the exact owner-filtered active task index as a read-only scoped route', () => {
    const qualified = guard({ routes: [{ method: 'GET', path: admissionPath }] });
    expect(qualified.canActivate(context({ method: 'GET', path: admissionPath, body: undefined, query: { active: 'true' } }))).toBe(true);
    expect(() => qualified.canActivate(context({ method: 'GET', path: admissionPath, body: null,
      query: { active: 'true', ownerId: actorId } }))).toThrow();
  });
  it('allows only exact, mode-bound workspace draft routes in a scoped session', () => {
    const route = '/api/agent-workspace/drafts/operator';
    const qualified = guard({ routes: ['GET', 'POST', 'DELETE'].map(method => ({ method, path: route })) });
    expect(qualified.canActivate(context({ method: 'GET', path: route, body: null, query: {} }))).toBe(true);
    const save = { expectedDraftId: null, expectedRevision: 0, requestId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      content: { mode: 'OPERATOR', text: 'Learn SQL' } };
    expect(qualified.canActivate(context({ method: 'POST', path: route, body: save }))).toBe(true);
    expect(qualified.canActivate(context({ method: 'DELETE', path: route, body: {
      expectedDraftId: null, expectedRevision: 0, requestId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    } }))).toBe(true);
    expect(() => qualified.canActivate(context({ method: 'POST', path: route,
      body: { ...save, content: { mode: 'COMPANION', text: 'wrong mode' } } }))).toThrow();
    expect(() => qualified.canActivate(context({ method: 'GET', path: route, actor: 'other-actor', body: null, query: {} }))).toThrow();
    expect(() => qualified.canActivate(context({ method: 'GET', path: '/api/agent-workspace/drafts/companion', body: null, query: {} }))).toThrow();
  });

  it('checks the derived task tuple on GET-by-requestId', () => {
    const alternateRequest = '55555555-5555-4555-8555-555555555555';
    const qualified = guard({ requestIds: [requestId, alternateRequest] });
    expect(qualified.canActivate(context({ method: 'GET', path: admissionPath, body: null, query: { requestId } }))).toBe(true);
    expect(() => qualified.canActivate(context({ method: 'GET', path: admissionPath, body: null,
      query: { requestId: alternateRequest } }))).toThrow();
  });

  it('always blocks Owner confirmation and Companion roadmap actions in inference-only mode', () => {
    const qualified = guard();
    expect(() => qualified.canActivate(context({ path: `/api/learning-operator/tasks/${taskId}/confirm` }))).toThrow();
    expect(() => qualified.canActivate(context({ path: `/api/learning-companion/conversations/${taskId}/actions/roadmap` }))).toThrow();
  });

  it('fails closed when the process policy is malformed', () => {
    expect(() => parseAgentQualificationPolicy('{')).toThrow('Invalid Agent qualification policy');
  });

  it('binds companion conversation and turn IDs only after successful admissions', () => {
    const policy = parseAgentQualificationPolicy(JSON.stringify({
      mode: 'INFERENCE_ONLY', runId, actorId, requestIds: [requestId], taskIds: [taskId],
      routes: [{ method: 'GET', path: `/api/learning-operator/tasks/${taskId}` }],
      companion: { createRequestId: requestId, turnRequestIds: ['55555555-5555-4555-8555-555555555555'] },
    }));
    const qualified = new AgentQualificationGuard(policy, new CompanionQualificationBindings(policy));
    const conversationId = '66666666-6666-4666-8666-666666666666';
    const turnId = '77777777-7777-4777-8777-777777777777';
    const registered = (method: string, path: string, body?: unknown) => context({ method, path, body });

    expect(() => qualified.canActivate(registered('GET', `/api/learning-companion/conversations/${conversationId}`, undefined))).toThrow();
    expect(qualified.canActivate(registered('POST', '/api/learning-companion/conversations', { requestId }))).toBe(true);
    expect(() => qualified.canActivate(registered('GET', `/api/learning-companion/conversations/${conversationId}`, undefined))).toThrow();
    qualified.recordConversation(actorId, requestId, conversationId);
    expect(qualified.canActivate(registered('GET', `/api/learning-companion/conversations/${conversationId}`, undefined))).toBe(true);
    expect(() => qualified.canActivate(registered('GET', '/api/learning-companion/conversations', undefined))).toThrow();
    expect(qualified.canActivate(registered('POST', `/api/learning-companion/conversations/${conversationId}/turns`, {
      requestId: '55555555-5555-4555-8555-555555555555', expectedRevision: 1, text: 'Explain SQL',
    }))).toBe(true);
    expect(() => qualified.canActivate(registered('POST', `/api/learning-companion/conversations/${conversationId}/turns`, {
      requestId: '88888888-8888-4888-8888-888888888888',
    }))).toThrow();
    qualified.recordTurn(actorId, conversationId, '55555555-5555-4555-8555-555555555555', turnId);
    expect(qualified.canActivate(registered('GET', `/api/learning-companion/conversations/${conversationId}/turns/${turnId}`, undefined))).toBe(true);
    qualified.recordConversation(actorId, requestId, conversationId);
    expect(qualified.canActivate(registered('GET', `/api/learning-companion/conversations/${conversationId}/turns/${turnId}`, undefined))).toBe(true);
    expect(() => qualified.canActivate(registered('GET', `/api/learning-companion/conversations/${conversationId}/turns/11111111-1111-4111-8111-111111111111`, undefined))).toThrow();
    expect(() => qualified.canActivate(registered('DELETE', `/api/learning-companion/conversations/${conversationId}`, undefined))).toThrow();
    expect(() => qualified.canActivate(registered('POST', `/api/learning-companion/conversations/${conversationId}/actions/roadmap`, {}))).toThrow();
  });
});

@Controller('api/learning-operator/tasks')
@UseGuards(AgentQualificationGuard)
class QualificationGuardHttpController {
  @Get(':taskId')
  getTask() { return { success: true }; }
}

@Module({
  controllers: [QualificationGuardHttpController],
  providers: [AgentQualificationGuard, { provide: AGENT_QUALIFICATION_POLICY, useFactory: parseAgentQualificationPolicy }],
})
class QualificationGuardHttpModule {}

describe('AgentQualificationGuard Nest HTTP DI', () => {
  let app: INestApplication;
  const previousPolicy = process.env.NEXEDU_AGENT_QUALIFICATION_POLICY_JSON;

  beforeAll(async () => {
    process.env.NEXEDU_AGENT_QUALIFICATION_POLICY_JSON = JSON.stringify({
      mode: 'INFERENCE_ONLY', runId: 'run-http', actorId, requestIds: [requestId], taskIds: [taskId],
      routes: [{ method: 'GET', path: `/api/learning-operator/tasks/${taskId}` }],
    });
    app = await NestFactory.create(QualificationGuardHttpModule, { logger: false });
    app.use((req: any, _res: any, next: () => void) => {
      req.user = { userId: actorId };
      next();
    });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    if (previousPolicy === undefined) delete process.env.NEXEDU_AGENT_QUALIFICATION_POLICY_JSON;
    else process.env.NEXEDU_AGENT_QUALIFICATION_POLICY_JSON = previousPolicy;
  });

  it('allows the exact task and forbids another task before its handler runs', async () => {
    const known = await request(app.getHttpServer()).get(`/api/learning-operator/tasks/${taskId}`);
    const foreign = await request(app.getHttpServer()).get('/api/learning-operator/tasks/11111111-1111-4111-8111-111111111111');

    expect(known.status).toBe(200);
    expect(foreign.status).toBe(403);
  });
});
