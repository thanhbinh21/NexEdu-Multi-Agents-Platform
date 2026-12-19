import { describe, expect, it } from 'vitest';
import * as contracts from '../src/index.js';

const id = '11111111-1111-4111-8111-111111111111';
const otherId = '22222222-2222-4222-8222-222222222222';
const hash = 'a'.repeat(64);
const otherHash = 'b'.repeat(64);
const at = '2026-12-03T01:00:00.000Z';
const expiresAt = '2026-12-03T01:03:00.000Z';
const v1 = { schemaVersion: 1 };
const sourceRef = {
  ...v1, refId: 'item-1', sourceOwner: 'CATALOG', entityId: 'typescript',
  sectionLocator: 'reviewQuestions.0', contentFingerprint: hash,
};
const rights = {
  ...v1, accessScope: 'PUBLIC', exportScope: 'APPROVED', releaseStage: 'QUESTION_ONLY', fetchedAt: at, expiresAt,
};
const question = { prompt: 'What is type narrowing?', choices: ['A type check', 'A cast'] };
const packet = {
  ...v1, packetId: id, packetHash: hash, ownerId: 'learner-1', conversationId: id, turnId: id, runId: id,
  purpose: 'STUDY', goal: 'Study narrowing', goalHash: hash, constraints: [],
  selectionRevision: 1, selectionHash: hash, selectedRefIds: ['item-1'], candidateOrder: ['item-1'],
  passages: [{ sourceRef, rights, question }], ownerState: [], allowedCapabilities: ['STUDY_COACH'], omissions: [],
  policyVersion: 'v1', termsVersion: 'v1', profileVersion: 'v1', consentRevision: 1, createdAt: at, expiresAt,
};
const binding = {
  ...v1, taskId: id, parentRunId: id, conversationId: id, ownerId: 'learner-1', kind: 'KNOWLEDGE_ANALYST',
  revision: 1, parentEpoch: 1, workflowEpoch: 1, writerGeneration: 1, goalHash: hash, inputHash: hash, contextHash: hash,
  sourceRefIds: ['item-1'], purpose: 'ANALYSIS', profileVersion: 'v1', allocationId: id, deadlineAt: expiresAt, expiresAt,
};
const result = {
  ...v1, taskId: id, revision: 1, parentEpoch: 1, workflowEpoch: 1, writerGeneration: 1, goalHash: hash,
  contextHash: hash, disposition: 'COMPLETE', answer: 'Narrowing follows type checks.', sourceRefIds: ['item-1'], limitations: [],
};
const current = {
  taskId: id, childStatus: 'COMPLETED', childCancelled: false,
  ownerId: 'learner-1', parentRunId: id, conversationId: id, parentEpoch: 1, workflowEpoch: 1, writerGeneration: 1,
  revision: 1, contextHash: hash, goalHash: hash, profileVersion: 'v1', purpose: 'ANALYSIS', now: at,
  parentActive: true, rightsValid: true, sourceRefIds: ['item-1'],
};
const command = { ...v1, requestId: id, expectedRevision: 1 };
const configuredBudget = { maxGenerates: 6, maxCorrectiveRounds: 2, maxChildDepth: 1, maxActiveChildren: 1, deadlineMs: 180_000 };

describe('unified AI versioned contracts', () => {
  it('accepts exact study counts from 1 through 20 across start, state, and response budgets', () => {
    const start = { schemaVersion: 2, requestId: id, expectedRevision: 1, goal: 'Study Redis' };
    expect(contracts.aiStudySessionStartV2Schema.safeParse({ ...start, questionCount: 1 }).success).toBe(true);
    expect(contracts.aiStudySessionStartV2Schema.safeParse({ ...start, questionCount: 20 }).success).toBe(true);
    expect(contracts.aiStudySessionStartV2Schema.safeParse({ ...start, questionCount: 0 }).success).toBe(false);
    expect(contracts.aiStudySessionStartV2Schema.safeParse({ ...start, questionCount: 21 }).success).toBe(false);
    const agenda = Array.from({ length: 20 }, (_, index) => ({ index: index + 1, topic: `Concept ${index + 1}`, evidenceMode: 'GENERAL' }));
    const state = { schemaVersion: 2, depth: 'DETAILED', evidenceMode: 'GENERAL', questionTarget: 20,
      currentQuestionIndex: 20, completedQuestionIds: [], currentQuestionAttemptCount: 0, agenda };
    expect(contracts.aiStudyStateV2Schema.safeParse(state).success).toBe(true);
    expect(contracts.aiStudyStateV2Schema.safeParse({ ...state, questionTarget: 21 }).success).toBe(false);
    expect(contracts.aiStudySessionBudgetV1Schema.safeParse({ ...v1, maxGenerates: 24, maxResponses: 20 }).success).toBe(true);
  });

  it('carries the original learner study plan through the Analyst child binding', () => {
    const followUp = { ...binding, followUpChildKind: 'STUDY_COACH', followUpGoal: 'Review Redis',
      studyPlan: { questionTarget: 8, countSource: 'TEXT' } };
    expect(contracts.childTaskBindingV1Schema.safeParse(followUp).success).toBe(true);
    expect(contracts.childTaskBindingV1Schema.safeParse({ ...followUp, studyPlan: { questionTarget: 21, countSource: 'TEXT' } }).success).toBe(false);
  });

  it('resolves only unambiguous study question counts from the learner request', () => {
    expect(contracts.resolveStudyCount('3 câu trắc nghiệm, mỗi lần một câu')).toMatchObject({ questionTarget: 3 });
    expect(contracts.resolveStudyCount('20 questions, one question at a time')).toMatchObject({ questionTarget: 20 });
    expect(contracts.resolveStudyCount('Cho tôi 5 câu ôn tập Redis')).toMatchObject({
      status: 'RESOLVED', questionTarget: 5, countSource: 'TEXT',
    });
    expect(contracts.resolveStudyCount('Quiz me with twenty questions')).toMatchObject({
      status: 'RESOLVED', questionTarget: 20, countSource: 'TEXT',
    });
    expect(contracts.resolveStudyCount('5 chủ đề, mỗi chủ đề 2 câu')).toMatchObject({
      status: 'RESOLVED', questionTarget: 10, countSource: 'TEXT',
    });
    for (const input of ['Redis 7, ôn 10 phút', 'Python 3', 'Ôn tập `5 câu` trong báo cáo đã trích dẫn']) {
      const result = contracts.resolveStudyCount(input);
      expect(result).toMatchObject({ status: 'RESOLVED', countSource: 'DEFAULT' });
      expect(result).not.toHaveProperty('questionTarget');
    }
    expect(contracts.resolveStudyCount('Cho tôi 5 hay 10 câu')).toMatchObject({ status: 'CLARIFY' });
    expect(contracts.resolveStudyCount('5 câu, thôi đổi thành 8 câu')).toMatchObject({
      status: 'RESOLVED', questionTarget: 8, countSource: 'TEXT',
    });
    expect(contracts.resolveStudyCount('Quiz me with 5 or 8 questions')).toMatchObject({ status: 'CLARIFY', candidates: [5, 8] });
    expect(contracts.resolveStudyCount('Stop the practice quiz. Give me 5 or 8 questions.'))
      .toMatchObject({ status: 'CLARIFY', candidates: [5, 8] });
    expect(contracts.parseStudyCountAnswer('8')).toBe(8);
    expect(contracts.parseStudyCountAnswer('8 câu')).toBe(8);
    expect(contracts.parseStudyCountAnswer('Clarification answer for COUNT: 8')).toBeUndefined();
    expect(contracts.resolveStudyCount('Quiz me with 5 or 8 questions', { questionCount: 8 }))
      .toMatchObject({ status: 'RESOLVED', questionTarget: 8, countSource: 'FIELD' });
    expect(contracts.resolveStudyCount('25 câu')).toMatchObject({
      status: 'RESOLVED', questionTarget: 20, limitNotice: expect.any(String),
    });
    expect(contracts.resolveStudyCount('-3 câu')).toMatchObject({
      status: 'RESOLVED', questionTarget: 1, limitNotice: expect.any(String),
    });
    expect(contracts.resolveStudyCount('0 câu')).toMatchObject({
      status: 'RESOLVED', questionTarget: 1, limitNotice: expect.any(String),
    });
    expect(contracts.resolveStudyCount('Ôn nhanh Redis')).toMatchObject({
      status: 'RESOLVED', questionTarget: 5, depth: 'SIMPLE', countSource: 'DEPTH_PRESET',
    });
    expect(contracts.resolveStudyCount('Ôn đầy đủ và chi tiết Redis')).toMatchObject({
      status: 'RESOLVED', questionTarget: 15, depth: 'DETAILED', countSource: 'DEPTH_PRESET',
    });
    expect(contracts.resolveStudyCount('Không muốn làm câu nào nữa')).toMatchObject({ status: 'STOP' });
    expect(contracts.resolveStudyCount('Redis 7', { preferredDepth: 'DETAILED' })).toMatchObject({
      status: 'RESOLVED', questionTarget: 15, countSource: 'PREFERENCE',
    });
    expect(contracts.resolveStudyCount('5 câu', { questionCount: 8 })).toMatchObject({
      status: 'RESOLVED', questionTarget: 8, countSource: 'FIELD',
    });
  });

  it('accepts only bounded source-quoted educational memory candidates on v2 decisions', () => {
    const memoryCandidates = [{ kind: 'SELF_REPORTED_GOAL', topic: 'Backend development', sourceQuote: 'I want to become a backend developer.' }];
    expect(contracts.aiRunDecisionV2Schema.safeParse({
      schemaVersion: 2, kind: 'ANSWER', text: 'Understood.', sourceRefIds: [], memoryCandidates,
    }).success).toBe(true);
    expect(contracts.aiRunDecisionV2Schema.safeParse({
      schemaVersion: 2, kind: 'ANSWER', text: 'Understood.', sourceRefIds: [],
      memoryCandidates: Array.from({ length: 4 }, () => memoryCandidates[0]),
    }).success).toBe(false);
    expect(contracts.aiRunDecisionV2Schema.safeParse({
      schemaVersion: 2, kind: 'ANSWER', text: 'Understood.', sourceRefIds: [],
      memoryCandidates: [{ kind: 'ABILITY_INFERENCE', topic: 'Backend', sourceQuote: 'I want to become a backend developer.' }],
    }).success).toBe(false);
  });

  it('accepts one typed clarification suggestion and persists bounded clarification lineage', () => {
    const clarification = { schemaVersion: 2, kind: 'CLARIFY', question: 'Bạn muốn ôn chủ đề nào?',
      field: 'TOPIC', suggestions: ['Redis'] };
    expect(contracts.aiRunDecisionV2Schema.safeParse(clarification).success).toBe(true);
    expect(contracts.aiRunDecisionV1Schema.safeParse({ schemaVersion: 1, kind: 'CLARIFY', question: 'Bạn muốn ôn chủ đề nào?' }).success).toBe(true);
    expect(contracts.aiRunDecisionV2Schema.safeParse({ ...clarification, suggestions: ['Redis', 'Memcached'] }).success).toBe(false);
    expect(contracts.aiRunDecisionV2Schema.safeParse({ ...clarification, field: 'OWNER_ID' }).success).toBe(false);

    const pendingClarification = { rootTurnId: id, questionTurnId: id, revision: 1, field: 'TOPIC', round: 1,
      resolvedFields: [], answerTurnIds: [], selectionEpoch: 1, contextHash: hash, options: [], optionsHash: hash,
      status: 'OPEN', expiresAt };
    const state = { schemaVersion: 1, workingRevision: 1, selectionEpoch: 1, explicitConstraints: [], orderedObservedRefs: [],
      sourceTurnIds: [], preferenceRefs: [], pendingClarification };
    expect(contracts.aiConversationWorkingStateV1Schema.safeParse(state).success).toBe(true);
    expect(contracts.aiConversationWorkingStateV1Schema.safeParse({ ...state,
      pendingClarification: { ...pendingClarification, round: 3 },
    }).success).toBe(false);
  });

  it('accepts only a catalog Skill identity for a prepared append suggestion', () => {
    expect(contracts.aiRunDecisionV1Schema.safeParse({ ...v1, kind: 'PREPARE', intent: {
      kind: 'APPEND_SKILL', skillRoadmapId: 'skill.postgresql', summary: 'Add PostgreSQL',
    } }).success).toBe(true);
    expect(contracts.aiRunDecisionV1Schema.safeParse({ ...v1, kind: 'PREPARE', intent: {
      kind: 'APPEND_SKILL', skillRoadmapId: '__proto__', summary: 'Add PostgreSQL',
    } }).success).toBe(false);
  });

  it('validates selected and ordered context refs against authorized passages', () => {
    expect(contracts).toHaveProperty('aiContextPacketV1Schema');
    const schema = contracts.aiContextPacketV1Schema;
    expect(schema.safeParse(packet).success).toBe(true);
    expect(schema.safeParse({ ...packet, selectedRefIds: ['invented'] }).success).toBe(false);
    expect(schema.safeParse({ ...packet, candidateOrder: ['item-1', 'item-1'] }).success).toBe(false);
    expect(schema.safeParse({ ...packet, selectionHash: undefined }).success).toBe(false);
    expect(schema.safeParse({ ...packet, expiresAt: '2026-12-03T01:04:00.000Z' }).success).toBe(false);
  });

  it('allows a question-only owner projection without solution fields', () => {
    expect(contracts).toHaveProperty('aiContextPacketV1Schema');
    const schema = contracts.aiContextPacketV1Schema;
    for (const passage of [
      { sourceRef, rights, question: { ...question, correctOption: 0 } },
      { sourceRef, rights, question: { ...question, explanation: 'private' } },
      { sourceRef, rights, text: 'Answer key', question },
      { sourceRef, rights, text: 'Answer key' },
    ]) {
      expect(schema.safeParse({ ...packet, passages: [passage] }).success).toBe(false);
    }
  });

  it('validates Catalog locators against their ordinary, question and revealed projections', () => {
    const schema = contracts.aiContextPassageV1Schema;
    const ordinary = { sourceRef, rights: { ...rights, releaseStage: 'CONTENT' }, text: 'Type narrowing.' };
    for (const sectionLocator of [
      'item.summary', 'item.scope', 'coreIdea:discriminated-unions', 'example:0', 'public_roadmap.summary', 'skill_roadmap.summary',
    ]) {
      expect(schema.safeParse({ ...ordinary, sourceRef: { ...sourceRef, sectionLocator } }).success).toBe(true);
    }
    for (const sectionLocator of [
      'reviewQuestions.0', 'reviewQuestions.0.answer', 'reviewQuestions.0.explanation', 'reviewQuestions.0.correctOption', 'public_roadmap.scope',
    ]) {
      expect(schema.safeParse({ ...ordinary, sourceRef: { ...sourceRef, sectionLocator } }).success).toBe(false);
    }
    expect(schema.safeParse({ ...ordinary, sourceRef: { ...sourceRef, sectionLocator: 'reviewQuestions.0.explanation' },
      rights: { ...rights, releaseStage: 'RELEASED' } }).success).toBe(true);
    expect(schema.safeParse({ ...ordinary, sourceRef: { ...sourceRef, sectionLocator: 'reviewQuestions.0.correctOption' },
      rights: { ...rights, releaseStage: 'RELEASED' } }).success).toBe(false);
  });

  it('validates scoped learner commands without granting client control of authority', () => {
    expect(contracts).toHaveProperty('aiStudySessionStartV1Schema');
    const { aiStudySessionStartV1Schema, aiStudySessionResponseV1Schema } = contracts;
    const start = { ...command, goal: 'Practice a concept', sourceRefs: [{ kind: 'ITEM', id: 'typescript' }] };
    expect(aiStudySessionStartV1Schema.safeParse(start).success).toBe(true);
    expect(aiStudySessionResponseV1Schema.safeParse({ ...command, response: 'An answer' }).success).toBe(true);
    for (const patch of [
      { ownerId: 'learner-2' }, { provider: 'private' }, { budget: { maxGenerates: 100 } },
      { payloadHash: hash }, { hiddenState: { correctOption: 1 } }, { profileVersion: 'client-selected' }, { expectedRevision: 0 },
    ]) {
      expect(aiStudySessionStartV1Schema.safeParse({ ...start, ...patch }).success).toBe(false);
      expect(aiStudySessionResponseV1Schema.safeParse({ ...command, response: 'Answer', ...patch }).success).toBe(false);
    }
  });

  it('accepts a child result only under the current parent scope, epochs and rights', () => {
    expect(contracts).toHaveProperty('validateChildResult');
    const validate = contracts.validateChildResult;
    expect(validate(binding, result, current)).toBe('ACCEPT');
    for (const patch of [{ ownerId: 'learner-2' }, { conversationId: otherId }, { rightsValid: false }, { sourceRefIds: [] }]) {
      expect(validate(binding, result, { ...current, ...patch })).toBe('FORBIDDEN');
    }
    for (const patch of [{ parentEpoch: 2 }, { workflowEpoch: 2 }, { writerGeneration: 2 },
      { contextHash: otherHash }, { goalHash: otherHash }, { now: expiresAt }, { parentActive: false }]) {
      expect(validate(binding, result, { ...current, ...patch })).toBe('STALE');
    }
    for (const patch of [{ taskId: otherId }, { contextHash: otherHash }, { workflowEpoch: 2 }, { answer: ' ' },
      { sourceRefIds: ['invented'] }, { reasoning: 'private' }, { confirmation: true }]) {
      expect(validate(binding, { ...result, ...patch }, current)).toBe('INVALID');
    }
    expect(validate({ ...binding, kind: 'GRADER' }, result, current)).toBe('INVALID');
  });

  it('fences a sibling, a cancelled child, and an incomplete child under the same active parent', () => {
    const validate = contracts.validateChildResult;
    expect(validate(binding, result, { ...current, taskId: otherId })).toBe('FORBIDDEN');
    expect(validate(binding, result, { ...current, childStatus: 'CANCELLED' })).toBe('STALE');
    expect(validate(binding, result, { ...current, childStatus: 'RUNNING' })).toBe('STALE');
    expect(validate(binding, result, { ...current, childCancelled: true })).toBe('STALE');
  });

  it('accepts only bounded run and study budgets', () => {
    expect(contracts).toHaveProperty('aiUnifiedRunBudgetV1Schema');
    const { aiUnifiedRunBudgetV1Schema, aiStudySessionBudgetV1Schema } = contracts;
    expect(aiUnifiedRunBudgetV1Schema.safeParse({ ...v1, ...configuredBudget }).success).toBe(true);
    expect(aiUnifiedRunBudgetV1Schema.safeParse({ ...v1, ...configuredBudget, deadlineMs: 300_000 }).success).toBe(true);
    expect(aiUnifiedRunBudgetV1Schema.safeParse({ ...v1, ...configuredBudget, deadlineMs: 600_000 }).success).toBe(true);
    for (const patch of [{ maxGenerates: 7 }, { maxCorrectiveRounds: 3 }, { maxChildDepth: 2 },
      { maxActiveChildren: 2 }, { deadlineMs: 600_001 }]) {
      expect(aiUnifiedRunBudgetV1Schema.safeParse({ ...v1, ...configuredBudget, ...patch }).success).toBe(false);
    }
    expect(aiStudySessionBudgetV1Schema.safeParse({ ...v1, maxGenerates: 24, maxResponses: 20 }).success).toBe(true);
    expect(aiStudySessionBudgetV1Schema.safeParse({ ...v1, maxGenerates: 25, maxResponses: 20 }).success).toBe(false);
    expect(aiStudySessionBudgetV1Schema.safeParse({ ...v1, maxGenerates: 24, maxResponses: 21 }).success).toBe(false);
  });

  it('allows a bounded decision and rejects model-authored tool or actor authority', () => {
    expect(contracts).toHaveProperty('aiRunDecisionV1Schema');
    const schema = contracts.aiRunDecisionV1Schema;
    expect(schema.safeParse({ ...v1, kind: 'ANSWER', text: 'Learner-facing answer.', sourceRefIds: [] }).success).toBe(true);
    expect(schema.safeParse({ ...v1, kind: 'ANSWER', text: '   ', sourceRefIds: [] }).success).toBe(false);
    expect(schema.safeParse({ ...v1, kind: 'DELEGATE', childKind: 'KNOWLEDGE_ANALYST', goal: 'Compare examples', ownerId: id }).success).toBe(false);
    expect(schema.safeParse({ ...v1, kind: 'READ', calls: [{ name: 'sql', args: {} }] }).success).toBe(false);
    expect(schema.safeParse({ ...v1, kind: 'PREPARE', intent: { kind: 'ROADMAP', commandId: id } }).success).toBe(false);
    for (const operation of ['ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER']) {
      expect(schema.safeParse({ ...v1, kind: 'PREPARE', intent: { kind: 'ROADMAP_ITEM_ACTION', operation,
        summary: 'Add a Docker placement' } }).success).toBe(true);
      expect(schema.safeParse({ ...v1, kind: 'PREPARE', intent: { kind: 'ROADMAP_ITEM_ACTION', operation,
        summary: 'Add a Docker placement', planId: id, expectedRevision: 3 } }).success).toBe(false);
    }
    expect(schema.safeParse({ ...v1, kind: 'PREPARE', intent: { kind: 'ROADMAP_ITEM_ACTION', operation: 'DELETE_ROADMAP',
      summary: 'Delete roadmap' } }).success).toBe(false);
  });

  it('accepts an owner-bound item-edit action only with the exact roadmap revision', () => {
    expect(contracts.companionActionDecisionV2Schema.safeParse({ kind: 'PREPARE_ITEM_EDIT', operation: 'ITEM_REMOVE',
      summary: 'Remove the completed placement', target: { kind: 'MY_ROADMAP', planId: id, expectedRevision: 4 } }).success).toBe(true);
    for (const target of [
      { kind: 'MY_ROADMAP', planId: otherId, expectedRevision: 0 },
      { kind: 'PUBLIC_ROADMAP', planId: id, expectedRevision: 4 },
      { kind: 'MY_ROADMAP', planId: id, expectedRevision: 4, ownerId: 'another-learner' },
    ]) {
      expect(contracts.companionActionDecisionV2Schema.safeParse({ kind: 'PREPARE_ITEM_EDIT', operation: 'ITEM_REMOVE',
        summary: 'Remove the completed placement', target }).success).toBe(false);
    }
  });

  it('withholds explanations before reveal and payloads after expiry', () => {
    expect(contracts).toHaveProperty('aiStudySessionViewV1Schema');
    const schema = contracts.aiStudySessionViewV1Schema;
    const view = { ...v1, id, conversationId: id, revision: 1, status: 'ACTIVE', stage: 'QUESTION', goal: 'Study', createdAt: at, expiresAt };
    expect(schema.safeParse(view).success).toBe(true);
    expect(schema.safeParse({ ...view, explanation: 'Secret' }).success).toBe(false);
    expect(schema.safeParse({ ...view, stage: 'REVEALED', explanation: 'Source example' }).success).toBe(true);
    expect(schema.safeParse({ ...view, status: 'EXPIRED' }).success).toBe(false);
  });

  it('prevents withheld artifacts from serializing content and learner preferences from bypassing confirmation', () => {
    expect(contracts).toHaveProperty('aiUnifiedArtifactViewV1Schema');
    const artifact = { ...v1, id, conversationId: id, revision: 1, kind: 'KNOWLEDGE_ANALYSIS', createdAt: at, expiresAt };
    expect(contracts.aiUnifiedArtifactViewV1Schema.safeParse({ ...artifact, status: 'REVOKED' }).success).toBe(true);
    expect(contracts.aiUnifiedArtifactViewV1Schema.safeParse({ ...artifact, status: 'REVOKED', body: 'Private' }).success).toBe(false);
    expect(contracts.aiLearnerPreferenceConfirmV1Schema.safeParse({ ...command, preference: { kind: 'STYLE', value: 'BRIEF' }, confirmed: true }).success).toBe(true);
    expect(contracts.aiLearnerPreferenceConfirmV1Schema.safeParse({ ...command, preference: { kind: 'STYLE', value: 'BRIEF' }, confirmed: false }).success).toBe(false);
    expect(contracts.aiLearnerPreferenceConfirmV1Schema.safeParse({ ...command, preference: { kind: 'INFERRED_MASTERY', value: 'EXPERT' }, confirmed: true }).success).toBe(false);
  });

  it('WP2: validates 9-field AI Profile V2 batch save and view contracts', () => {
    expect(contracts.aiProfileBatchSaveV2Schema.safeParse({
      schemaVersion: 2,
      requestId: id,
      confirmed: true,
      updates: [
        { key: 'GOAL', expectedRevision: 0, operation: 'SET', value: 'Học Backend' },
        { key: 'INTERESTS', expectedRevision: 0, operation: 'SET', value: ['PostgreSQL', 'Docker'] },
        { key: 'STUDY_DEPTH', expectedRevision: 0, operation: 'SET', value: 'DETAILED' },
      ],
    }).success).toBe(true);
    expect(contracts.aiProfileBatchSaveV2Schema.safeParse({
      schemaVersion: 2,
      requestId: id,
      confirmed: true,
      updates: [{ key: 'GOAL', expectedRevision: 1, operation: 'FORGET', value: 'x' }],
    }).success).toBe(false);
    expect(contracts.aiProfileBatchSaveV2Schema.safeParse({
      schemaVersion: 2,
      requestId: id,
      confirmed: true,
      updates: [
        { key: 'GOAL', expectedRevision: 0, operation: 'SET', value: 'A' },
        { key: 'GOAL', expectedRevision: 0, operation: 'SET', value: 'B' },
      ],
    }).success).toBe(false);
  });

  it('validates combined KNOWLEDGE_ANALYST -> STUDY_COACH delegation and turn agent activity projection', () => {
    expect(contracts.aiRunDecisionV2Schema.safeParse({
      schemaVersion: 2,
      kind: 'DELEGATE',
      childKind: 'KNOWLEDGE_ANALYST',
      goal: 'Phân tích chuyên sâu SQL JOIN',
      followUpChildKind: 'STUDY_COACH',
      followUpGoal: 'Ôn tập SQL JOIN dựa trên kết quả phân tích',
    }).success).toBe(true);
    expect(contracts.aiRunDecisionV2Schema.safeParse({
      schemaVersion: 2,
      kind: 'DELEGATE',
      childKind: 'STUDY_COACH',
      goal: 'Ôn tập SQL JOIN',
      followUpChildKind: 'STUDY_COACH',
    }).success).toBe(false);
    expect(contracts.aiRunDecisionV2Schema.safeParse({
      schemaVersion: 2,
      kind: 'DELEGATE',
      childKind: 'KNOWLEDGE_ANALYST',
      goal: 'Phân tích chuyên sâu',
      followUpGoal: 'Không có followUpChildKind',
    }).success).toBe(false);

    expect(contracts.aiTurnAgentActivitySchema.safeParse({
      overallStatus: 'HANDING_OFF',
      agents: [
        {
          taskId: id,
          kind: 'KNOWLEDGE_ANALYST',
          status: 'COMPLETED',
          goal: 'Phân tích SQL JOIN',
          artifactId: otherId,
          artifactTitle: 'Phân tích SQL JOIN',
          artifactSummary: 'Tóm tắt các loại JOIN',
          startedAt: at,
          updatedAt: expiresAt,
          completedAt: expiresAt,
        },
        {
          taskId: otherId,
          kind: 'STUDY_COACH',
          status: 'ACTIVE',
          goal: 'Ôn tập SQL JOIN',
          sessionId: id,
          sessionStage: 'QUESTION',
          handoffFromTaskId: id,
          startedAt: expiresAt,
          updatedAt: expiresAt,
        },
      ],
    }).success).toBe(true);
  });

  it('validates optional criterionAssessment on DELEGATE and criterionVerification on child results and AVAILABLE artifacts', () => {
    const criterionAssessment = {
      options: [
        { id: 'pg-16', productId: 'postgresql', release: '16' },
        { id: 'pg-17', productId: 'postgresql', release: '17' },
      ],
      criteria: [
        { id: 'c1', text: 'Native JSON_TABLE support', applicability: { productId: 'postgresql', topic: 'json' } },
      ],
    };
    expect(contracts.aiRunDecisionV2Schema.safeParse({
      schemaVersion: 2,
      kind: 'DELEGATE',
      childKind: 'KNOWLEDGE_ANALYST',
      goal: 'So sánh PostgreSQL 16 và 17 cho JSON_TABLE',
      criterionAssessment,
    }).success).toBe(true);

    expect(contracts.aiRunDecisionV2Schema.safeParse({
      schemaVersion: 2,
      kind: 'DELEGATE',
      childKind: 'STUDY_COACH',
      goal: 'Quiz',
      criterionAssessment,
    }).success).toBe(false);

    expect(contracts.aiRunDecisionV2Schema.safeParse({
      schemaVersion: 2,
      kind: 'DELEGATE',
      childKind: 'KNOWLEDGE_ANALYST',
      goal: 'Invalid single option',
      criterionAssessment: { ...criterionAssessment, options: [criterionAssessment.options[0]] },
    }).success).toBe(false);

    const criterionVerification = {
      methodVersion: 'criterion-evidence-v2' as const,
      packetHash: hash,
      assessmentHash: otherHash,
      asOf: at,
      draftTopOptionId: 'pg-17',
      options: criterionAssessment.options,
      criteria: criterionAssessment.criteria,
      evidence: [
        {
          id: 'ev-1',
          url: 'https://www.postgresql.org/docs/17/release-17.html',
          publisherKey: 'postgresql-docs',
          productId: 'postgresql',
          release: '17',
          metadataBasis: 'PINNED_URL' as const,
        },
      ],
      cells: [
        {
          optionId: 'pg-16',
          criterionId: 'c1',
          rawVerdict: 'INSUFFICIENT' as const,
          effectiveVerdict: 'INSUFFICIENT' as const,
          anchors: [],
          reasonSummaries: ['Chưa có trích đoạn xác thực cho phương án này.'],
        },
        {
          optionId: 'pg-17',
          criterionId: 'c1',
          rawVerdict: 'SUPPORTED' as const,
          effectiveVerdict: 'SUPPORTED' as const,
          anchors: [
            {
              evidenceId: 'ev-1',
              quote: 'PostgreSQL 17 supports JSON_TABLE.',
              relation: 'SUPPORTS' as const,
              valid: true,
              resolvedSpan: { start: 0, end: 34 },
              checks: [{ guard: 'P_id' as const, status: 'PASS' as const }],
            },
          ],
          reasonSummaries: [],
        },
      ],
      decision: {
        type: 'RECOMMEND' as const,
        optionId: 'pg-17',
        reason: 'KEEP' as const,
        summary: 'Đề xuất pg-17 vì đáp ứng các tiêu chí bắt buộc qua kiểm chứng cấu trúc.',
      },
      structuralNotice: 'Kiểm chứng cấu trúc xác minh trích dẫn, quyền xuất nguồn và phạm vi metadata.',
    };

    expect(contracts.aiUnifiedArtifactViewV1Schema.safeParse({
      ...v1, id, conversationId: id, revision: 1, kind: 'KNOWLEDGE_ANALYSIS', status: 'AVAILABLE',
      createdAt: at, expiresAt, resultHash: hash, title: 'So sánh PG16 vs PG17', summary: 'Tóm tắt',
      body: 'Chi tiết', sources: [], limitations: [], criterionVerification,
    }).success).toBe(true);

    expect(contracts.aiUnifiedArtifactViewV1Schema.safeParse({
      ...v1, id, conversationId: id, revision: 1, kind: 'KNOWLEDGE_ANALYSIS', status: 'REVOKED',
      createdAt: at, expiresAt, criterionVerification,
    }).success).toBe(false);
  });

  it('supports optional Unified brief and optionLabels on DELEGATE and childTaskBindingV1 without altering scientific schemas', () => {
    const criterionAssessment = {
      options: [
        { id: 'opt-use-state', productId: 'react' },
        { id: 'opt-use-reducer', productId: 'react' },
      ],
      criteria: [
        { id: 'c1', text: 'Triggers UI re-render on state update' },
      ],
    };

    expect(contracts.aiRunDecisionV2Schema.safeParse({
      schemaVersion: 2,
      kind: 'DELEGATE',
      childKind: 'KNOWLEDGE_ANALYST',
      goal: 'So sánh useState và useReducer cho form phức tạp',
      optionLabels: { 'opt-use-state': 'useState', 'opt-use-reducer': 'useReducer' },
      analysisBrief: {
        preferences: ['Ưu tiên code dễ bảo trì nếu hiệu năng tương đương'],
        focusNotes: ['Giải thích khác biệt re-render và ví dụ form'],
      },
      criterionAssessment,
    }).success).toBe(true);

    expect(contracts.aiRunDecisionV2Schema.safeParse({
      schemaVersion: 2,
      kind: 'DELEGATE',
      childKind: 'STUDY_COACH',
      goal: 'Ôn tập React',
      optionLabels: { 'opt-use-state': 'useState' },
    }).success).toBe(false);

    expect(contracts.aiRunDecisionV2Schema.safeParse({
      schemaVersion: 2,
      kind: 'DELEGATE',
      childKind: 'KNOWLEDGE_ANALYST',
      goal: 'Quá nhiều nhãn',
      optionLabels: { a: '1', b: '2', c: '3', d: '4' },
    }).success).toBe(false);

    expect(contracts.childTaskBindingV1Schema.safeParse({
      ...v1,
      taskId: id,
      revision: 1,
      parentEpoch: 1,
      workflowEpoch: 1,
      writerGeneration: 1,
      goalHash: hash,
      contextHash: otherHash,
      inputHash: hash,
      parentRunId: id,
      conversationId: otherId,
      ownerId: 'learner-1',
      kind: 'KNOWLEDGE_ANALYST',
      purpose: 'ANALYSIS',
      profileVersion: 'processing-v1.' + 'a'.repeat(32),
      allocationId: id,
      sourceRefIds: [],
      deadlineAt: at,
      expiresAt,
      goal: 'So sánh useState và useReducer',
      analysisOutputSchemaRef: 'ai.analysis.result.v3',
      optionLabels: { 'opt-use-state': 'useState', 'opt-use-reducer': 'useReducer' },
      analysisBrief: {
        preferences: ['Ưu tiên dễ bảo trì'],
        focusNotes: ['Kèm ví dụ'],
      },
    }).success).toBe(true);

    const recommendation = {
      optionIds: ['opt-use-reducer'],
      summary: 'Nên dùng useReducer cho form nhiều trường phụ thuộc nhau.',
      conditions: [{ text: 'Kiểm tra lại khi nâng cấp React.', optionId: 'opt-use-reducer', criterionId: 'c1' }],
      sourceRefIds: [id],
    };
    const optionLabels = { 'opt-use-state': 'useState', 'opt-use-reducer': 'useReducer' };

    expect(contracts.aiUnifiedArtifactViewV1Schema.safeParse({
      ...v1, id, conversationId: id, revision: 1, kind: 'KNOWLEDGE_ANALYSIS', status: 'AVAILABLE',
      createdAt: at, expiresAt, resultHash: hash, title: 'React Hooks', summary: recommendation.summary,
      body: 'Chi tiết phân tích', sources: [], limitations: [], recommendation, optionLabels,
    }).success).toBe(true);

    expect(contracts.aiUnifiedArtifactViewV1Schema.safeParse({
      ...v1, id, conversationId: id, revision: 1, kind: 'KNOWLEDGE_ANALYSIS', status: 'UNAVAILABLE',
      createdAt: at, expiresAt, recommendation, optionLabels,
    }).success).toBe(false);
  });
});

describe('unified workspace conversation activity', () => {
  it('accepts opt-in activity projections while keeping existing history refs valid', () => {
    expect(contracts.aiUnifiedListQueryV1Schema.safeParse({ ...v1, kind: 'CONVERSATION', includeActivity: true }).success).toBe(true);
    const conversation = {
      ...v1, id, conversationId: id, revision: 1, kind: 'CONVERSATION', status: 'ACTIVE',
      createdAt: at, activityAt: at, title: 'Hội thoại', allowedActions: ['OPEN'],
      openTarget: { kind: 'CONVERSATION', conversationId: id },
    };
    expect(contracts.aiUnifiedHistoryRefV1Schema.safeParse(conversation).success).toBe(true);
    expect(contracts.aiUnifiedHistoryRefV1Schema.safeParse({
      ...conversation, activity: { schemaVersion: 1, state: 'RUNNING', activeCount: 2, observedAt: at },
    }).success).toBe(true);
    expect(contracts.aiUnifiedHistoryRefV1Schema.safeParse({
      ...conversation, activity: { schemaVersion: 1, state: 'RUNNING', activeCount: -1, observedAt: at },
    }).success).toBe(false);
  });
});
