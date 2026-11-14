import { describe, expect, it, vi } from 'vitest';
import { personalPlacementId } from '@lms/types';
import { runOperatorDialogue } from '../../src/qualification/operator-dialogue.js';

const taskId = '11111111-1111-4111-8111-111111111111';
const manifest: any = { limits: { maxOperatorCalls: 6, maxOperatorTools: 8 }, operatorDialogue: { replies: [{ requestId: 'reply-1', answer: 'PostgreSQL beginner' }] } };
const proposal = { operationId: '22222222-2222-4222-8222-222222222222', revision: 1, operationStatus: 'DRAFT',
  recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), skillRoadmapIds: ['skill.sql'], document: {
    planNote: '', groups: [{ id: 'g', title: 'SQL', order: 0 }], placements: [{ id: personalPlacementId({ kind: 'CANONICAL', itemId: 'item.sql' }), ref: { kind: 'CANONICAL', itemId: 'item.sql' },
      groupId: 'g', order: 0, importance: 'REQUIRED', context: '' }], relations: [], branches: [], choiceSets: [], privateItems: [] } };
const view = (status: string, decisions: number, revision: number, extra = {}) => ({ taskId, kind: 'GOAL_TO_SKILLS', status,
  revision, counters: { decisions, tools: decisions }, ...extra });

describe('bounded Operator dialogue (synthetic boundaries)', () => {
  it('keeps one task through settled clarification, explicit reply and a persisted native proposal', async () => {
    const readTask = vi.fn().mockResolvedValueOnce(view('QUEUED', 0, 1))
      .mockResolvedValueOnce(view('WAITING_INPUT', 2, 2, { question: 'Which database?' }))
      .mockResolvedValueOnce(view('QUEUED', 2, 3)).mockResolvedValueOnce(view('WAITING_CONFIRMATION', 4, 4, { proposal }));
    const client = { readTask, reply: vi.fn(async () => undefined) }; const execute = vi.fn(async () => undefined);
    const result = await runOperatorDialogue(manifest, taskId, client as any, execute, vi.fn());
    expect(result.status).toBe('WAITING_CONFIRMATION'); expect(result.proposal?.document?.placements).toHaveLength(1);
    expect(client.reply).toHaveBeenCalledWith(taskId, 0, 2, undefined); expect(execute).toHaveBeenCalledTimes(2);
  });
  it.each(['UNKNOWN', 'PARTIAL', 'FAILED', 'COMPLETED'])('stops at %s without submitting a reply or another model segment', async status => {
    const client = { readTask: vi.fn().mockResolvedValueOnce(view('QUEUED', 0, 1)).mockResolvedValueOnce(view(status, 1, 2)), reply: vi.fn() };
    const execute = vi.fn(async () => undefined);
    await expect(runOperatorDialogue(manifest, taskId, client as any, execute, vi.fn())).rejects.toThrow();
    expect(execute).toHaveBeenCalledOnce(); expect(client.reply).not.toHaveBeenCalled();
  });
  it('refuses a narrative or malformed preview at WAITING_CONFIRMATION', async () => {
    const client = { readTask: vi.fn().mockResolvedValueOnce(view('QUEUED', 0, 1))
      .mockResolvedValueOnce(view('WAITING_CONFIRMATION', 3, 2, { proposal: { title: 'SQL' } })), reply: vi.fn() };
    await expect(runOperatorDialogue(manifest, taskId, client as any, async () => {}, vi.fn())).rejects.toThrow();
  });
  it('invalidates a first draft with the exact changed goal and accepts only its replacement proposal', async () => {
    const changed = { ...manifest, operatorDialogue: { ...manifest.operatorDialogue, changedGoal: {
      requestId: 'changed-goal-id', text: 'Use PostgreSQL and focus on analytics' } } };
    const readTask = vi.fn().mockResolvedValueOnce(view('QUEUED', 0, 1))
      .mockResolvedValueOnce(view('WAITING_CONFIRMATION', 2, 2, { proposal }))
      .mockResolvedValueOnce(view('QUEUED', 2, 3))
      .mockResolvedValueOnce(view('WAITING_CONFIRMATION', 4, 4, { proposal: { ...proposal, operationId: 'new-operation' } }));
    const client = { readTask, reply: vi.fn(async () => undefined), message: vi.fn(async () => undefined) };
    const execute = vi.fn(async () => undefined);
    const result = await runOperatorDialogue(changed, taskId, client as any, execute, vi.fn());
    expect(client.message).toHaveBeenCalledWith(taskId, 'changed-goal-id', 2, 'Use PostgreSQL and focus on analytics', undefined);
    expect(execute).toHaveBeenCalledTimes(2);
    expect(result.proposal?.operationId).toBe('new-operation');
  });
});
