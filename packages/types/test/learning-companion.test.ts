import { describe, expect, it } from 'vitest';
import { createCompanionConversationRequestSchema as engineConversationRequest } from '../src/learning-companion.js';
import { companionLearningEvidenceV1Schema } from '../src/learning-companion.js';

it('keeps deterministic review observations from claiming verified mastery or leaking answers', () => {
  const review = { origin: 'LEARNING_EVIDENCE', kind: 'DETERMINISTIC_REVIEW', sourceId: 'attempt', topicKey: 'sql',
    observedAt: '2026-12-11T00:00:00.000Z', policyVersion: 'deterministic-v1', isCorrect: false };
  expect(companionLearningEvidenceV1Schema.safeParse(review).success).toBe(true);
  expect(companionLearningEvidenceV1Schema.safeParse({ ...review, claimLevel: 2 }).success).toBe(false);
  expect(companionLearningEvidenceV1Schema.safeParse({ ...review, answer: 'private' }).success).toBe(false);
});

describe('Versioned unified conversation admission', () => {
  const request = { requestId: '00000000-0000-4000-8000-000000000001', consent: { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' } };
  it('accepts explicit unified engine selection without changing legacy request shape', () => {
    expect(engineConversationRequest.safeParse(request).success).toBe(true);
    expect(engineConversationRequest.safeParse({ ...request, engineVersion: 'UNIFIED_V1' }).success).toBe(true);
  });
  it('rejects arbitrary engine and provider routing fields in user admission', () => {
    expect(engineConversationRequest.safeParse({ ...request, engineVersion: 'experimental' }).success).toBe(false);
    expect(engineConversationRequest.safeParse({ ...request, engineVersion: 'UNIFIED_V1', provider: 'arbitrary' }).success).toBe(false);
  });
});
import { aiPendingActionV1Schema, backupConsentProfileSchema } from '../src/ai-harness.js';
import {
  agentCompositionV1Schema,
  companionCompositionProgressV1Schema,
  selectComposedActionV1Schema,
} from '../src/learning-companion.js';
import {
  cancelCompanionTurnRequestSchema,
  companionAnswerSchema,
  companionCapabilitiesSchema,
  companionConversationCreatedSchema,
  companionConversationListQuerySchema,
  companionConversationListSchema,
  companionConversationQuerySchema,
  companionConversationSummarySchema,
  companionConversationViewSchema,
  companionContextRefSchema,
  companionContextResolutionSchema,
  companionContextSnapshotSchema,
  companionClarificationViewSchema,
  companionDraftAnswerSchema,
  companionGenerationInputSchema,
  companionGenerationResultSchema,
  companionReadViewV1Schema,
  companionKnowledgeBundleSchema,
  companionKnowledgePassageSchema,
  companionPrepareRoadmapToolArgsSchema,
  companionRoadmapActionAcceptedSchema,
  companionTurnAcceptedSchema,
  companionTurnViewSchema,
  createCompanionConversationRequestSchema,
  createCompanionClarificationReplyRequestSchema,
  createCompanionTextTurnRequestSchema,
  updateCompanionConversationConsentRequestSchema,
  createCompanionRoadmapActionRequestSchema,
  createCompanionTurnRequestSchema,
  companionPracticeViewSchema,
  hasValidCompanionAnswerReferences,
  companionActionDecisionV2Schema,
  companionActionDecisionSchema,
  normalizeActionDecision,
  companionClarifyToolArgsSchema,
  companionUnsupportedToolArgsSchema,
} from '../src/learning-companion.js';

const requestId = 'f395a798-da34-4623-801c-6eca4166183c';
const conversationId = '5748d044-4b56-41c4-b057-63e92dde44ac';
const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';

describe('Learning Companion shared contracts', () => {
  it('accepts only a safe, route-bound backup consent profile snapshot', () => {
    const profile = { profileVersion: `openrouter-v1@${'a'.repeat(32)}`, termsVersion: 'openrouter-terms-v1',
      disclosure: 'Nội dung công khai được gửi tới OpenRouter theo hồ sơ và điều khoản đã duyệt.' };
    expect(backupConsentProfileSchema.safeParse(profile).success).toBe(true);
    expect(backupConsentProfileSchema.safeParse({ ...profile, apiKey: 'never-expose' }).success).toBe(false);
    expect(backupConsentProfileSchema.safeParse({ ...profile, profileVersion: 'openrouter-v1' }).success).toBe(false);
  });

  it('exposes the optional backup consent profile without changing primary Companion consent', () => {
    const profile = { profileVersion: `openrouter-v1@${'a'.repeat(32)}`, termsVersion: 'openrouter-terms-v1', disclosure: 'OpenRouter consent.' };
    const base = { enabled: true, mode: 'READ_ONLY', reason: 'READY', termsVersion: 'gemini-terms-v1', profileVersion: 'gemini-v1',
      features: { history: true, actions: false, context: true, practice: false, images: false, memory: false },
      bounds: { textChars: 4000, requestBytes: 16384, answerChars: 12000, answerTokens: 3000, historyMessages: 16,
        inputTokens: 12000, passages: 6, contextRefs: 5, supportingCards: 3, relatedCards: 3, turnTimeoutMs: 90000, retrievalTimeoutMs: 3000,
        turnsPerActorDay: null, turnsPerProfileDay: null, payloadRetentionDays: 365, metadataRetentionDays: 365 } } as const;
    expect(companionCapabilitiesSchema.safeParse({ ...base, backupConsentProfile: profile }).success).toBe(true);
    expect(companionCapabilitiesSchema.safeParse(base).success).toBe(true);
    expect(companionCapabilitiesSchema.safeParse({ ...base, backupConsentProfile: { ...profile, apiKey: 'never-expose' } }).success).toBe(false);
  });
  it('accepts an additive, lane-bound pending action and rejects cross-lane or unverified completion', () => {
    const base = { version: 1, operation: 'CREATE', origin: { conversationId, turnId }, targetRefs: [],
      expiresAt: '2026-11-04T12:00:00.000Z', state: 'WAITING_CONFIRMATION' } as const;
    const operator = { ...base, lane: 'OPERATOR', operationId: requestId, taskId: requestId, taskRevision: 2,
      proposalRevision: 1, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64) };
    const nativeClone = { ...base, operation: 'CLONE', lane: 'NATIVE_CLONE', proposalId: requestId,
      proposalRequestId: turnId, sourceRoadmapId: 'roadmap.backend', sourceFingerprint: 'c'.repeat(64) };
    const legacyTurn = { turnId, sequence: 1, status: 'COMPLETED', revision: 1, createdAt: '2026-10-24T00:00:00.000Z' };

    expect(companionTurnViewSchema.safeParse({ ...legacyTurn, pendingAction: operator }).success).toBe(true);
    expect(companionTurnViewSchema.safeParse({ ...legacyTurn, pendingAction: nativeClone }).success).toBe(true);
    expect(companionTurnViewSchema.safeParse({ ...legacyTurn, pendingAction: { ...nativeClone, proposalRequestId: requestId } }).success).toBe(false);
    expect(companionTurnViewSchema.safeParse({ ...legacyTurn, pendingAction: { ...nativeClone, operation: 'APPEND' } }).success).toBe(false);
    expect(companionTurnViewSchema.safeParse({ ...legacyTurn, pendingAction: { ...operator, state: 'UNKNOWN',
      verification: { status: 'VERIFIED', receiptRef: requestId, appliedRevision: 2 } } }).success).toBe(false);
    expect(companionTurnViewSchema.safeParse({ ...legacyTurn, pendingAction: { ...operator, state: 'COMPLETED',
      verification: { status: 'VERIFIED', appliedRevision: 2 } } }).success).toBe(false);
    const edit = { ...operator, operation: 'REMOVE_PLACEMENTS', planId: requestId, expectedRevision: 3,
      targetRefs: [{ kind: 'MY_ROADMAP', id: requestId, revision: 3 }] };
    expect(aiPendingActionV1Schema.safeParse(edit).success).toBe(true);
    expect(aiPendingActionV1Schema.safeParse({ ...edit, targetRefs: [] }).success).toBe(false);
    expect(aiPendingActionV1Schema.safeParse({ ...edit, expectedRevision: undefined }).success).toBe(false);

    for (const operation of ['ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER'] as const) {
      const v2Edit = { ...operator, operation, planId: requestId, expectedRevision: 3,
        targetRefs: [{ kind: 'MY_ROADMAP', id: requestId, revision: 3 }] };
      expect(aiPendingActionV1Schema.safeParse(v2Edit).success).toBe(true);
      expect(aiPendingActionV1Schema.safeParse({ ...v2Edit, targetRefs: [{ kind: 'MY_ROADMAP', id: turnId, revision: 3 }] }).success).toBe(false);
      expect(aiPendingActionV1Schema.safeParse({ ...v2Edit, targetRefs: [{ kind: 'MY_ROADMAP', id: requestId, revision: 4 }] }).success).toBe(false);
      expect(aiPendingActionV1Schema.safeParse({ ...v2Edit, targetRefs: [
        { kind: 'MY_ROADMAP', id: requestId, revision: 3 }, { kind: 'PUBLIC_ROADMAP', id: 'roadmap.backend' },
      ] }).success).toBe(false);
    }
  });

  it('carries history truncation and server-verified answer origin without permitting model-owned metadata', () => {
    const result = { answer: { blocks: [{ text: 'A general answer.', evidence: 'GENERAL', citationRefs: [] }], groundingStatus: 'GENERAL' },
      usage: { inputTokens: 100, outputTokens: 20 }, dispatch: { provider: 'gemini', model: 'fixture-model', state: 'SENT' }, truncated: true };
    expect(companionGenerationResultSchema.safeParse(result).success).toBe(true);
    const turn = { turnId, sequence: 1, status: 'COMPLETED', revision: 1, createdAt: '2026-10-24T00:00:00.000Z', answerOrigin: 'GEMINI' };
    expect(companionTurnViewSchema.safeParse({ ...turn, answerOrigin: 'OPENROUTER' }).success).toBe(true);
    expect(companionTurnViewSchema.safeParse({ ...turn, answerOrigin: 'GROQ' }).success).toBe(true);
    expect(companionTurnViewSchema.safeParse(turn).success).toBe(true);
    expect(companionTurnViewSchema.safeParse({ ...turn, answerOrigin: 'invented-provider' }).success).toBe(false);
  });
  it('accepts explicit backup consent only with a valid destination snapshot on a new turn', () => {
    const request = { requestId, expectedRevision: 1, text: 'Explain SQL', backupConsent: {
      accepted: true, profileVersion: 'or-profile-v1', termsVersion: 'or-terms-v1',
    } };
    expect(createCompanionTurnRequestSchema.safeParse(request).success).toBe(true);
    expect(createCompanionTurnRequestSchema.safeParse({ ...request, backupConsent: {
      accepted: true, profileVersion: '', termsVersion: 'openrouter-terms',
    } }).success).toBe(false);
    expect(createCompanionTurnRequestSchema.safeParse({ ...request, backupConsent: {
      accepted: true, profileVersion: 'or-profile-v1', termsVersion: 'or-terms-v1', untrusted: true,
    } }).success).toBe(false);
  });
  it('carries a typed, bounded Companion action decision through the answer and turn contracts', () => {
    const actionDecision = { kind: 'PREPARE_ROADMAP', destination: { kind: 'APPEND', roadmapId: turnId, skillRoadmapId: 'skill.docker' } };
    const answer = { blocks: [{ text: 'Mình đã xác định được Skill Docker và My Roadmap đích để bạn xem trước.', evidence: 'GENERAL', citationRefs: [] }],
      groundingStatus: 'GENERAL', actionDecision };

    expect(companionAnswerSchema.safeParse({ ...answer, supportingSources: [], relatedResources: [] }).success).toBe(true);
    expect(companionTurnViewSchema.safeParse({ turnId, sequence: 1, status: 'COMPLETED', revision: 1, actionDecision,
      createdAt: '2026-10-24T00:00:00.000Z', result: { ...answer, supportingSources: [], relatedResources: [] } }).success).toBe(true);
    expect(companionGenerationResultSchema.safeParse({ answer: { blocks: answer.blocks, groundingStatus: 'GENERAL' }, actionDecision,
      usage: { inputTokens: 100, outputTokens: 20 }, dispatch: { provider: 'gemini', model: 'fixture-model', state: 'SENT' } }).success).toBe(true);
    expect(companionAnswerSchema.safeParse({ ...answer, supportingSources: [], relatedResources: [], actionDecision: {
      kind: 'PREPARE_ROADMAP', destination: { kind: 'APPEND', roadmapId: 'not-a-uuid', skillRoadmapId: 'skill.docker' } } }).success).toBe(false);
  });
  it('validates tool append arguments separately from the public decision and preserves context citation source kinds', () => {
    const roadmapId = '5748d044-4b56-41c4-b057-63e92dde44ac';
    const ref = { kind: 'MY_ROADMAP', id: roadmapId } as const;
    const passage = { refId: requestId, target: { kind: 'CONTEXT', ref, fingerprint: 'b'.repeat(64) }, locator: 'my_roadmap.summary',
      text: 'Backend Roadmap: HTTP is in Foundations.', contentHash: 'a'.repeat(64), retrievedAt: '2026-10-24T00:00:00.000Z',
      access: 'PUBLIC', providerUseEligible: true };
    const bundle = { query: 'Where is HTTP?', passages: [passage], relatedResources: [], retrievalReason: 'MATCH' };
    const draft = { blocks: [{ text: 'HTTP is in Foundations.', evidence: 'GROUNDED', citationRefs: [requestId] }], groundingStatus: 'GROUNDED' as const };
    const answer = { ...draft,
      supportingSources: [{ kind: 'MY_ROADMAP', sourceId: `my-roadmap:${roadmapId}`, title: 'Backend Roadmap',
        href: `/my-roadmaps/${roadmapId}`, citationRefs: [requestId] }], relatedResources: [] };

    expect(companionPrepareRoadmapToolArgsSchema.safeParse({ goal: 'Docker',
      destination: { kind: 'APPEND', roadmapId, skillRoadmapId: 'roadmap.docker' } }).success).toBe(true);
    expect(companionKnowledgePassageSchema.safeParse(passage).success).toBe(true);
    expect(hasValidCompanionAnswerReferences(draft, bundle)).toBe(true);
    expect(companionAnswerSchema.safeParse(answer).success).toBe(true);
    expect(companionAnswerSchema.safeParse({ ...answer, supportingSources: [answer.supportingSources[0], answer.supportingSources[0]] }).success).toBe(false);
  });
  it('projects grounded model narrative with its exact cited targets separately from deterministic blocks', () => {
    const base = { blocks: [{ text: 'Python and Data Engineer share the observed foundation.', evidence: 'GROUNDED', citationRefs: [requestId] }],
      groundingStatus: 'GROUNDED', supportingSources: [{ kind: 'ROADMAP', sourceId: 'roadmap.python', title: 'Python',
        href: '/roadmaps/roadmap.python', citationRefs: [requestId] }], relatedResources: [] };
    const narrative = { blocks: [{ text: 'The model compared the requested sources.', evidence: 'GROUNDED', citationRefs: [requestId] }],
      targetRefs: [{ kind: 'PUBLIC_ROADMAP', id: 'roadmap.python' }, { kind: 'PUBLIC_ROADMAP', id: 'roadmap.data-engineer' }] };

    expect(companionAnswerSchema.safeParse({ ...base, modelNarrative: narrative }).success).toBe(true);
    expect(companionAnswerSchema.safeParse({ ...base, modelNarrative: { ...narrative,
      blocks: [{ text: 'Uncited narrative.', evidence: 'GROUNDED', citationRefs: [] }] } }).success).toBe(false);
    expect(companionAnswerSchema.safeParse({ ...base, modelNarrative: { ...narrative, targetRefs: [] } }).success).toBe(false);
  });
  it('bounds turn text by Unicode characters and the serialized JSON byte limit', () => {
    const valid = { requestId, expectedRevision: 1, text: '😀'.repeat(4000) };
    expect(createCompanionTurnRequestSchema.safeParse(valid).success).toBe(true);
    expect(createCompanionTurnRequestSchema.safeParse({ ...valid, text: `${valid.text}x` }).success).toBe(false);
    expect(createCompanionTurnRequestSchema.safeParse({
      ...valid,
      text: `${'\u0001'.repeat(3000)}x`,
    }).success).toBe(false);
  });

  it('accepts only the strict clarification reply branch and projects a bounded clarification card', () => {
    const reply = { requestId, expectedRevision: 4, clarificationReply: {
      rootTurnId: turnId, questionTurnId: conversationId, revision: 4,
      answer: { kind: 'TEXT', text: '  Redis  ' },
    } };
    expect(createCompanionClarificationReplyRequestSchema.parse(reply).clarificationReply.answer).toEqual({ kind: 'TEXT', text: 'Redis' });
    expect(createCompanionTextTurnRequestSchema.safeParse(reply).success).toBe(false);
    expect(createCompanionClarificationReplyRequestSchema.safeParse({ ...reply, text: 'also ordinary chat' }).success).toBe(false);
    expect(createCompanionClarificationReplyRequestSchema.safeParse({ ...reply, clarificationReply: {
      ...reply.clarificationReply, answer: { kind: 'OPTION', optionId: turnId },
    } }).success).toBe(true);
    expect(createCompanionClarificationReplyRequestSchema.safeParse({ ...reply, clarificationReply: {
      ...reply.clarificationReply, answer: { kind: 'OPTION', optionId: turnId, text: 'injected' },
    } }).success).toBe(false);
    expect(createCompanionClarificationReplyRequestSchema.safeParse({ ...reply, clarificationReply: {
      ...reply.clarificationReply, answer: { kind: 'TEXT', text: 'x'.repeat(1_001) },
    } }).success).toBe(false);

    const card = { rootTurnId: turnId, questionTurnId: conversationId, revision: 4, field: 'SOURCE',
      question: 'Bạn muốn dùng báo cáo nào?', options: [{ id: requestId, label: 'Báo cáo đã chọn' }],
      status: 'OPEN', expiresAt: '2026-12-20T00:00:00.000Z' };
    expect(companionClarificationViewSchema.safeParse(card).success).toBe(true);
    expect(companionClarificationViewSchema.safeParse({ ...card, options: [card.options[0], card.options[0]] }).success).toBe(false);
    expect(companionClarificationViewSchema.safeParse({ ...card, status: 'APPLIED' }).success).toBe(false);
  });

  it('keeps legacy CHAT valid and strictly binds optional context snapshots to refs', () => {
    const itemRef = { kind: 'ITEM', id: 'java-basics' } as const;
    const hash = 'a'.repeat(64);
    expect(createCompanionTurnRequestSchema.parse({ requestId, expectedRevision: 1, text: 'Explain classes' }).mode).toBeUndefined();
    expect(companionContextRefSchema.safeParse(itemRef).success).toBe(true);
    expect(companionContextSnapshotSchema.safeParse({ ref: itemRef, contentHash: hash, roadmapRevision: 4 }).success).toBe(false);
    expect(companionContextSnapshotSchema.safeParse({ ref: { kind: 'MY_ROADMAP', id: conversationId }, contentHash: hash, roadmapRevision: 4 }).success).toBe(true);
    expect(companionContextRefSchema.safeParse({ ...itemRef, title: 'client supplied title' }).success).toBe(false);
    expect(createCompanionTurnRequestSchema.safeParse({ requestId, expectedRevision: 1, text: 'Explain classes',
      mode: 'CHAT', contextRefs: [itemRef], contextSnapshot: [{ ref: itemRef, contentHash: hash }] }).success).toBe(true);
    expect(createCompanionTurnRequestSchema.safeParse({ requestId, expectedRevision: 1, text: 'Explain classes',
      contextRefs: [itemRef] }).success).toBe(false);
    expect(createCompanionTurnRequestSchema.safeParse({ requestId, expectedRevision: 1, text: 'Explain classes',
      contextRefs: [itemRef, itemRef], contextSnapshot: [{ ref: itemRef, contentHash: hash }, { ref: itemRef, contentHash: hash }] }).success).toBe(false);
    expect(createCompanionTurnRequestSchema.safeParse({ requestId, expectedRevision: 1, text: 'Explain classes',
      mode: 'PRACTICE', practice: { count: 6, format: 'MCQ' } }).success).toBe(false);
    expect(createCompanionTurnRequestSchema.safeParse({ requestId, expectedRevision: 1, text: 'Explain classes',
      mode: 'PRACTICE', practice: { count: 3, format: 'MCQ' } }).success).toBe(true);
  });

  it('accepts five validated context refs and rejects a sixth', () => {
    const refs = ['roadmap.java', 'roadmap.python', 'roadmap.sql', 'roadmap.react', 'roadmap.node']
      .map((id) => ({ kind: 'PUBLIC_ROADMAP' as const, id }));
    const snapshots = refs.map((ref) => ({ ref, contentHash: 'a'.repeat(64) }));
    const request = { requestId, expectedRevision: 1, text: 'Compare these learning sources', mode: 'CHAT' as const,
      contextRefs: refs, contextSnapshot: snapshots };
    expect(createCompanionTurnRequestSchema.safeParse(request).success).toBe(true);
    expect(createCompanionTurnRequestSchema.safeParse({ ...request,
      contextRefs: [...refs, { kind: 'PUBLIC_ROADMAP' as const, id: 'roadmap.go' }],
      contextSnapshot: [...snapshots, { ref: { kind: 'PUBLIC_ROADMAP' as const, id: 'roadmap.go' }, contentHash: 'a'.repeat(64) }],
    }).success).toBe(false);
  });

  it('accepts strict public Role roadmap refs while preserving the Skill roadmap ref', () => {
    expect(companionContextRefSchema.safeParse({ kind: 'PUBLIC_ROADMAP', id: 'backend-engineer' }).success).toBe(true);
    expect(companionContextRefSchema.safeParse({ kind: 'SKILL_ROADMAP', id: 'sql-basics' }).success).toBe(true);
    expect(companionContextRefSchema.safeParse({ kind: 'PUBLIC_ROADMAP', id: 'backend-engineer', title: 'client title' }).success).toBe(false);
    expect(companionContextRefSchema.safeParse({ kind: 'PUBLIC_ROADMAP', id: 'x' }).success).toBe(false);
  });

  it('keeps preview metadata bounded and practice keys out of unrevealed projections', () => {
    const ref = { kind: 'ITEM', id: 'java-basics' } as const;
    expect(companionContextResolutionSchema.safeParse({ contexts: [{ ref, title: 'Java basics', scope: 'Classes and objects',
      freshness: { contentHash: 'b'.repeat(64) }, readable: true, providerDisposition: 'LOCAL_ONLY', omittedFields: ['private placements'],
      sourceSummary: [{ id: 'course-item-1', kind: 'ITEM', locator: 'item.summary' }] }], rejected: [] }).success).toBe(true);
    expect(companionContextResolutionSchema.safeParse({ contexts: [], rejected: [{ index: 0, reason: 'NOT_FOUND_OR_UNAVAILABLE', title: 'secret title' }] }).success).toBe(false);
    const options = [
      { id: 'b4b1a1a2-1111-4000-8000-000000000001', text: 'A' }, { id: 'b4b1a1a2-1111-4000-8000-000000000002', text: 'B' },
      { id: 'b4b1a1a2-1111-4000-8000-000000000003', text: 'C' }, { id: 'b4b1a1a2-1111-4000-8000-000000000004', text: 'D' },
    ];
    expect(companionPracticeViewSchema.safeParse({ questions: [{ id: 'b4b1a1a2-1111-4000-8000-000000000005', kind: 'MCQ', prompt: 'Which is correct?',
      options, revealedStage: 'QUESTION', citationRefs: [] }], requestedCount: 1, actualCount: 1,
      label: 'Luyện tập AI — không phải đánh giá chính thức' }).success).toBe(true);
    expect(companionPracticeViewSchema.safeParse({ questions: [{ id: 'b4b1a1a2-1111-4000-8000-000000000005', kind: 'MCQ', prompt: 'Which is correct?',
      options, revealedStage: 'QUESTION', answer: 'a', citationRefs: [] }], requestedCount: 1, actualCount: 1,
      label: 'Luyện tập AI — không phải đánh giá chính thức' }).success).toBe(false);
  });

  it('strictly validates request fields, UUIDs, revisions, and consent', () => {
    const legacyConsent = createCompanionConversationRequestSchema.parse({ requestId,
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true } });
    expect(legacyConsent.consent.scope).toBe('CHAT_ONLY');
    expect(createCompanionConversationRequestSchema.safeParse({
      requestId,
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true, scope: 'CHAT_ONLY' },
    }).success).toBe(true);
    expect(createCompanionConversationRequestSchema.safeParse({
      requestId,
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true, scope: 'CHAT_AND_ROADMAP_SUGGESTIONS',
        operatorConsent: { termsVersion: 'operator-terms-v1', profileVersion: 'operator-profile-v1', accepted: true } },
    }).success).toBe(true);
    expect(createCompanionConversationRequestSchema.safeParse({
      requestId,
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true, scope: 'CHAT_AND_ROADMAP_SUGGESTIONS' },
    }).success).toBe(false);
    expect(updateCompanionConversationConsentRequestSchema.safeParse({
      expectedRevision: 1,
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true, scope: 'CHAT_AND_ROADMAP_SUGGESTIONS',
        operatorConsent: { termsVersion: 'operator-terms-v1', profileVersion: 'operator-profile-v1', accepted: true } },
    }).success).toBe(true);
    expect(createCompanionConversationRequestSchema.safeParse({
      requestId,
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true },
      context: {},
    }).success).toBe(false);
    expect(createCompanionTurnRequestSchema.safeParse({ requestId: 'bad-id', expectedRevision: 1, text: 'hello' }).success).toBe(false);
    expect(createCompanionTurnRequestSchema.safeParse({ requestId, expectedRevision: 0, text: 'hello' }).success).toBe(false);
    expect(cancelCompanionTurnRequestSchema.safeParse({ requestId, expectedRevision: 1, force: true }).success).toBe(false);
    expect(companionConversationQuerySchema.safeParse({ cursor: 'cursor-token' }).success).toBe(true);
    expect(companionConversationQuerySchema.safeParse({ cursor: 'x'.repeat(513) }).success).toBe(false);
    expect(companionConversationQuerySchema.safeParse({ cursor: 'cursor-token', limit: 100 }).success).toBe(false);
    expect(companionConversationCreatedSchema.safeParse({ conversationId, revision: 1 }).success).toBe(true);
    expect(companionTurnAcceptedSchema.safeParse({ conversationId, turnId, revision: 2 }).success).toBe(true);
    expect(companionConversationListQuerySchema.safeParse({ cursor: 'cursor-token', limit: 20 }).success).toBe(true);
    expect(companionConversationListQuerySchema.safeParse({ limit: 51 }).success).toBe(false);
    expect(companionConversationSummarySchema.safeParse({
      id: conversationId,
      title: 'Học Java từ cơ bản',
      createdAt: '2026-10-25T00:00:00.000Z',
      lastActivity: '2026-10-25T01:00:00.000Z',
      status: 'ACTIVE',
      turnCount: 2,
    }).success).toBe(true);
    expect(companionConversationListSchema.safeParse({
      items: [{
        id: conversationId,
        title: 'Học Java từ cơ bản',
        createdAt: '2026-10-25T00:00:00.000Z',
        lastActivity: '2026-10-25T01:00:00.000Z',
        status: 'ACTIVE',
        turnCount: 2,
      }],
      nextCursor: null,
    }).success).toBe(true);
    expect(createCompanionRoadmapActionRequestSchema.safeParse({
      requestId,
      expectedRevision: 1,
      goal: 'Lộ trình học backend Java',
      operatorConsent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true },
    }).success).toBe(true);
    expect(createCompanionRoadmapActionRequestSchema.safeParse({
      requestId,
      expectedRevision: 1,
      goal: '',
      operatorConsent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true },
    }).success).toBe(false);
    expect(companionRoadmapActionAcceptedSchema.safeParse({
      conversationId,
      turnId,
      taskId: 'b4b1a1a2-1111-4000-8000-000000000001',
      revision: 2,
    }).success).toBe(true);
    expect(companionTurnViewSchema.safeParse({
      turnId,
      sequence: 1,
      status: 'COMPLETED',
      revision: 1,
      createdAt: '2026-10-25T00:00:00.000Z',
      actionRef: { kind: 'ROADMAP', taskId: 'b4b1a1a2-1111-4000-8000-000000000001' },
    }).success).toBe(true);
  });

  it('requires grounded blocks to cite and general blocks to remain citation-free', () => {
    expect(companionDraftAnswerSchema.safeParse({
      groundingStatus: 'GENERAL',
      blocks: [{ text: 'General explanation.', evidence: 'GENERAL', citationRefs: [] }],
    }).success).toBe(true);
    expect(companionDraftAnswerSchema.safeParse({
      groundingStatus: 'GENERAL',
      blocks: [{ text: 'General explanation.', evidence: 'GENERAL', citationRefs: ['ref-1'] }],
    }).success).toBe(false);
    expect(companionDraftAnswerSchema.safeParse({
      groundingStatus: 'GROUNDED',
      blocks: [{ text: 'Grounded explanation.', evidence: 'GROUNDED', citationRefs: [] }],
    }).success).toBe(false);
  });

  it('accepts grounded citations only when each opaque ref is in the retrieved bundle', () => {
    const refId = 'f25f948a-c253-4f20-9dde-2c4efbf9695e';
    const answer = {
      groundingStatus: 'GROUNDED',
      blocks: [{ text: 'A grounded explanation.', evidence: 'GROUNDED', citationRefs: [refId] }],
    } as const;
    const passage = {
      refId,
      target: { kind: 'ITEM', itemId: 'sql-basics' },
      locator: 'coreIdea:query-basics',
      text: 'SQL queries retrieve selected rows.',
      contentHash: 'a'.repeat(64),
      retrievedAt: '2026-10-24T00:00:00.000Z',
      sourceIds: ['sql-source'],
      access: 'PUBLIC',
      providerUseEligible: true,
    } as const;
    const bundle = {
      query: 'SQL query',
      passages: [passage],
      relatedResources: [],
      retrievalReason: 'MATCH',
    };
    expect(companionKnowledgeBundleSchema.safeParse(bundle).success).toBe(true);
    expect(hasValidCompanionAnswerReferences(answer, bundle)).toBe(true);
    expect(hasValidCompanionAnswerReferences({
      ...answer,
      blocks: [{ ...answer.blocks[0], citationRefs: ['bad-ref'] }],
    }, bundle)).toBe(false);
  });

  it('builds a strict final answer from server-owned source and related cards', () => {
    const answer = {
      groundingStatus: 'GROUNDED',
      blocks: [{ text: 'SQL explanation.', evidence: 'GROUNDED', citationRefs: ['f25f948a-c253-4f20-9dde-2c4efbf9695e'] }],
      supportingSources: [{ itemId: 'sql-basics', title: 'SQL Basics', href: '/roadmaps/backend/items/sql-basics', citationRefs: ['f25f948a-c253-4f20-9dde-2c4efbf9695e'] }],
      relatedResources: [{ itemId: 'sql-basics', resourceId: 'sql-docs', title: 'SQL Docs', href: 'https://docs.example.test/sql', kind: 'DOCUMENTATION', language: 'en', level: 'BEGINNER', access: 'FREE', reason: 'Reviewed mapping' }],
    };
    expect(companionAnswerSchema.safeParse(answer).success).toBe(true);
    expect(companionAnswerSchema.safeParse({ ...answer, supportingSources: [{ ...answer.supportingSources[0], href: 'javascript:alert(1)' }] }).success).toBe(false);
    expect(companionAnswerSchema.safeParse({ ...answer, blocks: [{ ...answer.blocks[0], text: 'x'.repeat(12_001) }] }).success).toBe(false);
    expect(companionAnswerSchema.safeParse({ ...answer, relatedResources: [...answer.relatedResources, { ...answer.relatedResources[0], resourceId: 'sql-docs-copy' }] }).success).toBe(false);
    expect(companionAnswerSchema.safeParse({ ...answer, modelSource: {} }).success).toBe(false);
  });

  it('validates bounded related learning cards and preserves answers without the optional field', () => {
    const card = { kind: 'ROADMAP', roadmapId: 'backend-role', slug: 'backend-engineer', title: 'Backend Engineer',
      href: '/roadmaps/backend-engineer', reason: 'Matches your Role roadmap question' } as const;
    const answer = { groundingStatus: 'GENERAL', blocks: [{ text: 'Try this path.', evidence: 'GENERAL', citationRefs: [] }],
      supportingSources: [], relatedResources: [] };
    const bundle = { query: 'backend', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' } as const;
    expect(companionAnswerSchema.safeParse({ ...answer, relatedLearning: [card] }).success).toBe(true);
    expect(companionKnowledgeBundleSchema.safeParse({ ...bundle, relatedLearning: [card] }).success).toBe(true);
    expect(companionAnswerSchema.safeParse(answer).success).toBe(true);
    expect(companionKnowledgeBundleSchema.safeParse(bundle).success).toBe(true);
    expect(companionAnswerSchema.safeParse({ ...answer, relatedLearning: [{ ...card, href: 'https://example.test/roadmaps/backend-engineer' }] }).success).toBe(false);
    expect(companionKnowledgeBundleSchema.safeParse({ ...bundle, relatedLearning: [{ ...card, href: '/roadmaps/other' }] }).success).toBe(false);
    expect(companionAnswerSchema.safeParse({ ...answer, relatedLearning: [card, { ...card, kind: 'SKILL' }] }).success).toBe(false);
    expect(companionAnswerSchema.safeParse({ ...answer, relatedLearning: [card, { ...card, roadmapId: 'backend-role-copy' }] }).success).toBe(false);
    expect(companionAnswerSchema.safeParse({ ...answer, relatedLearning: [card, card, card, card] }).success).toBe(false);
  });

  it('projects only the server-owned catalog lookup purpose marker', () => {
    const turn = { turnId, sequence: 1, status: 'COMPLETED', revision: 1, createdAt: '2026-10-25T00:00:00.000Z' };
    expect(companionTurnViewSchema.safeParse({ ...turn, answerPurpose: 'CATALOG_LOOKUP' }).success).toBe(true);
    expect(companionTurnViewSchema.safeParse({ ...turn, answerPurpose: 'GENERAL_CHAT' }).success).toBe(false);
  });

  it('rejects unsafe card URLs and unknown bundle fields', () => {
    const base = {
      query: 'SQL',
      passages: [],
      retrievalReason: 'NO_MATCH',
      relatedResources: [{
        resourceId: 'sql-reference', title: 'SQL Reference', href: 'javascript:alert(1)',
        kind: 'DOCUMENTATION', language: 'en', level: 'BEGINNER', access: 'FREE', reason: 'Reviewed mapping',
      }],
    };
    expect(companionKnowledgeBundleSchema.safeParse(base).success).toBe(false);
    expect(companionKnowledgeBundleSchema.safeParse({ query: 'SQL', passages: [], retrievalReason: 'NO_MATCH', relatedResources: [], extra: true }).success).toBe(false);
  });

  it('validates fail-closed capabilities and strict turn/conversation views', () => {
    const bounds = {
      textChars: 4000, requestBytes: 16384, answerChars: 12000, answerTokens: 3000,
      historyMessages: 16, inputTokens: 12000, passages: 6, contextRefs: 5, supportingCards: 3, relatedCards: 3,
      turnTimeoutMs: 90000, retrievalTimeoutMs: 3000, turnsPerActorDay: null, turnsPerProfileDay: null,
      payloadRetentionDays: 365, metadataRetentionDays: 365,
    };
    const capabilities = {
      enabled: false, mode: 'OFF', reason: 'POLICY_NOT_APPROVED', termsVersion: null, profileVersion: null,
      features: { history: false, actions: false, context: false, practice: false, images: false, memory: false }, bounds,
    };
    expect(companionCapabilitiesSchema.safeParse(capabilities).success).toBe(true);
    const unified = { ...capabilities, unifiedEnabled: true,
      unifiedConsentProfile: { profileVersion: 'profile', termsVersion: 'terms', disclosure: 'Review' },
      features: { ...capabilities.features, memory: true } };
    expect(companionCapabilitiesSchema.safeParse(unified).success).toBe(true);
    expect(companionCapabilitiesSchema.safeParse({ ...unified, unifiedConsentProfile: undefined }).success).toBe(false);
    expect(companionCapabilitiesSchema.safeParse({ ...unified, unifiedEnabled: false }).success).toBe(false);
    expect(companionCapabilitiesSchema.safeParse({ ...unified, features: { ...unified.features, actions: true } }).success).toBe(false);
    const legacyBounds = { ...bounds, contextRefs: undefined };
    expect(companionCapabilitiesSchema.parse({ ...capabilities, bounds: legacyBounds }).bounds.contextRefs).toBe(5);
    expect(companionCapabilitiesSchema.safeParse({ ...capabilities, features: { ...capabilities.features, history: true } }).success).toBe(true);
    expect(companionCapabilitiesSchema.safeParse({ ...capabilities, features: { ...capabilities.features, actions: true } }).success).toBe(false);
    expect(companionCapabilitiesSchema.safeParse({ ...capabilities, bounds: { ...bounds, turnsPerActorDay: 12, turnsPerProfileDay: 12 } }).success).toBe(false);
    expect(companionCapabilitiesSchema.safeParse({ ...capabilities, bounds: { ...bounds, turnsPerActorDay: 21 } }).success).toBe(false);
    expect(companionCapabilitiesSchema.safeParse({ ...capabilities, developmentPreview: true }).success).toBe(true);
    expect(companionCapabilitiesSchema.safeParse({ ...capabilities,
      contextPolicy: { maxRefs: 3, lanes: { public: false, ownedRoadmap: false, enrolledLesson: false }, policyVersion: 'context-off-v1' },
      practicePolicy: { maxQuestions: 5, modes: ['MCQ', 'SHORT_ANSWER'], generalEnabled: false, contextualEnabled: false, policyVersion: 'practice-off-v1' },
    }).success).toBe(true);
    expect(companionCapabilitiesSchema.safeParse({ ...capabilities,
      contextPolicy: { maxRefs: 4, lanes: { public: false, ownedRoadmap: false, enrolledLesson: false }, policyVersion: 'context-off-v1' },
    }).success).toBe(false);
    expect(companionCapabilitiesSchema.safeParse({ ...capabilities,
      availabilityState: 'INFERENCE_READY', availabilityReason: 'DEVELOPMENT_SESSION_ACTIVE', createAuthorized: false,
    }).success).toBe(true);
    expect(companionCapabilitiesSchema.safeParse({ ...capabilities,
      availabilityState: 'UNLIMITED',
    }).success).toBe(false);
    const roadmapActionBase = {
      requestId: '11111111-1111-4111-8111-111111111111',
      expectedRevision: 2,
      goal: 'Học SQL phân tích dữ liệu',
      operatorConsent: { termsVersion: 'op-terms-v1', profileVersion: 'op-profile-v1', accepted: true },
    };
    expect(createCompanionRoadmapActionRequestSchema.safeParse({
      ...roadmapActionBase,
      selectedSkillRoadmapIds: ['skill.sql', 'skill.postgres'],
      backupConsent: { termsVersion: 'bk-terms-v1', profileVersion: 'bk-profile-v1', accepted: true },
    }).success).toBe(true);
    expect(createCompanionRoadmapActionRequestSchema.safeParse({
      ...roadmapActionBase,
      selectedSkillRoadmapIds: ['skill.sql', 'skill.sql'],
    }).success).toBe(false);
    expect(createCompanionRoadmapActionRequestSchema.safeParse({
      ...roadmapActionBase,
      selectedSkillRoadmapIds: ['s1', 's2', 's3', 's4'],
    }).success).toBe(false);
    const turn = {
      turnId, sequence: 1, status: 'QUEUED', revision: 2, createdAt: '2026-10-24T00:00:00.000Z',
      inputText: 'SQL', truncated: false,
    };
    expect(companionTurnViewSchema.safeParse(turn).success).toBe(true);
    expect(companionTurnViewSchema.safeParse({ ...turn, providerResponse: 'secret' }).success).toBe(false);
    expect(companionConversationViewSchema.safeParse({
      conversationId, revision: 2, status: 'ACTIVE', turns: [turn], nextCursor: null,
    }).success).toBe(true);
    expect(companionConversationViewSchema.safeParse({
      conversationId, revision: 3, status: 'DELETED', turns: [], nextCursor: null, attachmentPurgePending: true,
    }).success).toBe(true);
    expect(companionConversationViewSchema.safeParse({
      conversationId, revision: 2, status: 'ACTIVE', turns: [turn, { ...turn, turnId: conversationId }], nextCursor: null,
    }).success).toBe(false);
  });

  it('strictly bounds the generation handoff and dispatch result', () => {
    const passage = {
      refId: 'f25f948a-c253-4f20-9dde-2c4efbf9695e',
      target: { kind: 'ITEM', itemId: 'sql-basics' }, locator: 'coreIdea:query-basics', text: 'SQL queries retrieve rows.',
      contentHash: 'a'.repeat(64), retrievedAt: '2026-10-24T00:00:00.000Z', sourceIds: ['sql-source'],
      access: 'PUBLIC', providerUseEligible: true,
    };
    const input = {
      approvedProfile: { id: 'companion', version: 'profile-v1' }, query: 'SQL queries', messages: [],
      passages: [passage], retrievalReason: 'MATCH',
    };
    expect(companionGenerationInputSchema.safeParse(input).success).toBe(true);
    expect(companionGenerationInputSchema.safeParse({ ...input, actorId: 'learner-1' }).success).toBe(false);
    expect(companionGenerationInputSchema.safeParse({ ...input, retrievalReason: 'NO_MATCH' }).success).toBe(false);
    expect(companionGenerationResultSchema.safeParse({
      answer: { groundingStatus: 'GROUNDED', blocks: [{ text: 'SQL retrieves rows.', evidence: 'GROUNDED', citationRefs: [passage.refId] }] },
      usage: { inputTokens: 100, outputTokens: 20 }, dispatch: { provider: 'gemini', model: 'flash-lite', state: 'SENT' },
    }).success).toBe(true);
  });

  it('preserves the exact displayed READ candidate set and cursor for the next turn', () => {
    const readView = { version: 1, searchCapability: 'search_owned_roadmaps', queryFingerprint: 'a'.repeat(64),
      candidates: [{ id: conversationId, type: 'MY_ROADMAP', scope: 'OWNED', title: 'Backend', status: 'ACTIVE',
        revisionOrFingerprint: 4, matchedItems: [{ itemRef: { kind: 'ITEM', id: 'item.docker' }, title: 'Docker', matchBasis: 'TITLE' }] }],
      nextCursor: 'opaque-next-page', complete: false };
    const input = { approvedProfile: { id: 'companion', version: 'profile-v1' }, query: 'Which roadmap has Docker?', messages: [],
      passages: [], retrievalReason: 'NO_MATCH' as const, readView };

    expect(companionReadViewV1Schema.safeParse(readView).success).toBe(true);
    expect(companionGenerationInputSchema.safeParse(input).success).toBe(true);
    expect(companionAnswerSchema.safeParse({ blocks: [{ text: 'Backend', evidence: 'GENERAL', citationRefs: [] }],
      groundingStatus: 'GENERAL', supportingSources: [], relatedResources: [], readView }).success).toBe(true);
    expect(companionReadViewV1Schema.safeParse({ ...readView, complete: true }).success).toBe(false);
    expect(companionReadViewV1Schema.safeParse({ ...readView, candidates: [{ ...readView.candidates[0], id: 'bad-id' }] }).success).toBe(false);
    expect(companionReadViewV1Schema.safeParse({ ...readView, actorId: 'learner-1' }).success).toBe(false);
  });

  it('WP1: validates CompanionActionDecisionV2 vocabulary and normalization from legacy', () => {
    const chat = { kind: 'CHAT' };
    const read = { kind: 'READ_MY_ROADMAPS', scope: 'ACTIVE' as const };
    const create = { kind: 'PREPARE_CREATE', goal: 'Học React' };
    const clone = { kind: 'PREPARE_CLONE', sourceRef: { kind: 'PUBLIC_ROADMAP' as const, id: 'roadmap.backend' } };
    const append = { kind: 'PREPARE_APPEND', roadmapId: turnId, skillRoadmapId: 'skill.docker' };
    const clarify = { kind: 'CLARIFY', operation: 'APPEND' as const, unresolvedFields: ['roadmapId'], message: 'Bạn muốn thêm vào lộ trình nào?' };
    const unsupported = { kind: 'UNSUPPORTED', attemptedOperation: 'UPDATE' as const, message: 'Chưa hỗ trợ đổi tên.' };

    for (const d of [chat, read, create, clone, append, clarify, unsupported]) {
      expect(companionActionDecisionV2Schema.safeParse(d).success).toBe(true);
      expect(companionActionDecisionSchema.safeParse(d).success).toBe(true);
      expect(normalizeActionDecision(d as any)).toEqual(d);
    }

    // Legacy decisions normalization
    const legacyCreate = { kind: 'PREPARE_ROADMAP', goal: 'Học Java', destination: { kind: 'CREATE' } };
    const legacyAppend = { kind: 'PREPARE_ROADMAP', destination: { kind: 'APPEND', roadmapId: turnId, skillRoadmapId: 'skill.docker' } };
    const legacyClone = { kind: 'PREPARE_ROADMAP', destination: { kind: 'CLONE', sourceRoadmapId: 'roadmap.backend' } };

    expect(companionActionDecisionSchema.safeParse(legacyCreate).success).toBe(true);
    expect(companionActionDecisionSchema.safeParse(legacyAppend).success).toBe(true);
    expect(companionActionDecisionSchema.safeParse(legacyClone).success).toBe(true);

    expect(normalizeActionDecision(legacyCreate as any)).toEqual({ kind: 'PREPARE_CREATE', goal: 'Học Java' });
    expect(normalizeActionDecision(legacyAppend as any)).toEqual({ kind: 'PREPARE_APPEND', roadmapId: turnId, skillRoadmapId: 'skill.docker' });
    expect(normalizeActionDecision(legacyClone as any)).toEqual({ kind: 'PREPARE_CLONE', sourceRef: { kind: 'PUBLIC_ROADMAP', id: 'roadmap.backend' } });

    // Tool args schemas
    expect(companionPrepareRoadmapToolArgsSchema.safeParse({ destination: { kind: 'CLONE', sourceRoadmapId: 'roadmap.backend' } }).success).toBe(true);
    expect(companionClarifyToolArgsSchema.safeParse({ message: 'Lộ trình nào?', operation: 'APPEND' }).success).toBe(true);
    expect(companionUnsupportedToolArgsSchema.safeParse({ attemptedOperation: 'REMOVE', message: 'Không thể xóa.' }).success).toBe(true);
  });

  it('accepts a bounded sequential composition and exposes only its safe progress projection', () => {
    const composition = {
      version: 1,
      id: turnId,
      revision: 2,
      status: 'WAITING_INPUT',
      origin: { conversationId, turnId, conversationRevision: 3 },
      displayedSetFingerprint: 'a'.repeat(64),
      steps: [
        { id: 'read', kind: 'READ', state: 'COMPLETED', observationRefs: [requestId], selectedRefs: [] },
        { id: 'compare', kind: 'CHOOSE', state: 'WAITING_INPUT', dependsOn: 'read', observationRefs: [requestId],
          selectedRefs: [{ kind: 'SKILL_ROADMAP', id: 'skill.backend' }] },
      ],
      budget: { generationSlotsReserved: 2, generationsUsed: 1, countTokensDispatched: 1, generationUnknown: 0,
        readsUsed: 2, toolsUsed: 2, activeUsedMs: 1_500 },
      requestRefs: [{ turnId, requestId, phase: 'DECIDE', dispatchState: 'SENT' }],
      providerUsageRefs: [],
      providerUsageReconciled: false,
      readCallIds: [requestId],
      toolCallIds: [requestId],
      childUsageRefs: [],
    };

    expect(agentCompositionV1Schema.safeParse(composition).success).toBe(true);
    expect(companionCompositionProgressV1Schema.safeParse({
      version: 1, id: turnId, revision: 2, status: 'WAITING_INPUT',
      origin: { conversationId, turnId, conversationRevision: 3 },
      displayedSetFingerprint: 'a'.repeat(64),
      steps: [{ id: 'read', kind: 'READ', state: 'COMPLETED' },
        { id: 'compare', kind: 'CHOOSE', state: 'WAITING_INPUT', dependsOn: 'read' }],
    }).success).toBe(true);
    expect(companionCompositionProgressV1Schema.safeParse({
      version: 1, id: turnId, revision: 2, status: 'WAITING_INPUT',
      origin: { conversationId, turnId, conversationRevision: 3 },
      steps: [{ id: 'read', kind: 'READ', state: 'COMPLETED' }],
      providerRequestId: requestId,
    }).success).toBe(false);
  });

  it('rejects duplicate or forward-dependent composition steps and counters over the parent ceiling', () => {
    const base = {
      version: 1, id: turnId, revision: 1, status: 'RUNNING', origin: { conversationId, turnId, conversationRevision: 2 },
      steps: [{ id: 'read', kind: 'READ', state: 'RUNNING', observationRefs: [], selectedRefs: [] }],
      budget: { generationSlotsReserved: 0, generationsUsed: 0, countTokensDispatched: 0, generationUnknown: 0,
        readsUsed: 0, toolsUsed: 0, activeUsedMs: 0 },
      requestRefs: [], readCallIds: [], toolCallIds: [], childUsageRefs: [],
    };
    expect(agentCompositionV1Schema.safeParse({ ...base, steps: [base.steps[0], base.steps[0]] }).success).toBe(false);
    expect(agentCompositionV1Schema.safeParse({ ...base, budget: { ...base.budget, toolsUsed: 13 } }).success).toBe(false);
    expect(agentCompositionV1Schema.safeParse({ ...base, budget: { ...base.budget, generationsUsed: 1,
      generationSlotsReserved: 0 } }).success).toBe(false);
  });

  it('requires consent and an exact owned destination for composed Operator handoff', () => {
    const base = { action: 'SELECT_COMPOSED_ACTION', requestId, expectedRevision: 2,
      selection: { originTurnId: turnId, expectedTurnRevision: 1, compositionRevision: 2,
        displayedSetFingerprint: 'a'.repeat(64), ref: { kind: 'SKILL_ROADMAP', id: 'skill.backend' } } };
    const consent = { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true } as const;

    expect(selectComposedActionV1Schema.safeParse({ ...base, operation: 'CLONE' }).success).toBe(true);
    expect(selectComposedActionV1Schema.safeParse({ ...base, operation: 'CREATE', operatorConsent: consent }).success).toBe(true);
    expect(selectComposedActionV1Schema.safeParse({ ...base, operation: 'CREATE' }).success).toBe(false);
    expect(selectComposedActionV1Schema.safeParse({ ...base, operation: 'APPEND', operatorConsent: consent,
      destination: { kind: 'APPEND', planId: conversationId, expectedRevision: 4 } }).success).toBe(true);
    expect(selectComposedActionV1Schema.safeParse({ ...base, operation: 'APPEND', operatorConsent: consent }).success).toBe(false);
    expect(selectComposedActionV1Schema.safeParse({ ...base, operation: 'CLONE', selectedRefs: [base.selection.ref] }).success).toBe(false);
  });

  it('WP1/B08: supports up to 24 passages in persisted knowledgeBundle, LOCAL origin, and structured consent disclosure', () => {
    const passages = Array.from({ length: 8 }, (_, idx) => ({
      refId: `00000000-0000-4000-8000-00000000010${idx}`,
      target: { kind: 'ITEM' as const, itemId: `sql-${idx}` },
      locator: `coreIdea:${idx}`,
      text: `SQL concept ${idx}`,
      contentHash: 'a'.repeat(64),
      retrievedAt: '2026-12-05T00:00:00.000Z',
      sourceIds: ['src.sql'],
      access: 'PUBLIC' as const,
      providerUseEligible: true as const,
    }));
    expect(companionKnowledgeBundleSchema.safeParse({
      query: 'SQL',
      passages,
      relatedResources: [],
      retrievalReason: 'MATCH',
    }).success).toBe(true);
    expect(companionTurnViewSchema.safeParse({
      turnId,
      sequence: 1,
      status: 'COMPLETED',
      revision: 1,
      createdAt: '2026-12-05T00:00:00.000Z',
      answerOrigin: 'LOCAL',
    }).success).toBe(true);
    expect(companionCapabilitiesSchema.safeParse({
      enabled: true,
      unifiedEnabled: true,
      unifiedConsentProfile: {
        termsVersion: 'unified-terms-v1',
        profileVersion: 'unified-profile-v1',
        disclosure: 'Primary DeepSeek',
        consentSummary: 'NexEdu AI sử dụng câu hỏi của bạn.',
        disclosureSections: [{
          slot: 'PRIMARY',
          providerId: 'deepseek',
          modelId: 'deepseek-v4.1-flash',
          disclosure: 'Standard',
          region: 'US',
          retention: '30 days',
        }],
      },
      mode: 'READ_ONLY',
      reason: 'READY',
      termsVersion: 't1',
      profileVersion: 'p1',
      features: { history: true, actions: false, context: true, practice: false, images: false, memory: false },
      bounds: {
        textChars: 4000, requestBytes: 16384, answerChars: 12000, answerTokens: 3000,
        historyMessages: 16, inputTokens: 12000, passages: 6, contextRefs: 5,
        supportingCards: 3, relatedCards: 3, turnTimeoutMs: 90000, retrievalTimeoutMs: 3000,
        turnsPerActorDay: null, turnsPerProfileDay: null, payloadRetentionDays: 365, metadataRetentionDays: 365,
      },
    }).success).toBe(true);
  });
});
