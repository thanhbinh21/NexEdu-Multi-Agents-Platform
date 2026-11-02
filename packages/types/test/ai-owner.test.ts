import { describe, expect, it } from 'vitest';
import {
  agentAccountEligibilitySchema,
  ownerAdmissionRequestSchema,
  ownerConfirmRequestSchema,
  ownerPreparedProposalSchema,
  ownerPrepareRequestSchema,
  ownerExecuteRequestSchema,
  ownerExecuteV2RequestSchema,
  ownerDispatchResolutionRequestSchema,
  ownerDispatchResolutionSchema,
  ownerRecoveryEvidenceSchema,
  ownerResolveContextRequestSchema,
} from '../src/ai-owner.js';

const taskId = '528253b1-4717-4ff3-b460-bf21c3f58a22';
const requestId = 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a21';
const operationId = 'da53672f-74eb-49c4-bf65-d7b4bbb2986e';
const commandId = 'd00b8713-bcf2-4db2-96d9-c4310c62a9a9';
const hash = 'a'.repeat(64);

describe('AI owner contracts', () => {
  it('validates an admission with the original request hash and accepted consent', () => {
    expect(ownerAdmissionRequestSchema.safeParse({
      taskId, requestId, requestHash: hash, kind: 'GOAL_TO_SKILLS',
      consent: { termsVersion: 'terms-1', profileVersion: 'profile-1', accepted: true }, profileVersion: 'profile-1',
    }).success).toBe(true);
    expect(ownerAdmissionRequestSchema.safeParse({ taskId, requestId, requestHash: 'bad', kind: 'GOAL_TO_SKILLS',
      consent: { termsVersion: 'terms-1', profileVersion: 'profile-1', accepted: true }, profileVersion: 'profile-1' }).success).toBe(false);
  });

  it('preserves all current confirmation fields and rejects forged actor or grant data', () => {
    const confirmation = { taskId, requestId, expectedTaskRevision: 4, operationId, proposalRevision: 2, recipeHash: hash, effectiveHash: hash, controlEpoch: 3 };
    expect(ownerConfirmRequestSchema.safeParse(confirmation).success).toBe(true);
    for (const field of ['actorId', 'actor', 'grant', 'model', 'apiKey', 'scope', 'unknown']) {
      expect(ownerConfirmRequestSchema.safeParse({ ...confirmation, [field]: 'forged' }).success).toBe(false);
    }
    expect(ownerConfirmRequestSchema.safeParse({ ...confirmation, controlEpoch: 0 }).success).toBe(false);
    expect(ownerConfirmRequestSchema.safeParse({ ...confirmation, operationId: 'not-a-uuid' }).success).toBe(false);
  });

  it('accepts only the bounded Skills or Archive recipe at prepare and exact command locator at execute', () => {
    const skills = { commandId, mode: 'SKILLS', title: 'TypeScript', sourceFingerprint: hash,
      skills: [{ id: 'typescript', label: 'TypeScript', priority: 'MUST', catalogRef: { kind: 'ROADMAP', id: 'typescript-roadmap' } }] };
    expect(ownerPrepareRequestSchema.safeParse({ taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3, recipe: skills }).success).toBe(true);
    expect(ownerPrepareRequestSchema.safeParse({ taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3,
      recipe: { ...skills, skills: Array.from({ length: 4 }, (_, index) => ({ id: `skill-${index}`, label: `Skill ${index}`, priority: 'MUST' })) } }).success).toBe(false);
    expect(ownerPrepareRequestSchema.safeParse({ taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3,
      recipe: { commandId, mode: 'ARCHIVE', planId: taskId, expectedRevision: 6, ownerProof: 'forged' } }).success).toBe(false);
    expect(ownerPrepareRequestSchema.safeParse({ taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3,
      recipe: { ...skills, apiKey: 'forged' } }).success).toBe(false);
    expect(ownerExecuteRequestSchema.safeParse({ taskId, commandId, operationId, proposalRevision: 1,
      recipeHash: hash, effectiveHash: hash, controlEpoch: 3 }).success).toBe(true);
    expect(ownerExecuteRequestSchema.safeParse({ taskId, commandId, operationId, proposalRevision: 1,
      recipeHash: hash, effectiveHash: hash, controlEpoch: 3, actorId: taskId }).success).toBe(false);
  });

  it('requires an Owner-issued, lease-scoped writer permit for V2 mutation execution', () => {
    const permit = { taskId, writerGeneration: 4, leaseToken: 9, permitId: requestId,
      expiresAt: '2026-11-01T00:00:00.000Z' };
    const request = { taskId, commandId, operationId, proposalRevision: 1, recipeHash: hash,
      effectiveHash: hash, controlEpoch: 3, writerPermit: permit };

    expect(ownerExecuteV2RequestSchema.safeParse(request).success).toBe(true);
    expect(ownerExecuteV2RequestSchema.safeParse({ ...request, writerPermit: undefined }).success).toBe(false);
    expect(ownerExecuteV2RequestSchema.safeParse({ ...request, writerPermit: { ...permit, taskId: operationId } }).success).toBe(false);
    expect(ownerExecuteV2RequestSchema.safeParse({ ...request, writerPermit: { ...permit, leaseToken: 0 } }).success).toBe(false);
    expect(ownerExecuteV2RequestSchema.safeParse({ ...request, writerPermit: { ...permit, extra: true } }).success).toBe(false);
  });

  it('requires original Owner receipt proof alongside readback recovery evidence', () => {
    const ack = { planId: taskId, revision: 4, commandId, replayed: true, ownerEpoch: 2, proofLocator: hash };
    const evidence = { receipt: { status: 'COMMITTED', commandId, ownerEpoch: 2, proofLocator: hash, ack },
      readback: { kind: 'APPLIED_THEN_CHANGED', reason: 'REVISION_ADVANCED', planId: taskId, committedRevision: 4, currentRevision: 5 } };

    expect(ownerRecoveryEvidenceSchema.safeParse(evidence).success).toBe(true);
    expect(ownerRecoveryEvidenceSchema.safeParse({ ...evidence, receipt: { status: 'COMMITTED', commandId } }).success).toBe(false);
    expect(ownerRecoveryEvidenceSchema.safeParse({ ...evidence, receipt: { ...evidence.receipt, proofLocator: 'b'.repeat(64) } }).success).toBe(false);
    expect(ownerRecoveryEvidenceSchema.safeParse({ ...evidence, readback: { kind: 'APPLIED_THEN_CHANGED', reason: 'REVISION_ADVANCED' } }).success).toBe(false);
  });

  it('resolves dispatch only with original evidence, a matching fenced writer, or unresolved', () => {
    const permit = { taskId, writerGeneration: 4, leaseToken: 9, permitId: requestId, expiresAt: '2026-11-01T00:00:00.000Z' };
    const request = { taskId, commandId, operationId, proposalRevision: 1, recipeHash: hash, effectiveHash: hash,
      controlEpoch: 3, writerPermit: permit };
    const ack = { planId: taskId, revision: 4, commandId, replayed: true, ownerEpoch: 2, proofLocator: hash };

    expect(ownerDispatchResolutionRequestSchema.safeParse(request).success).toBe(true);
    expect(ownerDispatchResolutionRequestSchema.safeParse({ ...request, writerPermit: undefined }).success).toBe(false);
    expect(ownerDispatchResolutionSchema.safeParse({ kind: 'COMMITTED', commandId,
      evidence: { receipt: { status: 'COMMITTED', commandId, ownerEpoch: 2, proofLocator: hash, ack },
        readback: { kind: 'COMPLETE', reason: 'OWNER_READBACK_VERIFIED', planId: taskId, committedRevision: 4, currentRevision: 4 } } }).success).toBe(true);
    expect(ownerDispatchResolutionSchema.safeParse({ kind: 'COMMITTED', commandId,
      evidence: { receipt: { status: 'PENDING', commandId }, readback: { kind: 'UNKNOWN', reason: 'NO_OWNER_RECEIPT' } } }).success).toBe(false);

    const fenced = { kind: 'NO_EFFECT_FENCED', taskId, commandId, expectedWriterPermit: permit,
      fencedThrough: { writerGeneration: 4, leaseToken: 9 } };
    expect(ownerDispatchResolutionSchema.safeParse(fenced).success).toBe(true);
    expect(ownerDispatchResolutionSchema.safeParse({ ...fenced, fencedThrough: { writerGeneration: 4, leaseToken: 8 } }).success).toBe(false);
    expect(ownerDispatchResolutionSchema.safeParse({ ...fenced, expectedWriterPermit: { ...permit, taskId: operationId } }).success).toBe(false);
    expect(ownerDispatchResolutionSchema.safeParse({ kind: 'UNRESOLVED', taskId, commandId }).success).toBe(true);
    expect(ownerDispatchResolutionSchema.safeParse({ kind: 'NOT_FOUND', taskId, commandId }).success).toBe(false);
  });

  it('accepts an append-only Skill recipe and safe delta preview', () => {
    const recipe = { commandId, mode: 'ADD_SKILL', planId: requestId, expectedRevision: 4, skillRoadmapId: 'roadmap.docker' };
    expect(ownerPrepareRequestSchema.safeParse({ taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3, recipe }).success).toBe(true);
    expect(ownerPreparedProposalSchema.safeParse({
      taskId, operationId, proposalRevision: 1, controlEpoch: 3, commandId,
      sourceFingerprint: hash, recipeHash: hash, effectiveHash: hash, documentHash: hash, initStateHash: hash,
      expiresAt: '2026-11-01T00:00:00.000Z',
      preview: { kind: 'ADD_SKILL', planId: requestId, title: 'My Roadmap', revision: 4, skillRoadmapId: 'roadmap.docker',
        skillTitle: 'Docker', addedItems: [{ itemId: 'item.docker', title: 'Docker', groupTitle: 'Containers' }], skippedExistingCount: 1 },
    }).success).toBe(true);
    expect(ownerPrepareRequestSchema.safeParse({ taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3,
      recipe: { ...recipe, privateNotes: 'must not be accepted' } }).success).toBe(false);
  });

  it('binds read-only context resolution to the signed actor without requiring a task fence', () => {
    const actorId = 'nexedu-canonical-student-free';
    const request = { actorId, refs: [{ kind: 'MY_ROADMAP' as const, id: operationId }] };
    expect(ownerResolveContextRequestSchema.safeParse(request).success).toBe(true);
    expect(agentAccountEligibilitySchema.safeParse({ id: actorId, status: 'ACTIVE', role: 'LEARNER', emailVerifiedAt: null }).success).toBe(true);
    expect(agentAccountEligibilitySchema.safeParse({ id: 'x'.repeat(121), status: 'ACTIVE', role: 'LEARNER', emailVerifiedAt: null }).success).toBe(false);
    expect(ownerResolveContextRequestSchema.safeParse({ taskId, refs: request.refs }).success).toBe(false);
    expect(ownerResolveContextRequestSchema.safeParse({ ...request, refs: [...request.refs, ...request.refs] }).success).toBe(false);
  });
});
