import { describe, expect, it } from 'vitest';
import { loadAgentOwnerPolicy } from './policies/agent-owner.policy.js';
import { AI_POLICY } from './policies/ai-policy.js';
import { AgentOwnerService } from './agent-owner.service.js';
import { LearningOperatorFacadeController } from './facade/agent-facade.controller.js';

const taskId = '11111111-1111-4111-8111-111111111111';
const planId = '22222222-2222-4222-8222-222222222222';
const now = new Date('2026-12-05T00:00:00Z');
function check(overrides: Record<string, unknown> = {}) {
  const service = Object.create(AgentOwnerService.prototype) as any;
  service.policy = { developmentCreateGrant: {
    operational: true, startsAt: '2026-12-04T00:00:00Z', expiresAt: null,
    operationalOwnerActions: { operations: ['RENAME_TITLE'] },
    nativeOperations: ['EDIT_COMPOSED_STRUCTURE'], nativeTaskIds: [taskId],
    nativeTargetPlanIds: [planId], maxNativeEffects: 1,
  } };
  service.assertCreateGrant({ ownerId: 'owner', taskId, kind: 'EDIT_COMPOSED_STRUCTURE',
    recipe: { planId }, state: 'PREPARED', ...overrides }, now, 'owner');
}
describe('scoped Development native authorization alongside standing operations', () => {
  it('accepts only the exact scoped structural edit while retaining standing operations', () => {
    expect(() => check()).not.toThrow();
    expect(() => check({ kind: 'RENAME_TITLE', taskId: 'other' })).not.toThrow();
  });
  it('loads the scoped operational grant and rejects wider structural allowances', () => {
    const grant = { version: 1, id: 'e0518658-f919-4ee1-a961-2c8bc2771411',
      operational: true, startsAt: now.toISOString(), expiresAt: null,
      nativeOperations: ['EDIT_COMPOSED_STRUCTURE'], nativeTaskIds: [taskId],
      nativeTargetPlanIds: [planId], maxNativeEffects: 1 };
    const env = { NODE_ENV: 'development', NEXEDU_OPERATOR_ENABLED: 'true',
      NEXEDU_OPERATOR_APPROVED_POLICY: AI_POLICY.operator.approvalVersion,
      NEXEDU_OPERATOR_ALLOW_APPLY: 'true', NEXEDU_DEV_LOOPBACK_ONLY: 'true' };
    const load = (value: unknown) => loadAgentOwnerPolicy({ ...env,
      LEARNING_DEVELOPMENT_CREATE_GRANT_JSON: JSON.stringify(value) });
    expect(load(grant).developmentCreateGrant).toMatchObject(grant);
    expect(() => load({ ...grant, maxNativeEffects: 2 })).toThrow('INVALID_LEARNING_DEVELOPMENT_CREATE_GRANT');
  });
  it('rejects different actor, task, target and operation', () => {
    for (const input of [{ ownerId: 'other' }, { taskId: 'other' },
      { recipe: { planId: 'other' } }, { kind: 'ARCHIVE' }]) {
      expect(() => check(input)).toThrow('OUTSIDE_SCOPE');
    }
  });
});

it('allows explicitly configured Production creation without admitting Development grants', () => {
  const env = { NODE_ENV: 'production', NEXEDU_OPERATOR_ENABLED: 'true', NEXEDU_OPERATOR_ALLOW_APPLY: 'true',
    NEXEDU_OPERATOR_APPROVED_POLICY: AI_POLICY.operator.approvalVersion };
  expect(loadAgentOwnerPolicy(env)).toMatchObject({ enabled: true, allowApply: true });
  expect(loadAgentOwnerPolicy({ ...env, NEXEDU_OPERATOR_APPROVED_POLICY: '' }).enabled).toBe(false);
  expect(loadAgentOwnerPolicy({ ...env, NEXEDU_OPERATOR_ALLOW_APPLY: 'false' }).allowApply).toBe(false);
  expect(() => loadAgentOwnerPolicy({ ...env, LEARNING_DEVELOPMENT_CREATE_GRANT_JSON: '{}' })).toThrow();
});

describe('Production roadmap operations', () => {
  const env = { NODE_ENV: 'production', NEXEDU_OPERATOR_ENABLED: 'true', NEXEDU_OPERATOR_ALLOW_APPLY: 'true',
    NEXEDU_OPERATOR_APPROVED_POLICY: AI_POLICY.operator.approvalVersion };
  const service = Object.create(AgentOwnerService.prototype) as any;
  service.policy = loadAgentOwnerPolicy(env);
  const authorize = (kind: string, ownerId = 'owner', target = planId) => service.assertCreateGrant({
    kind, ownerId, recipe: { mode: kind, planId: target }, state: 'PREPARED',
  }, now, 'owner');

  it.each(['ADD_SKILL', 'ARCHIVE', 'RENAME_TITLE', 'REORDER_PLACEMENTS', 'REMOVE_PLACEMENTS',
    'ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER', 'EDIT_COMPOSED_STRUCTURE'])('allows only owned, targeted %s', kind => {
    expect(() => authorize(kind)).not.toThrow();
    expect(() => authorize(kind, 'other')).toThrow('OUTSIDE_SCOPE');
    expect(() => authorize(kind, 'owner', '')).toThrow('OUTSIDE_SCOPE');
  });
  it('rejects unknown actions and unapproved deployment contexts', () => {
    expect(() => authorize('DELETE')).toThrow('OUTSIDE_SCOPE');
    expect(() => authorize('APPEND')).toThrow('OUTSIDE_SCOPE');
    for (const override of [{ NODE_ENV: 'development' }, { NEXEDU_OPERATOR_ALLOW_APPLY: 'false' }]) {
      const denied = Object.create(service);
      denied.policy = loadAgentOwnerPolicy({ ...env, ...override });
      expect(() => denied.assertCreateGrant({ kind: 'ARCHIVE', ownerId: 'owner', recipe: { mode: 'ARCHIVE', planId } },
        now, 'owner')).toThrow('OUTSIDE_SCOPE');
    }
  });
  it.each([true, false])('aligns visible actions with AI authorization %s', async allowApply => {
    const controller = new LearningOperatorFacadeController({ request: async () => ({
      enabled: true, allowApply, supportedKinds: ['GOAL_TO_SKILLS', 'EDIT_OWNED_ROADMAP'],
    }) } as never, service);
    const res = { status: () => res, json: (body: unknown) => body };
    const result = await controller.capabilities({ headers: { 'x-user-id': 'owner', 'x-user-role': 'learner' } } as never, res as never);
    expect((result as any).data.supportedKinds).toEqual(allowApply
      ? ['GOAL_TO_SKILLS', 'EDIT_OWNED_ROADMAP', 'ARCHIVE_CREATED_PLAN'] : ['GOAL_TO_SKILLS']);
  });
});
