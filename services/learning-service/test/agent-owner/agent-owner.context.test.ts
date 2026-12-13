import { describe, expect, it, vi } from 'vitest';
import type { TaskActor } from '../../src/modules/agent-owner/operator/operator-boundary.js';
import type { ResolvedCompanionContext } from '@lms/types';
import { AgentOwnerService } from '../../src/modules/agent-owner/agent-owner.service.js';
import { AgentOwnerController } from '../../src/modules/agent-owner/agent-owner.controller.js';
import { LearningOperatorFacadeController } from '../../src/modules/agent-owner/facade/agent-facade.controller.js';
import { AgentAiClient } from '../../src/modules/agent-owner/clients/ai-service-client.js';
import { serviceBodyHash } from '@lms/nestjs-common';
import { personalCommandHash, personalFingerprint, PersonalRoadmapError } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap-command.js';
import { prepareSkillsCreate } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap-skills.js';
import { fixtureCatalog, syntheticConsent, technicalPolicy } from '../learning-operator/fixtures.js';
import { loadAgentOwnerPolicy } from '../../src/modules/agent-owner/policies/agent-owner.policy.js';
import { AI_POLICY } from '../../src/modules/agent-owner/policies/ai-policy.js';

const actorId = 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a23';
const traceId = 'trace-owner-context';
const refs = [{ kind: 'MY_ROADMAP' as const, id: '528253b1-4717-4ff3-b460-bf21c3f58a22' }];
const context: ResolvedCompanionContext = {
  ref: refs[0]!, title: 'My roadmap', scope: 'Roadmap structure only', freshness: { contentHash: 'a'.repeat(64), roadmapRevision: 2 },
  readable: true, providerDisposition: 'LOCAL_ONLY', omittedFields: ['notes'],
  sourceSummary: [{ id: refs[0]!.id, kind: 'ROADMAP', locator: 'owner roadmap structure' }],
};

describe('Learning Operator capability projection', () => {
  const future = new Date(Date.now() + 60_000).toISOString();
  const past = new Date(Date.now() - 60_000).toISOString();
  const capabilities = async (nativeOperations: string[]) => {
    const ai = { request: vi.fn(async () => ({ enabled: true, allowApply: true, providerEnabled: true, provider: 'test' })) };
    const owners = { policy: { allowApply: true, developmentCreateGrant: { operational: false, startsAt: past, expiresAt: future, nativeOperations } } };
    const controller = new LearningOperatorFacadeController(ai as never, owners as never);
    const response: any = { status: vi.fn(), json: vi.fn() };
    response.status.mockReturnValue(response);
    response.json.mockImplementation((body: unknown) => { response.body = body; return response; });
    await controller.capabilities({ headers: { 'x-user-id': actorId, 'x-user-role': 'learner', 'x-trace-id': traceId } } as never, response);
    return response.body.data.supportedKinds as string[];
  };

  it('exposes EDIT_OWNED_ROADMAP for V2 item grants and preserves V1 operations', async () => {
    for (const operation of ['ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER',
      'REMOVE_PLACEMENTS', 'RENAME_TITLE', 'REORDER_PLACEMENTS']) {
      await expect(capabilities([operation])).resolves.toContain('EDIT_OWNED_ROADMAP');
    }
  });
});

describe('Owner composed-child cancellation', () => {
  it('fails startup when the explicit CREATE grant has an unbounded window', () => {
    const grant = { actorId, taskId: '11111111-1111-4111-8111-111111111111',
      operationId: '22222222-2222-4222-8222-222222222222', commandId: '33333333-3333-4333-8333-333333333333',
      proposalRevision: 1, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64),
      startsAt: '2026-11-18T06:00:00.000Z', expiresAt: '2026-11-19T06:00:00.000Z' };
    expect(() => loadAgentOwnerPolicy({ NODE_ENV: 'development', NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON: JSON.stringify(grant) }))
      .toThrow('INVALID_AGENT_OWNER_CREATE_GRANT');
  });

  it('reads only the exact actor-owned hashed cancellation receipt without incrementing its epoch', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const requestId = '44444444-4444-4444-8444-444444444444';
    const request = { taskId, requestId, expectedTaskRevision: 2, controlEpoch: 4, action: 'CANCEL' as const };
    const result = { taskId, requestId, expectedTaskRevision: 2, controlEpoch: 5, action: 'CANCEL', status: 'CANCELLED', replayed: false };
    const receipt = { hash: personalFingerprint(request), request, result };
    const fence = { taskId, ownerId: actorId, controlEpoch: 5, controls: { receipts: { [requestId]: receipt } } };
    const assertActive = vi.fn(async () => undefined);
    const service = new AgentOwnerService({ agentOwnerTaskFence: { findUnique: vi.fn(async () => fence) } } as any, {} as any, {} as any, assertActive);
    const actor = { userId: actorId, userRole: 'learner', traceId };
    await expect(service.findCancellationReceipt(actor, taskId, requestId)).resolves.toEqual({ invalidation: request, ownerAck: { ...result, replayed: true } });
    expect(fence.controlEpoch).toBe(5);
    await expect(service.findCancellationReceipt({ ...actor, userId: 'other' }, taskId, requestId)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    receipt.hash = '0'.repeat(64);
    await expect(service.findCancellationReceipt(actor, taskId, requestId)).rejects.toMatchObject({ code: 'INTEGRITY_FAILURE' });
  });

  it.each([[true, 'CANCELLED'], [false, 'CANCELLED'], [true, 'COMMITTED']] as const)('requires a matching server-owned parent binding before issuing Learning cancellation authority (%s, %s)', async (matching, status) => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const parentTurnId = '22222222-2222-4222-8222-222222222222';
    const conversationId = '33333333-3333-4333-8333-333333333333';
    const requestId = '44444444-4444-4444-8444-444444444444';
    const ai = vi.spyOn(AgentAiClient.prototype, 'request').mockResolvedValue({ taskId, revision: 2, status: 'WAITING_CONFIRMATION',
      ownerControlEpoch: 4, operationId: null, proposalRevision: null, operationStatus: null,
      compositionBinding: { parentTurnId: matching ? parentTurnId : requestId, conversationId } });
    const invalidate = vi.fn(async () => ({ taskId, requestId, action: 'CANCEL', status,
      expectedTaskRevision: 2, controlEpoch: status === 'COMMITTED' ? 4 : 5, replayed: false }));
    const res: any = { status: vi.fn(), json: vi.fn() };
    res.status.mockReturnValue(res); res.json.mockReturnValue(res);
    try {
      await new AgentOwnerController({ invalidate, findCancellationReceipt: vi.fn(async () => null) } as any).cancelComposedChild(taskId,
        { headers: { 'x-trace-id': traceId } } as any, res, { actorId, parentTurnId, conversationId, requestId });
      expect(res.status).toHaveBeenCalledWith(matching ? 200 : 403);
      if (matching) expect(invalidate).toHaveBeenCalledWith(expect.objectContaining({ issuer: 'learning-service',
        audience: 'learning-service', actorId, taskId, purpose: 'agent-owner:invalidate' }),
      expect.objectContaining({ taskId, requestId, expectedTaskRevision: 2, controlEpoch: 4, action: 'CANCEL' }));
      else expect(invalidate).not.toHaveBeenCalled();
    } finally { ai.mockRestore(); }
  });
  it.each([false, true])('replays the original Owner invalidation after AI publishes a newer local task revision (receipt race: %s)', async race => {
    const actorId = 'nexedu-canonical-student-free';
    const taskId = '11111111-1111-4111-8111-111111111111';
    const requestId = '44444444-4444-4444-8444-444444444444';
    const parentTurnId = '22222222-2222-4222-8222-222222222222';
    const conversationId = '33333333-3333-4333-8333-333333333333';
    const invalidation = { taskId, requestId, expectedTaskRevision: 2, controlEpoch: 4, action: 'CANCEL' };
    const ownerAck = { taskId, requestId, expectedTaskRevision: 2, controlEpoch: 5, action: 'CANCEL', status: 'CANCELLED', replayed: true };
    const ai = vi.spyOn(AgentAiClient.prototype, 'request').mockResolvedValue({ taskId, revision: 3, status: 'WAITING_CONFIRMATION',
      ownerControlEpoch: 4, operationId: null, proposalRevision: null, operationStatus: null, compositionBinding: { parentTurnId, conversationId } });
    const invalidate = vi.fn(async () => { throw new PersonalRoadmapError('REQUEST_MISMATCH', 409, 'Mismatch'); });
    const findCancellationReceipt = vi.fn().mockResolvedValueOnce(race ? null : { invalidation, ownerAck }).mockResolvedValue({ invalidation, ownerAck });
    const res: any = { status: vi.fn(), json: vi.fn() }; res.status.mockReturnValue(res); res.json.mockReturnValue(res);
    try {
      await new AgentOwnerController({ invalidate, findCancellationReceipt } as any)
        .cancelComposedChild(taskId, { headers: { 'x-trace-id': traceId } } as any, res, { actorId, parentTurnId, conversationId, requestId });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: { invalidation, ownerAck } }));
      expect(invalidate).toHaveBeenCalledTimes(race ? 1 : 0);
    } finally { ai.mockRestore(); }
  });
});

describe('AgentOwnerService consent-expired cancellation', () => {
  it('accepts only the original authenticated stop while keeping the owner epoch fence', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const requestId = '44444444-4444-4444-8444-444444444444';
    const operationId = '55555555-5555-4555-8555-555555555555';
    const request = { taskId, requestId, expectedTaskRevision: 2, controlEpoch: 4, action: 'CANCEL' as const };
    const command = { id: operationId, taskId, ownerId: actorId, state: 'CONFIRMED' };
    const fence: any = { taskId, ownerId: actorId, kind: 'GOAL_TO_SKILLS', status: 'ACTIVE', controlEpoch: 4,
      currentOperationId: operationId, currentProposalRevision: 1, policyVersion: 'old-policy', manifestVersion: 'old-manifest',
      profileVersion: 'old-profile', consentTermsVersion: 'old-terms', consentProfileVersion: 'old-profile',
      consentExpiresAt: new Date(Date.now() - 1), controls: {} };
    const tx: any = {
      $queryRaw: vi.fn(async () => []),
      agentOwnerTaskFence: { findUnique: vi.fn(async () => fence), update: vi.fn(async ({ data }: any) => Object.assign(fence, data)) },
      agentOwnerCommand: { findFirst: vi.fn(async () => command), update: vi.fn(async ({ data }: any) => Object.assign(command, data)) },
    };
    const prisma: any = { agentOwnerTaskFence: { findUnique: vi.fn(async () => fence) },
      $transaction: vi.fn(async (work: (value: unknown) => unknown) => work(tx)) };
    const policy: any = { enabled: true, allowApply: true, taskTtlMs: 60_000, policyVersion: 'policy-v2', version: 'policy-v2',
      manifestVersion: 'manifest-v2', profileVersion: 'profile-v2' };
    const profile: any = { capability: 'operator-decision', enabled: true, configured: true,
      profileVersion: 'profile-v1', termsVersion: 'current-terms' };
    const active = vi.fn(async () => undefined);
    const getProfile = vi.fn(async () => profile);
    const service = new AgentOwnerService(prisma, {} as never, policy, active, undefined, getProfile);
    const intent: any = { actorId, taskId, requestId, purpose: 'agent-owner:invalidate', method: 'POST',
      path: `/internal/agent-owner/tasks/${taskId}/invalidate`, body: request, bodyHash: serviceBodyHash(request) };

    await expect(service.invalidate(intent, request)).resolves.toMatchObject({ status: 'CANCELLED', controlEpoch: 5 });
    expect(active).toHaveBeenCalledOnce();
    expect(getProfile).not.toHaveBeenCalled();
    expect(command.state).toBe('REVOKED');
    expect(fence).toMatchObject({ status: 'CANCELLED', controlEpoch: 5 });

    await expect(service.invalidate(intent, request)).resolves.toMatchObject({ status: 'CANCELLED', controlEpoch: 5, replayed: true });
    expect(tx.agentOwnerTaskFence.update).toHaveBeenCalledOnce();

    const feedback = { taskId, requestId: '66666666-6666-4666-8666-666666666666', expectedTaskRevision: 2,
      operationId, proposalRevision: 1, controlEpoch: 5, action: 'FEEDBACK' as const };
    await expect(service.invalidate({ ...intent, requestId: feedback.requestId, body: feedback,
      bodyHash: serviceBodyHash(feedback) }, feedback)).rejects.toMatchObject({ code: 'CONSENT_STALE' });
    expect(getProfile).toHaveBeenCalledOnce();
  });
});

describe('AgentOwnerService retained admission fence', () => {
  it('replays only the original actor and request hash before current policy checks', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const requestId = '44444444-4444-4444-8444-444444444444';
    const request = { taskId, requestId, requestHash: 'a'.repeat(64), kind: 'GOAL_TO_SKILLS' as const,
      profileVersion: 'profile-v1', consent: { accepted: true as const, termsVersion: 'terms-v1', profileVersion: 'profile-v1' } };
    const fence = { taskId, ownerId: actorId, requestId, requestHash: request.requestHash, kind: request.kind,
      profileVersion: request.profileVersion, sourceTaskId: null, consentTermsVersion: 'terms-v1', controlEpoch: 1,
      expiresAt: new Date(Date.now() + 60_000), status: 'ADMITTED', controls: {} };
    const create = vi.fn();
    const service = new AgentOwnerService({ agentOwnerTaskFence: {
      findUnique: vi.fn(async ({ where }: any) => where.ownerId_requestId.ownerId === actorId ? fence : null), create,
    } } as any, {} as never, { enabled: false } as never, vi.fn(async () => undefined));
    const intent = (body: typeof request, ownerId = actorId) => ({ actorId: ownerId, taskId, requestId,
      purpose: 'agent-owner:admit', method: 'POST', path: '/internal/agent-owner/tasks/admit', body,
      bodyHash: serviceBodyHash(body) } as any);

    await expect(service.admit(intent(request), request)).resolves.toMatchObject({ taskId, requestId, replayed: true });
    expect(fence).toMatchObject({ status: 'ADMITTED', controlEpoch: 1 });

    const changed = { ...request, requestHash: 'b'.repeat(64) };
    await expect(service.admit(intent(changed), changed)).rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });
    expect(create).not.toHaveBeenCalled();
    expect(fence).toMatchObject({ requestHash: request.requestHash, status: 'ADMITTED', controlEpoch: 1 });
  });
});

describe('AgentOwnerService V2 roadmap action boundary', () => {
  it('binds an exact V2 Item action to the admitted actor and operation before returning a reusable owner proposal', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const operationId = '33333333-3333-4333-8333-333333333333';
    const commandId = '44444444-4444-4444-8444-444444444444';
    const planId = '55555555-5555-4555-8555-555555555555';
    const profile = { capability: 'operator-decision' as const, enabled: true, configured: true,
      profileVersion: 'profile-v1', termsVersion: 'terms-v1' };
    const fence: any = { taskId, ownerId: actorId, kind: 'EDIT_OWNED_ROADMAP', status: 'ADMITTED', controlEpoch: 1,
      expiresAt: new Date(Date.now() + 60_000), consentExpiresAt: new Date(Date.now() + 60_000),
      consentTermsVersion: 'terms-v1', consentProfileVersion: 'profile-v1', profileVersion: 'profile-v1',
      manifestVersion: 'manifest-v1', policyVersion: 'policy-v1', sourceTaskId: null,
      controls: { operations: ['ITEM_UPDATE'], receipts: {} }, currentOperationId: null, currentProposalRevision: 0 };
    const preview = { kind: 'EDIT_OWNED_ROADMAP', planId, title: 'My Plan', status: 'ACTIVE', revision: 4,
      operation: { kind: 'ITEM_UPDATE', noOp: false, placementId: 'canonical.docker', importanceChanged: true, contextChanged: false,
        before: { importance: 'RECOMMENDED', contextLength: 0, privateTitleChanged: false, privateDescriptionLength: 0 },
        after: { importance: 'OPTIONAL', contextLength: 0, privateTitleChanged: false, privateDescriptionLength: 0 } } };
    const recipe = { schemaVersion: 2 as const, commandId, planId, expectedRevision: 4, mode: 'ITEM_UPDATE' as const,
      placementId: 'canonical.docker', importance: 'OPTIONAL' as const };
    const owner = { prepareAgentEdit: vi.fn(async (ownerId: string, received: any) => {
      expect(ownerId).toBe(actorId);
      expect(received).toEqual(recipe);
      return { recipe, recipeHash: 'a'.repeat(64), sourceFingerprint: 'b'.repeat(64), effectiveHash: 'c'.repeat(64),
        documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64), projection: { preview }, preview };
    }) };
    const tx: any = {
      $queryRaw: vi.fn(async () => []),
      agentOwnerTaskFence: { findUnique: vi.fn(async () => fence), update: vi.fn(async ({ data }: any) => Object.assign(fence, data)) },
      agentOwnerCommand: { findFirst: vi.fn(async () => null), create: vi.fn(async ({ data }: any) => ({ state: 'PREPARED', ...data })) },
    };
    const prisma: any = { agentOwnerTaskFence: tx.agentOwnerTaskFence, agentOwnerCommand: tx.agentOwnerCommand,
      $transaction: vi.fn(async (work: (value: unknown) => unknown) => work(tx)) };
    const policy: any = { enabled: true, allowApply: true, taskTtlMs: 60_000, version: 'policy-v1',
      manifestVersion: 'manifest-v1', profileVersion: 'profile-v1' };
    const service = new AgentOwnerService(prisma, owner as never, policy, async actor => actor,
      undefined, async () => profile as any);

    const proposal = await service.prepare({ traceId }, { taskId, operationId, proposalRevision: 1, expectedControlEpoch: 1, recipe });
    expect(proposal.preview).toMatchObject({ kind: 'EDIT_OWNED_ROADMAP', planId, revision: 4,
      operation: { kind: 'ITEM_UPDATE', placementId: 'canonical.docker' } });
    expect(fence).toMatchObject({ ownerId: actorId, currentOperationId: operationId, currentProposalRevision: 1 });
    expect(owner.prepareAgentEdit).toHaveBeenCalledOnce();

    const unadmittedRecipe = { schemaVersion: 2 as const, commandId, planId, expectedRevision: 4, mode: 'ITEM_ADD' as const,
      itemId: 'docker', sourceRoadmapId: 'roadmap.backend', sourcePlacementId: 'placement.docker', groupId: 'group.backend', importance: 'RECOMMENDED' as const };
    await expect(service.prepare({ traceId }, { taskId, operationId: '66666666-6666-4666-8666-666666666666',
      proposalRevision: 2, expectedControlEpoch: 1, recipe: unadmittedRecipe })).rejects.toMatchObject({ code: 'OUTSIDE_SCOPE' });
    expect(owner.prepareAgentEdit).toHaveBeenCalledOnce();
  });

  it('accepts a V2 Development grant only for its enumerated action and exact target plan', () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const planId = '55555555-5555-4555-8555-555555555555';
    const grant = { version: 1, id: 'aaaaaaaa-1111-4111-8111-111111111111',
      startsAt: '2026-11-20T08:00:00.000Z', expiresAt: '2026-11-20T16:00:00.000Z', maxCreateEffects: 1,
      nativeOperations: ['ITEM_UPDATE'], nativeTaskIds: [taskId], nativeTargetPlanIds: [planId], maxNativeEffects: 1 };
    const policy = loadAgentOwnerPolicy({ NODE_ENV: 'development', NEXEDU_OPERATOR_ENABLED: 'true', NEXEDU_OPERATOR_ALLOW_APPLY: 'true',
      NEXEDU_OPERATOR_APPROVED_POLICY: AI_POLICY.operator.approvalVersion, LEARNING_DEVELOPMENT_CREATE_GRANT_JSON: JSON.stringify(grant) });
    const service = new AgentOwnerService({} as never, {} as never, policy, async () => undefined);
    const assertGrant = (value: any) => (service as any).assertCreateGrant(value, new Date('2026-11-20T10:00:00.000Z'), actorId);
    const command = { taskId, operationId: '22222222-2222-4222-8222-222222222222', commandId: '33333333-3333-4333-8333-333333333333',
      proposalRevision: 1, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), kind: 'ITEM_UPDATE', ownerId: actorId,
      state: 'PREPARED', recipe: { planId } };
    expect(() => assertGrant(command)).not.toThrow();
    expect(() => assertGrant({ ...command, kind: 'ITEM_ADD' })).toThrow(expect.objectContaining({ code: 'OUTSIDE_SCOPE' }));
    expect(() => assertGrant({ ...command, recipe: { planId: '66666666-6666-4666-8666-666666666666' } }))
      .toThrow(expect.objectContaining({ code: 'OUTSIDE_SCOPE' }));
  });
});

describe('AgentOwnerService synthetic lifecycle', () => {
  it.each(['enabled', 'disabled', 'exact CREATE grant'] as const)('prepares safely and gates native confirmation/execution (%s)', async mode => {
    const allowApply = mode !== 'disabled';
    const taskId = '11111111-1111-4111-8111-111111111111';
    const admissionRequestId = '22222222-2222-4222-8222-222222222222';
    const proposalOperationId = '33333333-3333-4333-8333-333333333333';
    const commandId = '44444444-4444-4444-8444-444444444444';
    const ownerId = actorId;
    const draft = await prepareSkillsCreate(fixtureCatalog, { commandId, title: 'SQL', skills: [
      { id: 'skill.sql', label: 'SQL', priority: 'MUST', catalogRef: { kind: 'ROADMAP', id: 'roadmap.sql' } },
    ] });
    const profile = { capability: 'operator-decision' as const, enabled: true, configured: true,
      profileVersion: 'scripted-v1', termsVersion: 'fixture-terms-v1' };
    const state: { fence: any; commands: any[]; permits: any[]; plan: any; nativeReceipt: any; effects: number } = {
      fence: null, commands: [], permits: [], plan: null, nativeReceipt: null, effects: 0,
    };
    const matches = (row: any, where: any) => !!row && Object.entries(where).every(([key, value]) => {
      if (key.endsWith('_commandId') || key.endsWith('_requestId')) return Object.entries(value as object).every(([field, expected]) => row[field] === expected);
      return row[key] === value;
    });
    const tx: any = {
      $queryRaw: vi.fn(async () => [{ now: new Date() }]),
      agentOwnerTaskFence: {
        findUnique: vi.fn(async ({ where }: any) => where.taskId ? state.fence : matches(state.fence, where) ? state.fence : null),
        create: vi.fn(async ({ data }: any) => (state.fence = {
          writerGeneration: 0, writerLeaseToken: 0, writerPermitId: null, writerPermitExpiresAt: null, ...data,
        })),
        update: vi.fn(async ({ data }: any) => (Object.assign(state.fence, data), state.fence)),
      },
      agentOwnerCommand: {
        findFirst: vi.fn(async ({ where }: any) => state.commands.find(row => matches(row, where)) ?? null),
        findUnique: vi.fn(async ({ where }: any) => state.commands.find(row => matches(row, where)) ?? null),
        create: vi.fn(async ({ data }: any) => {
          const row = { state: 'PREPARED', ...data };
          state.commands.push(row);
          return row;
        }),
        update: vi.fn(async ({ where, data }: any) => {
          const row = state.commands.find(candidate => matches(candidate, where));
          return row ? Object.assign(row, data) : null;
        }),
      },
      agentOwnerWriterPermitRequest: {
        findUnique: vi.fn(async ({ where }: any) => state.permits.find(row => matches(row, where)) ?? null),
        create: vi.fn(async ({ data }: any) => (state.permits.push(data), data)),
      },
      personalRoadmap: { findFirst: vi.fn(async () => state.plan) },
      roadmapProgressState: { findUnique: vi.fn(async () => ({ userId: ownerId, revision: 0 })) },
    };
    const prisma: any = { ...tx, $transaction: vi.fn(async (work: (value: unknown) => unknown) => work(tx)) };
    const planId = '55555555-5555-4555-8555-555555555555';
    const owner = {
      prepareSkillsCreate: vi.fn(async () => draft),
      assertUniqueActiveTitle: vi.fn(async () => undefined),
      createSkillsWithBoundary: vi.fn(async (actor: string, recipe: any, boundary: any) => {
        await boundary.authorize(tx, draft);
        state.effects++;
        state.plan = { id: planId, ownerId: actor, ...structuredClone(draft.projection) };
        const ack = { planId, revision: 1, commandId: recipe.commandId, replayed: false };
        state.nativeReceipt = { payloadHash: personalCommandHash(actor, 'CREATE', null, recipe), ack };
        await boundary.afterReceipt(tx, ack, draft);
        return ack;
      }),
      lookupPersonalReceipt: vi.fn(async (_actor: string, _id: string, payloadHash: string) =>
        state.nativeReceipt?.payloadHash === payloadHash ? state.nativeReceipt.ack : null),
      readVerificationSnapshot: vi.fn(async () => ({ ownerId, planId: state.plan.id, title: state.plan.title,
        status: state.plan.status, planRevision: state.plan.revision, sourceRoadmapId: state.plan.sourceRoadmapId,
        document: state.plan.document, learningState: state.plan.learningState, progressRevision: 0 })),
    };
    const policy: ConstructorParameters<typeof AgentOwnerService>[2] = { ...technicalPolicy([ownerId]), allowApply };
    const service = new AgentOwnerService(prisma, owner as never, policy,
      vi.fn(async () => undefined), undefined, async () => profile as any);
    const intent = (requestId: string, purpose: string, path: string, body: any) => ({ actorId: ownerId, taskId, requestId,
      purpose, method: 'POST', path, body, bodyHash: serviceBodyHash(body) } as any);
    const admission = { taskId, requestId: admissionRequestId, requestHash: 'a'.repeat(64), kind: 'GOAL_TO_SKILLS' as const,
      profileVersion: profile.profileVersion, consent: { ...syntheticConsent, profileVersion: profile.profileVersion } };

    await service.admit(intent(admissionRequestId, 'agent-owner:admit', '/internal/agent-owner/tasks/admit', admission), admission);
    const proposal = await service.prepare({ traceId }, { taskId, operationId: proposalOperationId, proposalRevision: 1,
      expectedControlEpoch: 1, recipe: draft.recipe });
    const command = { taskId, commandId: proposal.commandId, operationId: proposal.operationId, proposalRevision: 1,
      recipeHash: proposal.recipeHash, effectiveHash: proposal.effectiveHash, controlEpoch: 1 };
    const permitId = '66666666-6666-4666-8666-666666666666';
    const permitRequest = { taskId, requestId: '77777777-7777-4777-8777-777777777777', writerGeneration: 1,
      leaseToken: 1, permitId, leaseExpiresAt: new Date(Date.now() + 60_000).toISOString() };
    const premature = { ...command, writerPermit: { taskId, writerGeneration: 1, leaseToken: 1, permitId,
      expiresAt: permitRequest.leaseExpiresAt } };

    await expect(service.execute({ traceId }, premature)).rejects.toMatchObject({ code: allowApply ? 'STALE_PROPOSAL' : 'UNAVAILABLE' });
    expect(owner.createSkillsWithBoundary).not.toHaveBeenCalled();

    const confirmation = { taskId, requestId: '88888888-8888-4888-8888-888888888888', expectedTaskRevision: 1,
      operationId: proposal.operationId, proposalRevision: 1, recipeHash: proposal.recipeHash,
      effectiveHash: proposal.effectiveHash, controlEpoch: 1 };
    const confirmIntent = intent(confirmation.requestId, 'agent-owner:confirm', `/internal/agent-owner/tasks/${taskId}/confirm`, confirmation);
    if (!allowApply) {
      expect(state.commands).toHaveLength(1);
      expect(state.commands[0].state).toBe('PREPARED');
      await expect(service.confirm(confirmIntent, confirmation)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      await expect(service.activateWriter({ traceId }, permitRequest)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(state.permits).toHaveLength(0); expect(state.effects).toBe(0);
      const feedback = { taskId, requestId: '99999999-9999-4999-8999-999999999991', expectedTaskRevision: 1,
        operationId: proposal.operationId, proposalRevision: 1, controlEpoch: 1, action: 'FEEDBACK' as const };
      const feedbackIntent = intent(feedback.requestId, 'agent-owner:invalidate', `/internal/agent-owner/tasks/${taskId}/invalidate`, feedback);
      state.fence.consentTermsVersion = 'stale-terms';
      await expect(service.invalidate(feedbackIntent, feedback)).rejects.toMatchObject({ code: 'CONSENT_STALE' });
      state.fence.consentTermsVersion = profile.termsVersion;
      await expect(service.invalidate(feedbackIntent, feedback)).resolves.toMatchObject({ status: 'INVALIDATED', controlEpoch: 2 });
      await expect(service.invalidate(feedbackIntent, feedback)).resolves.toMatchObject({ replayed: true, controlEpoch: 2 });
      expect(state.commands[0].state).toBe('REVOKED');
      expect(state.fence.currentOperationId).toBeNull();
      expect(state.permits).toHaveLength(0); expect(state.effects).toBe(0);
      return;
    }
    if (mode === 'exact CREATE grant') {
      policy.createGrant = { actorId: ownerId, taskId, operationId: proposal.operationId, commandId,
        proposalRevision: 1, recipeHash: proposal.recipeHash, effectiveHash: 'f'.repeat(64),
        startsAt: new Date(Date.now() - 1000).toISOString(), expiresAt: new Date(Date.now() + 120_000).toISOString() };
      await expect(service.confirm(confirmIntent, confirmation)).rejects.toMatchObject({ code: 'OUTSIDE_SCOPE' });
      expect(state.commands[0].state).toBe('PREPARED');
      policy.createGrant.effectiveHash = proposal.effectiveHash;
      owner.assertUniqueActiveTitle.mockRejectedValueOnce(new PersonalRoadmapError('TITLE_CONFLICT', 409, 'Tên đã được dùng.'));
      await expect(service.confirm(confirmIntent, confirmation)).rejects.toMatchObject({ code: 'TITLE_CONFLICT' });
      expect(state.commands[0].state).toBe('PREPARED');
    }
    const confirmed = await service.confirm(confirmIntent, confirmation);
    if (policy.createGrant) expect(confirmed.expiresAt).toBe(policy.createGrant.expiresAt);
    await expect(service.confirm(confirmIntent, confirmation)).resolves.toMatchObject({ replayed: true });

    const writerPermit = await service.activateWriter({ traceId }, permitRequest);
    await expect(service.activateWriter({ traceId }, permitRequest)).resolves.toMatchObject({ replayed: true });
    expect(state.commands[0]).toMatchObject({ state: 'CONFIRMED', grantControlEpoch: 1, grantAt: expect.any(Date), grantExpiresAt: expect.any(Date) });
    expect(state.fence).toMatchObject({ status: 'ACTIVE', controlEpoch: 1, currentOperationId: proposalOperationId,
      writerGeneration: 1, writerLeaseToken: 1, writerPermitId: permitId });
    const invalidPermit = { taskId, writerGeneration: 1, leaseToken: 2, permitId: '99999999-9999-4999-8999-999999999999',
      expiresAt: writerPermit.expiresAt };
    await expect(service.execute({ traceId }, { ...command, writerPermit: invalidPermit })).rejects.toMatchObject({ code: 'STALE_TASK' });
    expect(state.effects).toBe(0);

    const executeRequest = { ...command, writerPermit: { taskId, writerGeneration: writerPermit.writerGeneration,
      leaseToken: writerPermit.leaseToken, permitId: writerPermit.permitId, expiresAt: writerPermit.expiresAt } };
    if (policy.createGrant) {
      const originalExpiry = policy.createGrant.expiresAt;
      policy.createGrant.expiresAt = new Date(Date.now() - 1).toISOString();
      await expect(service.execute({ traceId }, executeRequest)).rejects.toMatchObject({ code: 'OUTSIDE_SCOPE' });
      expect(state.effects).toBe(0);
      policy.createGrant.expiresAt = originalExpiry;
    }
    const first = await service.execute({ traceId }, executeRequest);
    const replay = await service.execute({ traceId }, executeRequest);

    expect([first, replay].filter(result => result.replayed)).toHaveLength(1);
    expect(state.effects).toBe(1);
    expect(state.commands[0]).toMatchObject({ state: 'COMMITTED', nativeReceiptRef: commandId, readback: { kind: 'COMPLETE' } });
    await expect(service.receipt({ traceId }, { taskId, commandId })).resolves.toMatchObject({
      status: 'COMMITTED', ack: { planId, commandId, readback: { kind: 'COMPLETE' } },
    });
    await expect(service.readback({ traceId }, { taskId, commandId })).resolves.toMatchObject({ kind: 'COMPLETE', planId });
  });
});

describe('Operator cancellation receipt recovery', () => {
  it('replays the original Owner receipt after a lost AI acknowledgement and newer task revision', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const requestId = '44444444-4444-4444-8444-444444444444';
    const invalidation = { taskId, requestId, expectedTaskRevision: 2, controlEpoch: 4, action: 'CANCEL' as const };
    const ownerAck = { taskId, requestId, expectedTaskRevision: 2, controlEpoch: 5, action: 'CANCEL', status: 'INVALIDATED', replayed: true };
    const context = { taskId, revision: 3, status: 'UNKNOWN', ownerControlEpoch: 4, operationId: null,
      proposalRevision: null, operationStatus: null };
    const ai = { request: vi.fn(async ({ method }: any) => method === 'GET' ? context : ({ status: 'UNKNOWN' })) };
    const owners = { findCancellationReceipt: vi.fn(async () => ({ invalidation, ownerAck })), invalidate: vi.fn() };
    const controller = new LearningOperatorFacadeController(ai as any, owners as any);
    const res: any = { status: vi.fn(), json: vi.fn() }; res.status.mockReturnValue(res); res.json.mockReturnValue(res);

    await controller.cancel(taskId, { headers: { 'x-user-id': actorId, 'x-user-role': 'learner', 'x-trace-id': traceId } } as any,
      res, { requestId, expectedTaskRevision: 2 });

    expect(owners.findCancellationReceipt).toHaveBeenCalledWith({ userId: actorId, userRole: 'learner', traceId }, taskId, requestId);
    expect(owners.invalidate).not.toHaveBeenCalled();
    expect(ai.request).toHaveBeenLastCalledWith(expect.objectContaining({ method: 'POST', body: { input: { requestId,
      expectedTaskRevision: 2 }, ownerAck, invalidation } }));
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ message: 'Yêu cầu dừng đã ghi nhận; kết quả thao tác đang được đối soát.' }));
  });
});

describe('AgentOwnerService.resolveContext', () => {
  it('uses the active account’s canonical Admin identity for internal context resolution', async () => {
    const assertActive = vi.fn(async (actor: TaskActor) => {
      expect(actor.userId).toBe(actorId);
      return { ...actor, userRole: 'admin' };
    });
    const resolveCompanionContexts = vi.fn(async () => ({ contexts: [context], rejected: [] }));
    const service = new AgentOwnerService({} as never, {} as never, {} as never, assertActive,
      { resolveCompanionContexts } as never);

    await expect(service.resolveContext({ traceId }, { actorId, refs })).resolves.toEqual({ contexts: [context] });
    expect(assertActive).toHaveBeenCalledOnce();
    expect(resolveCompanionContexts).toHaveBeenCalledWith({ userId: actorId, userRole: 'admin', traceId }, refs, expect.any(AbortSignal), undefined);
  });

  it('blocks Admin context resolution when the assistant grant is missing', async () => {
    const assertActive = vi.fn(async () => { throw new Error('grant missing'); });
    const resolveCompanionContexts = vi.fn();
    const service = new AgentOwnerService({} as never, {} as never, {} as never, assertActive,
      { resolveCompanionContexts } as never);

    await expect(service.resolveContext({ traceId }, { actorId, refs })).rejects.toThrow('grant missing');
    expect(resolveCompanionContexts).not.toHaveBeenCalled();
  });

  it('fails closed when any requested context is rejected or not LOCAL_ONLY', async () => {
    const resolveCompanionContexts = vi.fn(async () => ({ contexts: [], rejected: [{ index: 0, reason: 'NOT_FOUND_OR_UNAVAILABLE' as const }] }));
    const service = new AgentOwnerService({} as never, {} as never, {} as never, vi.fn(async () => undefined),
      { resolveCompanionContexts } as never);

    await expect(service.resolveContext({ traceId }, { actorId, refs })).rejects.toMatchObject({ code: 'CONTEXT_UNAVAILABLE' });
  });

  it('queries active user roadmaps truthfully from PersonalRoadmapService', async () => {
    const assertActive = vi.fn(async (actor: TaskActor, capability?: string) => {
      expect(capability).toBeUndefined();
      return { ...actor, userRole: 'admin' };
    });
    const summaries = { roadmaps: [
      { id: 'roadmap-1', title: 'Full Stack Java', status: 'ACTIVE', revision: 2, itemCount: 5, updatedAt: '2026-10-31T00:00:00Z' },
    ] };
    const owner = { listAgentRoadmapSummaries: vi.fn(async () => summaries) };
    const service = new AgentOwnerService({} as never, owner as never, {} as never, assertActive);

    const result = await service.queryUserRoadmaps({ userId: actorId, userRole: 'learner', traceId });
    expect(result).toEqual(summaries);
    expect(owner.listAgentRoadmapSummaries).toHaveBeenCalledWith(actorId);
  });

  it('forwards the validated owner search query after rechecking the actor', async () => {
    const query = { version: 1, query: 'Docker', itemQuery: 'compose', status: 'ARCHIVED', limit: 10 };
    const owner = { listAgentRoadmapSummaries: vi.fn(async () => ({ version: 1, status: 'NO_MATCH', data: [], complete: true })) };
    const assertActive = vi.fn(async () => undefined);
    const service = new AgentOwnerService({} as never, owner as never, {} as never, assertActive);
    const queryRoadmaps = service.queryUserRoadmaps as unknown as (actor: TaskActor, query: typeof query) => Promise<unknown>;

    await queryRoadmaps.call(service, { userId: actorId, userRole: 'learner', traceId }, query);

    expect(assertActive).toHaveBeenCalledOnce();
    expect(owner.listAgentRoadmapSummaries).toHaveBeenCalledWith(actorId, query);
  });

  it('returns only the owner service public projection for roadmap detail', async () => {
    const assertActive = vi.fn(async () => undefined);
    const publicProjection = { id: 'roadmap-1', title: 'Full Stack Java', status: 'ACTIVE', revision: 2,
      groups: [{ title: 'Backend', order: 0 }], items: [{ itemId: 'item.java', title: 'Java', summary: 'Language basics', groupTitle: 'Backend', order: 0, prerequisites: [] }] };
    const owner = { getAgentRoadmapDetail: vi.fn(async () => publicProjection), get: vi.fn() };
    const service = new AgentOwnerService({} as never, owner as never, {} as never, assertActive);

    const result = await service.getRoadmapDetail({ userId: actorId, userRole: 'learner', traceId }, 'roadmap-1');
    expect(result).toEqual(publicProjection);
    expect(owner.getAgentRoadmapDetail).toHaveBeenCalledWith(actorId, 'roadmap-1');
    expect(owner.get).not.toHaveBeenCalled();
  });
});

describe('AgentOwnerService.receipt expiry recovery', () => {
  const taskId = '11111111-1111-4111-8111-111111111111';
  const commandId = '22222222-2222-4222-8222-222222222222';
  const ownerId = '33333333-3333-4333-8333-333333333333';
  const traceId = 'receipt-expiry-test';
  const dbNow = new Date('2026-01-01T00:00:00.000Z');

  function fixture({
    expiresAt = new Date('2026-01-01T00:00:00.000Z'),
    state = 'PREPARED',
    nativeReceipt = null,
    databaseNow = dbNow,
  }: { expiresAt?: Date; state?: string; nativeReceipt?: unknown; databaseNow?: Date } = {}) {
    const fence = { taskId, ownerId, expiresAt, consentExpiresAt: null };
    const command = { id: '44444444-4444-4444-8444-444444444444', taskId, ownerId, commandId, state,
      nativeReceiptRef: null, commitProof: null };
    const queries: string[] = [];
    let transactionOptions: unknown;
    const tx = {
      $queryRaw: vi.fn(async (parts: TemplateStringsArray) => {
        const query = parts.join('?').trim();
        queries.push(query);
        return query === 'SELECT now() AS now' ? [{ now: databaseNow }] : [];
      }),
      agentOwnerTaskFence: { findUnique: vi.fn(async () => fence) },
      agentOwnerCommand: {
        findUnique: vi.fn(async () => command),
        update: vi.fn(async ({ data }: { data: { state: string } }) => Object.assign(command, data)),
      },
      personalRoadmapCommand: { findUnique: vi.fn(async () => nativeReceipt) },
    };
    const prisma = {
      agentOwnerTaskFence: { findUnique: vi.fn(async () => fence) },
      agentOwnerCommand: { findFirst: vi.fn(async () => command) },
      $transaction: vi.fn(async (work: (client: unknown) => Promise<unknown>, options: unknown) => {
        transactionOptions = options;
        return work(tx);
      }),
    };
    const service = new AgentOwnerService(prisma as never, {} as never, {} as never, async actor => actor);
    return { service, command, prisma, tx, queries, get transactionOptions() { return transactionOptions; } };
  }

  it('expires only an exact PREPARED command whose fence has expired by database time and has no native receipt', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-12-31T23:59:59.999Z'));
    const result = fixture();

    try {
      await expect(result.service.receipt({ traceId }, { taskId, commandId })).resolves.toEqual({ status: 'REVOKED', commandId });

      expect(result.command.state).toBe('EXPIRED');
      expect(result.transactionOptions).toMatchObject({ isolationLevel: 'Serializable' });
      expect(result.queries.filter(query => query.includes('FOR UPDATE'))).toEqual([
        'SELECT task_id FROM agent_owner_task_fences WHERE task_id = ? FOR UPDATE',
        'SELECT id FROM agent_owner_commands WHERE owner_id = ? AND command_id = ? FOR UPDATE',
        'SELECT command_id FROM personal_roadmap_commands WHERE owner_id = ? AND command_id = ? FOR UPDATE',
      ]);
      expect(result.tx.personalRoadmapCommand.findUnique).toHaveBeenCalledWith({
        where: { ownerId_commandId: { ownerId, commandId } },
      });
      expect(result.tx.agentOwnerCommand.update).toHaveBeenCalledWith({
        where: { id: result.command.id }, data: { state: 'EXPIRED' },
      });
      expect(result.prisma.$transaction).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps PREPARED pending when the database clock is before fence expiry', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-02T00:00:00.000Z'));
    const result = fixture({ expiresAt: new Date('2026-01-01T00:00:00.001Z') });

    try {
      await expect(result.service.receipt({ traceId }, { taskId, commandId })).resolves.toEqual({ status: 'PENDING', commandId });

      expect(result.command.state).toBe('PREPARED');
      expect(result.prisma.$transaction).toHaveBeenCalledOnce();
      expect(result.transactionOptions).toMatchObject({ isolationLevel: 'Serializable' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not expire a PREPARED command if its exact native receipt exists', async () => {
    const { service, command, tx } = fixture({ nativeReceipt: { commandId } });

    await expect(service.receipt({ traceId }, { taskId, commandId })).resolves.toEqual({ status: 'PENDING', commandId });

    expect(command.state).toBe('PREPARED');
    expect(tx.agentOwnerCommand.update).not.toHaveBeenCalled();
  });

  it('leaves expired CONFIRMED commands pending because they may have dispatched a native effect', async () => {
    const { service, command, prisma } = fixture({ state: 'CONFIRMED' });

    await expect(service.receipt({ traceId }, { taskId, commandId })).resolves.toEqual({ status: 'PENDING', commandId });

    expect(command.state).toBe('CONFIRMED');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('Learning Owner finite native-effect grant', () => {
  const taskId = '11111111-1111-4111-8111-111111111111';
  const targetPlanId = '55555555-5555-4555-8555-555555555555';
  const grantId = 'aaaaaaaa-1111-4111-8111-111111111111';
  const grantStartsAt = '2026-11-20T08:00:00.000Z';
  const grantExpiresAt = '2026-11-20T16:00:00.000Z';
  const developmentGrant = (nativeFields: Record<string, unknown> = {}) => ({ version: 1, id: grantId,
    startsAt: grantStartsAt, expiresAt: grantExpiresAt, maxCreateEffects: 2,
    nativeOperations: ['APPEND'], nativeTaskIds: [taskId], nativeTargetPlanIds: [targetPlanId], maxNativeEffects: 1,
    ...nativeFields });
  const loadPolicy = (grant: Record<string, unknown>) => loadAgentOwnerPolicy({
    NODE_ENV: 'development', NEXEDU_OPERATOR_ENABLED: 'true', NEXEDU_OPERATOR_ALLOW_APPLY: 'true',
    NEXEDU_OPERATOR_APPROVED_POLICY: AI_POLICY.operator.approvalVersion,
    LEARNING_DEVELOPMENT_CREATE_GRANT_JSON: JSON.stringify(grant),
  });

  it('requires native operation, task, target and effect cap as one paired finite grant', () => {
    const { nativeOperations: _operations, nativeTaskIds: _tasks, nativeTargetPlanIds: _targets,
      maxNativeEffects: _cap, ...createOnly } = developmentGrant();
    expect(loadPolicy(createOnly).developmentCreateGrant).not.toHaveProperty('nativeOperations');
    expect(loadPolicy(developmentGrant()).developmentCreateGrant).toMatchObject({
      nativeOperations: ['APPEND'], nativeTaskIds: [taskId], nativeTargetPlanIds: [targetPlanId], maxNativeEffects: 1,
    });
    expect(() => loadPolicy(developmentGrant({ nativeTargetPlanIds: [] })))
      .toThrow('INVALID_LEARNING_DEVELOPMENT_CREATE_GRANT');
    expect(() => loadPolicy(developmentGrant({ maxNativeEffects: 21 })))
      .toThrow('INVALID_LEARNING_DEVELOPMENT_CREATE_GRANT');
  });

  it('denies native commands with a different or missing task, operation, owner or target', () => {
    const service = new AgentOwnerService({} as never, {} as never, loadPolicy(developmentGrant()), async () => undefined);
    const assertGrant = (command: any) => (service as any).assertCreateGrant(command, new Date('2026-11-20T10:00:00.000Z'), actorId);
    const command = { taskId, kind: 'ADD_SKILL', ownerId: actorId, state: 'PREPARED', recipe: { planId: targetPlanId } };

    expect(() => assertGrant(command)).not.toThrow();
    expect(() => assertGrant({ ...command, ownerId: 'other-actor' })).toThrow(expect.objectContaining({ code: 'OUTSIDE_SCOPE' }));
    expect(() => assertGrant({ ...command, taskId: '22222222-2222-4222-8222-222222222222' }))
      .toThrow(expect.objectContaining({ code: 'OUTSIDE_SCOPE' }));
    expect(() => assertGrant({ ...command, kind: 'REMOVE_PLACEMENTS' }))
      .toThrow(expect.objectContaining({ code: 'OUTSIDE_SCOPE' }));
    expect(() => assertGrant({ ...command, recipe: { planId: '66666666-6666-4666-8666-666666666666' } }))
      .toThrow(expect.objectContaining({ code: 'OUTSIDE_SCOPE' }));
    expect(() => assertGrant({ ...command, recipe: {} }))
      .toThrow(expect.objectContaining({ code: 'OUTSIDE_SCOPE' }));
    expect(() => assertGrant({ ...command, recipe: null }))
      .toThrow(expect.objectContaining({ code: 'OUTSIDE_SCOPE' }));
  });

  it('enforces the native effect cap under the grant lock and counts only its exact task/target pair', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-20T10:00:00.000Z'));
    try {
      const policy = loadPolicy(developmentGrant());
      const operationId = '22222222-2222-4222-8222-222222222222';
      const requestId = '33333333-3333-4333-8333-333333333333';
      const hash = 'a'.repeat(64);
      const request = { taskId, requestId, expectedTaskRevision: 1, operationId, proposalRevision: 1,
        recipeHash: hash, effectiveHash: hash, controlEpoch: 2 };
      const fence = { taskId, ownerId: actorId, kind: 'GOAL_TO_SKILLS', status: 'ACTIVE', controlEpoch: 2,
        currentOperationId: operationId, currentProposalRevision: 1, expiresAt: new Date('2026-11-21T10:00:00.000Z'),
        consentExpiresAt: new Date('2026-11-21T10:00:00.000Z') };
      const command = { id: '44444444-4444-4444-8444-444444444444', taskId, ownerId: actorId, operationId,
        proposalRevision: 1, commandId: '66666666-6666-4666-8666-666666666666', kind: 'ADD_SKILL',
        recipe: { mode: 'ADD_SKILL', planId: targetPlanId }, recipeHash: hash, effectiveHash: hash,
        state: 'PREPARED', grantAt: null, grantExpiresAt: null, grantControlEpoch: null };
      let nativeCountWhere: any;
      const tx: any = {
        $queryRaw: vi.fn(async (parts: TemplateStringsArray) => parts.join(' ').includes('SELECT now() AS now')
          ? [{ now: new Date('2026-11-20T10:00:00.000Z') }] : []),
        $executeRaw: vi.fn(async () => 1),
        agentOwnerTaskFence: { findUnique: vi.fn(async () => fence) },
        agentOwnerCommand: {
          findUnique: vi.fn(async () => command),
          count: vi.fn(async ({ where }: any) => {
            nativeCountWhere = where;
            return 1;
          }),
        },
      };
      const prisma: any = { $transaction: vi.fn(async (work: (client: unknown) => unknown) => work(tx)) };
      const service = new AgentOwnerService(prisma, {} as never, policy, async actor => actor,
        undefined, async () => ({ capability: 'operator-decision', enabled: true, configured: true,
          profileVersion: policy.profileVersion, termsVersion: 'terms-v1' } as any));
      vi.spyOn(service as any, 'fence').mockResolvedValue(fence);
      vi.spyOn(service as any, 'command').mockResolvedValue(command);
      vi.spyOn(service as any, 'assertCurrentPolicy').mockImplementation(() => undefined);
      vi.spyOn(service as any, 'assertConsent').mockImplementation(() => undefined);
      vi.spyOn(service as any, 'assertWritableFence').mockImplementation(() => undefined);
      vi.spyOn(service as any, 'revalidate').mockResolvedValue({} as any);
      const intent = { actorId, taskId, requestId, purpose: 'agent-owner:confirm', method: 'POST',
        path: `/internal/agent-owner/tasks/${taskId}/confirm`, body: request, bodyHash: serviceBodyHash(request) } as any;

      await expect(service.confirm(intent, request)).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED', statusCode: 429 });
      expect(tx.$executeRaw).toHaveBeenCalledOnce();
      expect(tx.$executeRaw.mock.calls[0]?.[1]).toBe(`dev-create-grant:${grantId}`);
      expect(nativeCountWhere?.OR).toEqual([{ taskId, recipe: { path: ['planId'], equals: targetPlanId } }]);
    } finally {
      vi.useRealTimers();
    }
  });
});
