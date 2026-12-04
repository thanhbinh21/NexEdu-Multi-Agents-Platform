import { describe, expect, it } from 'vitest';
import {
  ownerAdmissionRequestSchema,
  ownerAdmissionSchema,
  ownerConfirmRequestSchema,
  ownerPreparedProposalSchema,
  ownerPrepareRequestSchema,
  ownerExecuteRequestSchema,
  ownerExecuteV2RequestSchema,
  ownerDispatchResolutionRequestSchema,
  ownerDispatchResolutionSchema,
  ownerRecoveryEvidenceSchema,
  ownerResolveContextRequestSchema,
  agentPublicRoadmapReadQueryV1Schema,
  agentOwnedRoadmapReadQueryV1Schema,
  agentRoadmapDetailQueryV1Schema,
  agentRoadmapReadSummaryV1Schema,
  agentReadPageV1Schema,
  agentReadObservationV1Schema,
  companionReadDecisionV1Schema,
  companionReadDecisionInputV1Schema,
} from '../src/ai-owner.js';

const taskId = '528253b1-4717-4ff3-b460-bf21c3f58a22';
const requestId = 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a21';
const operationId = 'da53672f-74eb-49c4-bf65-d7b4bbb2986e';
const commandId = 'd00b8713-bcf2-4db2-96d9-c4310c62a9a9';
const hash = 'a'.repeat(64);

describe('AI owner contracts', () => {
  it('accepts only bounded, scope-specific v1 roadmap read queries', () => {
    expect(agentPublicRoadmapReadQueryV1Schema.parse({ version: 1, query: '', kind: 'SKILL_BASED', status: 'PREVIEW' }))
      .toMatchObject({ version: 1, kind: 'SKILL_BASED', status: 'PREVIEW', limit: 10 });
    expect(agentOwnedRoadmapReadQueryV1Schema.parse({ version: 1, query: 'Docker', itemQuery: 'compose', status: 'ARCHIVED', limit: 20 }))
      .toMatchObject({ version: 1, query: 'Docker', itemQuery: 'compose', status: 'ARCHIVED', limit: 20 });
    expect(agentOwnedRoadmapReadQueryV1Schema.parse({ version: 1 }).status).toBe('ACTIVE');
    expect(agentRoadmapDetailQueryV1Schema.parse({ version: 1 }).limit).toBe(10);

    expect(agentPublicRoadmapReadQueryV1Schema.safeParse({ version: 1, itemQuery: 'Docker' }).success).toBe(false);
    expect(agentOwnedRoadmapReadQueryV1Schema.safeParse({ version: 1, kind: 'SKILL_BASED' }).success).toBe(false);
    expect(agentOwnedRoadmapReadQueryV1Schema.safeParse({ version: 2 }).success).toBe(false);
    expect(agentOwnedRoadmapReadQueryV1Schema.safeParse({ version: 1, cursor: 'x'.repeat(513) }).success).toBe(false);
    expect(agentOwnedRoadmapReadQueryV1Schema.safeParse({ version: 1, limit: 21 }).success).toBe(false);
    expect(agentRoadmapDetailQueryV1Schema.safeParse({ version: 1, actorId: 'learner-1' }).success).toBe(false);
  });

  it('keeps read summaries and status-discriminated page envelopes bounded and non-disclosing', () => {
    const pageSchema = agentReadPageV1Schema(agentRoadmapReadSummaryV1Schema);
    const provenance = { owner: 'LEARNING', entityRefs: [{ kind: 'MY_ROADMAP', id: taskId }],
      revisionOrFingerprint: 4, fetchedAt: '2026-11-04T00:00:00.000Z', exportDisposition: 'OWNER_SCOPED_READ' };
    const owned = { id: taskId, type: 'MY_ROADMAP', scope: 'OWNED', title: 'Backend', status: 'ACTIVE',
      revisionOrFingerprint: 4, matchedItems: [{ itemRef: { kind: 'ITEM', id: 'item.docker' }, title: 'Docker', matchBasis: 'TITLE' }] };

    expect(agentRoadmapReadSummaryV1Schema.safeParse(owned).success).toBe(true);
    expect(agentRoadmapReadSummaryV1Schema.safeParse({ ...owned, scope: 'PUBLIC' }).success).toBe(false);
    expect(pageSchema.safeParse({ version: 1, status: 'OK', data: [owned], provenance, omissions: [], complete: true }).success).toBe(true);
    const detailProvenance = { ...provenance, revisionOrFingerprint: hash, roadmapRevision: 4 };
    expect(pageSchema.safeParse({ version: 1, status: 'OK', data: [owned], provenance: detailProvenance, omissions: [], complete: true }).success).toBe(true);
    expect(pageSchema.safeParse({ version: 1, status: 'OK', data: [owned],
      provenance: { ...detailProvenance, roadmapRevision: 0 }, omissions: [], complete: true }).success).toBe(false);
    expect(pageSchema.safeParse({ version: 1, status: 'OK', data: [owned], provenance,
      omissions: [{ reason: 'PRIVATE_FIELDS', count: 21 }], complete: false }).success).toBe(true);
    expect(pageSchema.safeParse({ version: 1, status: 'OK', data: [], provenance, omissions: [], complete: true, nextCursor: 'cursor' }).success).toBe(false);
    expect(pageSchema.safeParse({ version: 1, status: 'NO_MATCH', data: [], provenance: { ...provenance, entityRefs: [] }, omissions: [], complete: true }).success).toBe(true);
    expect(pageSchema.safeParse({ version: 1, status: 'NO_MATCH', data: [], provenance, omissions: [{ reason: 'DEADLINE' }], complete: true }).success).toBe(false);
    expect(pageSchema.safeParse({ version: 1, status: 'UNAVAILABLE', safeReason: 'SOURCE_UNAVAILABLE', retryable: true, data: [owned] }).success).toBe(false);
    expect(pageSchema.safeParse({ version: 1, status: 'DENIED', safeReason: 'NOT_FOUND_OR_UNAVAILABLE', retryable: false,
      provenance, cursor: 'forged' }).success).toBe(false);
  });

  it('binds model-visible observation rows to strict capability and provenance schemas', () => {
    const ownedRef = { kind: 'MY_ROADMAP' as const, id: taskId };
    const itemRef = { kind: 'ITEM' as const, id: 'item.docker' };
    const observation = { callId: requestId, capability: 'search_owned_roadmaps' as const, version: 1 as const, argsHash: hash,
      page: { version: 1 as const, status: 'OK' as const,
        data: [{ id: taskId, type: 'MY_ROADMAP', scope: 'OWNED', title: 'Backend', status: 'ACTIVE', revisionOrFingerprint: 4,
          matchedItems: [{ itemRef, title: 'Docker', matchBasis: 'TITLE' }] }],
        provenance: { owner: 'LEARNING' as const, entityRefs: [ownedRef], revisionOrFingerprint: 4,
          fetchedAt: '2026-11-04T00:00:00.000Z', exportDisposition: 'OWNER_SCOPED_READ' as const }, omissions: [], complete: true } };
    expect(agentReadObservationV1Schema.safeParse(observation).success).toBe(true);
    expect(agentReadObservationV1Schema.safeParse({ ...observation, page: { ...observation.page,
      data: [{ ...observation.page.data[0], privateNote: 'never export' }] } }).success).toBe(false);
    expect(agentReadObservationV1Schema.safeParse({ ...observation, page: { ...observation.page,
      provenance: { ...observation.page.provenance, entityRefs: [itemRef] } } }).success).toBe(false);
    expect(agentReadObservationV1Schema.safeParse({ ...observation, page: { ...observation.page,
      provenance: { ...observation.page.provenance, exportDisposition: 'LOCAL_ONLY' } } }).success).toBe(false);
  });

  it('allows only bounded READ decisions and a server-built, read-only decision context', () => {
    const search = { name: 'search_owned_roadmaps', args: { query: 'Docker', itemQuery: 'Docker', status: 'ACTIVE', limit: 10 } };
    const detail = { name: 'read_owned_roadmap', args: { roadmapId: taskId } };
    expect(companionReadDecisionV1Schema.safeParse({ kind: 'READ', calls: [search] }).success).toBe(true);
    expect(companionReadDecisionV1Schema.safeParse({ kind: 'READ', calls: [search, detail] }).success).toBe(true);
    expect(companionReadDecisionV1Schema.safeParse({ kind: 'READ', calls: [search, detail, search] }).success).toBe(false);
    expect(companionReadDecisionV1Schema.safeParse({ kind: 'READ', calls: [{ name: 'prepare_roadmap', args: {} }] }).success).toBe(false);
    expect(companionReadDecisionV1Schema.safeParse({ kind: 'ANSWER', answer: { groundingStatus: 'GROUNDED',
      blocks: [{ text: 'Docker có trong lộ trình Backend.', evidence: 'GROUNDED', citationRefs: [requestId] }] } }).success).toBe(true);
    expect(companionReadDecisionV1Schema.safeParse({ kind: 'ANSWER', answer: { groundingStatus: 'GENERAL',
      blocks: [{ text: 'Docker là công cụ container.', evidence: 'GENERAL', citationRefs: [] }] } }).success).toBe(false);
    expect(companionReadDecisionV1Schema.safeParse({ kind: 'ANSWER', answer: { groundingStatus: 'GROUNDED',
      blocks: [{ text: 'Docker có trong lộ trình Backend.', evidence: 'GROUNDED', citationRefs: [requestId] }],
      actionDecision: { kind: 'READ_MY_ROADMAPS' } } }).success).toBe(false);
    expect(companionReadDecisionV1Schema.safeParse({ kind: 'CLARIFY', message: 'Bạn muốn xem lộ trình nào?',
      candidateRefs: [{ kind: 'MY_ROADMAP', id: taskId }] }).success).toBe(true);
    expect(companionReadDecisionV1Schema.safeParse({ kind: 'STOP', reason: 'POLICY_DENIED' }).success).toBe(true);
    expect(companionReadDecisionV1Schema.safeParse({ kind: 'READ', calls: [{ ...search, args: { ...search.args, actorId: 'forged' } }] }).success).toBe(false);

    const input = { version: 1, phase: 'REFINE', generation: { approvedProfile: { id: 'companion', version: 'profile-v1' },
      query: 'Which one has Docker?', messages: [], passages: [], retrievalReason: 'NO_MATCH' },
      displayedRefs: [{ kind: 'MY_ROADMAP', id: taskId }], allowedTools: ['read_owned_roadmap'], observations: [{ callId: requestId,
        capability: 'search_owned_roadmaps', version: 1, argsHash: hash,
        page: { version: 1, status: 'NO_MATCH', data: [], provenance: { owner: 'LEARNING', entityRefs: [],
          revisionOrFingerprint: 4, fetchedAt: '2026-11-04T00:00:00.000Z', exportDisposition: 'OWNER_SCOPED_READ' }, omissions: [], complete: true } }] };
    expect(companionReadDecisionInputV1Schema.safeParse(input).success).toBe(true);
    expect(companionReadDecisionInputV1Schema.safeParse({ ...input, requestedRefs: [
      { kind: 'MY_ROADMAP', id: taskId },
    ] }).success).toBe(true);
    expect(companionReadDecisionInputV1Schema.safeParse({ ...input, requestedRefs: [
      { kind: 'MY_ROADMAP', id: taskId }, { kind: 'MY_ROADMAP', id: taskId }, { kind: 'MY_ROADMAP', id: taskId },
    ] }).success).toBe(false);
    expect(companionReadDecisionInputV1Schema.safeParse({ ...input, requestedRefs: [
      { kind: 'ITEM', id: 'item.docker' },
    ] }).success).toBe(false);
    expect(companionReadDecisionInputV1Schema.safeParse({ ...input, actorId: 'learner-1' }).success).toBe(false);
    expect(companionReadDecisionInputV1Schema.safeParse({ ...input, allowedTools: ['prepare_roadmap'] }).success).toBe(false);

    const detailObservation = { callId: '5688a59b-2d08-46d4-900c-10bb22c9f19f', capability: 'read_owned_roadmap' as const, version: 1 as const,
      argsHash: hash, page: { version: 1 as const, status: 'OK' as const, data: [{ placementId: 'placement-1',
        group: { id: 'group-1', title: 'Foundations', order: 0 }, itemRef: { kind: 'ITEM' as const, id: 'item.docker' },
        itemTitle: 'Docker', itemSummary: '', order: 0, importance: 'REQUIRED' as const, relations: [] }],
        provenance: { owner: 'LEARNING' as const, entityRefs: [{ kind: 'MY_ROADMAP' as const, id: taskId }], revisionOrFingerprint: 4,
          fetchedAt: '2026-11-04T00:00:00.000Z', exportDisposition: 'OWNER_SCOPED_READ' as const }, omissions: [], complete: true } };
    expect(companionReadDecisionInputV1Schema.safeParse({ ...input, observations: [...input.observations, detailObservation] }).success).toBe(true);
    expect(companionReadDecisionInputV1Schema.safeParse({ ...input, observations: [...input.observations,
      { ...detailObservation, page: { ...detailObservation.page, provenance: { ...detailObservation.page.provenance,
        entityRefs: [{ kind: 'MY_ROADMAP', id: requestId }] } } }] }).success).toBe(false);
  });

  it('validates an admission with the original request hash and accepted consent', () => {
    expect(ownerAdmissionRequestSchema.safeParse({
      taskId, requestId, requestHash: hash, kind: 'GOAL_TO_SKILLS',
      consent: { termsVersion: 'terms-1', profileVersion: 'profile-1', accepted: true }, profileVersion: 'profile-1',
    }).success).toBe(true);
    expect(ownerAdmissionRequestSchema.safeParse({ taskId, requestId, requestHash: hash, kind: 'GOAL_TO_SKILLS',
      consent: { termsVersion: 'terms-1', profileVersion: 'profile-1', accepted: true }, profileVersion: 'profile-1',
      nativeOperation: 'APPEND', targetPlanId: taskId }).success).toBe(true);
    expect(ownerAdmissionRequestSchema.safeParse({ taskId, requestId, requestHash: hash, kind: 'GOAL_TO_SKILLS',
      consent: { termsVersion: 'terms-1', profileVersion: 'profile-1', accepted: true }, profileVersion: 'profile-1',
      nativeOperation: 'APPEND' }).success).toBe(false);
    expect(ownerAdmissionRequestSchema.safeParse({ taskId, requestId, requestHash: hash, kind: 'GOAL_TO_SKILLS',
      consent: { termsVersion: 'terms-1', profileVersion: 'profile-1', accepted: true }, profileVersion: 'profile-1', nativeOperation: 'ARCHIVE' }).success).toBe(false);
    expect(ownerAdmissionRequestSchema.safeParse({ taskId, requestId, requestHash: hash, kind: 'GOAL_TO_SKILLS',
      consent: { termsVersion: 'terms-1', profileVersion: 'profile-1', accepted: true }, profileVersion: 'profile-1',
      selectedSkillRoadmapIds: ['skill.sql', 'skill.python'] }).success).toBe(true);
    expect(ownerAdmissionRequestSchema.safeParse({ taskId, requestId, requestHash: 'bad', kind: 'GOAL_TO_SKILLS',
      consent: { termsVersion: 'terms-1', profileVersion: 'profile-1', accepted: true }, profileVersion: 'profile-1' }).success).toBe(false);
    const edit = { taskId, requestId, requestHash: hash, kind: 'EDIT_OWNED_ROADMAP',
      operations: ['REMOVE_PLACEMENTS', 'RENAME_TITLE', 'REORDER_PLACEMENTS'],
      consent: { termsVersion: 'terms-1', profileVersion: 'profile-1', accepted: true }, profileVersion: 'profile-1' };
    expect(ownerAdmissionRequestSchema.safeParse(edit).success).toBe(true);
    expect(ownerAdmissionRequestSchema.safeParse({ ...edit, operations: [...edit.operations, 'REMOVE_PLACEMENTS'] }).success).toBe(false);
    expect(ownerAdmissionSchema.safeParse({ taskId, requestId, status: 'QUEUED', controlEpoch: 1,
      expiresAt: '2026-11-01T00:00:00.000Z', replayed: false, operations: edit.operations }).success).toBe(true);
    expect(ownerAdmissionSchema.safeParse({ taskId, requestId, status: 'QUEUED', controlEpoch: 1,
      expiresAt: '2026-11-01T00:00:00.000Z', replayed: false, nativeOperation: 'APPEND', targetPlanId: taskId }).success).toBe(true);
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
      recipe: { ...skills, excludedCanonicalItemIds: ['sql-query-plans'] } }).success).toBe(true);
    expect(ownerPrepareRequestSchema.safeParse({ taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3,
      recipe: { ...skills, excludedCanonicalItemIds: ['__proto__'] } }).success).toBe(false);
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

  it('accepts strict A5 recipes and exact, note-free owner previews', () => {
    const recipe = { commandId, mode: 'REMOVE_PLACEMENTS', planId: requestId, expectedRevision: 4, placementIds: ['canonical.docker'] };
    expect(ownerPrepareRequestSchema.safeParse({ taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3, recipe }).success).toBe(true);
    expect(ownerPrepareRequestSchema.safeParse({ taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3,
      recipe: { ...recipe, placementIds: ['canonical.docker', 'canonical.docker'] } }).success).toBe(false);
    const prepared = { taskId, operationId, proposalRevision: 1, controlEpoch: 3, commandId, sourceFingerprint: hash,
      recipeHash: hash, effectiveHash: hash, documentHash: hash, initStateHash: hash, expiresAt: '2026-11-01T00:00:00.000Z',
      preview: { kind: 'EDIT_OWNED_ROADMAP', planId: requestId, title: 'Backend', status: 'ACTIVE', revision: 4,
        operation: { kind: 'REMOVE_PLACEMENTS', noOp: false,
          removedPlacements: [{ placementId: 'canonical.docker', itemId: 'item.docker', groupId: 'group.backend', order: 2,
            importance: 'REQUIRED', contextLength: 10 }], removedRelations: [], removedChoiceCandidates: [], archivedResourceSelections: [], orderChanges: [],
          learningRetention: { contextNotesRetained: 1, existingNotesRetained: 1, cursorWillBeFiltered: true,
            skippedPlacementsWillBeFiltered: 1, selectedChoicesWillBeFiltered: 0, globalCanonicalProgressPreserved: true } } } };
    expect(ownerPreparedProposalSchema.safeParse(prepared).success).toBe(true);
    expect(ownerPreparedProposalSchema.safeParse({ ...prepared, preview: { ...prepared.preview,
      privateNote: 'must not cross the owner preview boundary' } }).success).toBe(false);
  });

  it('accepts only bounded V2 Personal Roadmap Item recipes with exact owner-bound targets', () => {
    const common = { schemaVersion: 2, commandId, planId: requestId, expectedRevision: 4 };
    const recipes = [
      { ...common, mode: 'ITEM_ADD', itemId: 'item.docker', sourceRoadmapId: 'roadmap.backend',
        sourcePlacementId: 'placement.docker', groupId: 'group.backend', importance: 'RECOMMENDED', context: 'Container practice' },
      { ...common, mode: 'ITEM_REMOVE', placementIds: ['canonical.docker'] },
      { ...common, mode: 'ITEM_UPDATE', placementId: 'canonical.docker', importance: 'OPTIONAL', context: 'Review later' },
      { ...common, mode: 'ITEM_REORDER', groupId: 'group.backend', placementIdsInOrder: ['canonical.java', 'canonical.docker'] },
      { ...common, mode: 'ITEM_UPDATE', placementId: 'private.11111111-1111-4111-8111-111111111111',
        privateOverride: { title: 'Personal topic', description: 'A local note' } },
    ] as const;

    for (const recipe of recipes) {
      expect(ownerPrepareRequestSchema.safeParse({ taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3, recipe }).success)
        .toBe(true);
    }
    expect(ownerAdmissionRequestSchema.safeParse({ taskId, requestId, requestHash: hash, kind: 'EDIT_OWNED_ROADMAP',
      operations: ['ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE'],
      consent: { termsVersion: 'terms-1', profileVersion: 'profile-1', accepted: true }, profileVersion: 'profile-1' }).success).toBe(true);

    expect(ownerPrepareRequestSchema.safeParse({ taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3,
      recipe: { ...recipes[0], canonicalTitle: 'forged' } }).success).toBe(false);
    expect(ownerPrepareRequestSchema.safeParse({ taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3,
      recipe: { ...recipes[0], actorId: 'other-user' } }).success).toBe(false);
    expect(ownerPrepareRequestSchema.safeParse({ taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3,
      recipe: { ...recipes[0], context: 'x'.repeat(5001) } }).success).toBe(false);
    expect(ownerPrepareRequestSchema.safeParse({ taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3,
      recipe: { ...recipes[2], reviewKey: 'answer' } }).success).toBe(false);
    expect(ownerPrepareRequestSchema.safeParse({ taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3,
      recipe: { ...recipes[2], content: { body: 'forged canonical content' } } }).success).toBe(false);
    expect(ownerPrepareRequestSchema.safeParse({ taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3,
      recipe: { ...recipes[2], privateOverride: { id: 'retargeted-private-item', title: 'Changed identity' } } }).success).toBe(false);
    expect(ownerAdmissionRequestSchema.safeParse({ taskId, requestId, requestHash: hash, kind: 'EDIT_OWNED_ROADMAP',
      operations: ['ITEM_REMOVE', 'ITEM_REMOVE'], consent: { termsVersion: 'terms-1', profileVersion: 'profile-1', accepted: true },
      profileVersion: 'profile-1' }).success).toBe(false);
  });

  it('binds up to five read-only context refs to the signed actor without requiring a task fence', () => {
    const actorId = 'nexedu-canonical-student-free';
    const refs = ['roadmap.java', 'roadmap.python', 'roadmap.sql', 'roadmap.react', 'roadmap.node']
      .map((id) => ({ kind: 'PUBLIC_ROADMAP' as const, id }));
    const request = { actorId, refs };
    expect(ownerResolveContextRequestSchema.safeParse(request).success).toBe(true);
    expect(ownerResolveContextRequestSchema.safeParse({ taskId, refs: request.refs }).success).toBe(false);
    expect(ownerResolveContextRequestSchema.safeParse({ ...request, refs: [...request.refs, ...request.refs] }).success).toBe(false);
    expect(ownerResolveContextRequestSchema.safeParse({ ...request,
      refs: [...refs, { kind: 'PUBLIC_ROADMAP' as const, id: 'roadmap.go' }],
    }).success).toBe(false);
  });
});
