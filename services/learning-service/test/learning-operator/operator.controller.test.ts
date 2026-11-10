import { describe, expect, it } from 'vitest';
import { operatorTaskView } from '../../src/agent-owner/learning-operator/operator.controller.js';
import { maskOperatorGoal } from '../../src/agent-owner/learning-operator/operator-task.service.js';

describe('Operator API private projection', () => {
  it('exposes bounded fixture tool evidence only when the server explicitly authorizes its projection', () => {
    const task: any = { id: 'fixture', taskRevision: 1, kind: 'GOAL_TO_SKILLS', status: 'WAITING_INPUT', executionMode: 'OPERATOR',
      checkpoint: { question: 'SQL or Python?', observations: [{ name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 },
        observation: { status: 'data', data: { results: [{ roadmapId: 'roadmap.sql', title: 'SQL', rawSecret: 'never-export' }] }, sourceRefs: ['ROADMAP:roadmap.sql'] } }] },
      reservedUsdMicros: 0n, actualUsdMicros: 0n, decisionCount: 1, toolCount: 1 };
    expect(operatorTaskView(task)).not.toHaveProperty('evaluationEvidence');
    const view = operatorTaskView(task, undefined, undefined, true);
    expect(view.evaluationEvidence?.toolCalls[0]).toMatchObject({ name: 'search_skills', args: { query: 'SQL' }, observation: { status: 'data' } });
    expect(JSON.stringify(view.evaluationEvidence)).not.toContain('never-export');
  });

  it('masks email, phone, and credential strings before task storage or provider input', () => {
    expect(maskOperatorGoal('Contact learner@example.com at +1 (415) 555-0100; api_key=sk-secret-value-123456'))
      .toBe('Contact [email] at [phone]; [credential]');
    expect(maskOperatorGoal('gsk_fixtureTOKENabcdefghijk123456 AIzaFixtureTOKENabcdefghijk123456')).toBe('[token] [token]');
    expect(maskOperatorGoal('line one\nline two\u0000')).toBe('line one\nline two');
  });
  it('projects durable transcript messages in order and masks their content', () => {
    const task: any = { id: 'transcript-task', taskRevision: 4, kind: 'GOAL_TO_SKILLS', status: 'WAITING_INPUT', executionMode: 'OPERATOR',
      acceptedAt: new Date('2026-10-23T00:00:00.000Z'), payload: { goal: 'I want to learn Java', messages: [
        { id: 'm1', role: 'assistant', text: 'Java or Python?', createdAt: '2026-10-23T00:01:00.000Z' },
        { id: 'm2', role: 'user', text: 'Java; learner@example.com', createdAt: '2026-10-23T00:02:00.000Z' },
      ] }, checkpoint: { question: 'Java or Python?', secret: 'not projected' },
      reservedUsdMicros: 0n, actualUsdMicros: 0n, decisionCount: 2, toolCount: 1 };

    const messages = operatorTaskView(task).messages;
    expect(messages?.map(({ role, text }) => ({ role, text }))).toEqual([
      { role: 'user', text: 'I want to learn Java' },
      { role: 'assistant', text: 'Java or Python?' },
      { role: 'user', text: 'Java; [email]' },
    ]);
    expect(messages?.[1]?.id).toBe('m1');
    expect(JSON.stringify(messages)).not.toContain('not projected');
  });
  it('masks legacy task text in every client-visible transcript field', () => {
    const task: any = { id: 'legacy-task', taskRevision: 2, kind: 'GOAL_TO_SKILLS', status: 'WAITING_INPUT', executionMode: 'OPERATOR',
      acceptedAt: new Date('2026-10-23T00:00:00.000Z'), payload: { goal: 'Learn SQL; learner@example.com' },
      checkpoint: { question: 'Use learner@example.com?', conversation: [{ question: 'Email learner@example.com?', answer: 'Call +1 (415) 555-0100' }] },
      reservedUsdMicros: 0n, actualUsdMicros: 0n, decisionCount: 1, toolCount: 0 };

    const view = operatorTaskView(task);

    expect(view.reviewedGoal).toBe('Learn SQL; [email]');
    expect(view.question).toBe('Use [email]?');
    expect(view.conversation).toEqual([{ question: 'Email [email]?', answer: 'Call [phone]' }]);
    expect(view.messages?.map(({ text }) => text)).toEqual(['Learn SQL; [email]', 'Email [email]?', 'Call [phone]', 'Use [email]?']);
  });
  it('serializes money, returns only review data, and excludes private execution state', () => {
    const task: any = { id: 'task', taskRevision: 2, kind: 'GOAL_TO_SKILLS', status: 'WAITING_CONFIRMATION', executionMode: 'OPERATOR',
      payload: { goal: 'Synthetic reviewed goal' }, checkpoint: { question: 'Select a Skill', context: { token: 'secret' } },
      controls: { internal: true }, reservedUsdMicros: 500n, actualUsdMicros: 2n, decisionCount: 3, toolCount: 2 };
    const op: any = { id: 'operation', proposalRevision: 2, status: 'DRAFT', recipeHash: 'recipe', effectiveHash: 'effect',
      projection: { title: 'Reviewed plan', revision: 1, document: { planNote: '', groups: [], placements: [], relations: [], branches: [], choiceSets: [], privateItems: [] },
        learningState: { notes: { private: 'secret' } }, reviewedStateHash: 'a'.repeat(64) }, payload: { commandId: 'internal' }, grantFence: 5 };
    const view = operatorTaskView(task, op);
    const serialized = JSON.stringify(view);
    expect(serialized).toContain('Reviewed plan');
    expect(serialized).not.toMatch(/secret|grantFence|commandId|controls|reviewedStateHash|learningState/);
    expect(view.reviewedGoal).toBe('Synthetic reviewed goal');
    expect(view.budget.reservedUsdMicros).toBe('500');
    expect(view.executionMode).toBe('OPERATOR');
    expect(view.proposal?.revision).toBe(2);
    expect(view.proposal?.planRevision).toBe(1);
  });

  it('exposes archive impact summaries without the reviewed snapshot fingerprint', () => {
    const task: any = { id: 'archive-task', taskRevision: 1, kind: 'ARCHIVE_CREATED_PLAN', status: 'WAITING_CONFIRMATION', executionMode: 'DETERMINISTIC',
      payload: { sourceTaskId: '00000000-0000-4000-8000-000000000001' }, reservedUsdMicros: 0n, actualUsdMicros: 0n, decisionCount: 0, toolCount: 0 };
    const op: any = { id: 'archive-op', proposalRevision: 1, status: 'DRAFT', recipeHash: 'recipe', effectiveHash: 'effect', payload: {},
      projection: { planId: '00000000-0000-4000-8000-000000000002', title: 'Archived plan', revision: 3, status: 'ARCHIVED',
        reviewedStateHash: 'b'.repeat(64), changesSinceCreate: { documentChanged: true, localStateChanged: false, learningProgressChanged: true, titleChanged: false } } };
    const view = operatorTaskView(task, op);
    expect(view.proposal?.archive).toEqual({ sourceTaskId: task.payload.sourceTaskId, planId: op.projection.planId, title: 'Archived plan', revision: 3,
      status: 'ARCHIVED', changesSinceCreate: op.projection.changesSinceCreate });
    expect(JSON.stringify(view)).not.toContain(op.projection.reviewedStateHash);
  });
});
