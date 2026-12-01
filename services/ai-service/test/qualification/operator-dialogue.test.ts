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
  it('rejects a DeepSeek preview that skipped the scripted clarification', async () => {
    const client = { readTask: vi.fn().mockResolvedValueOnce(view('QUEUED', 0, 1))
      .mockResolvedValueOnce(view('WAITING_CONFIRMATION', 1, 2, { proposal })), reply: vi.fn() };
    await expect(runOperatorDialogue({ ...manifest, qualificationProvider: 'DEEPSEEK' }, taskId, client as any,
      async () => {}, vi.fn())).rejects.toThrow('QUALIFICATION_DIALOGUE_CLARIFICATION_MISSING');
    expect(client.reply).not.toHaveBeenCalled();
  });
  it('requires executor evidence for a settled DeepSeek preview', async () => {
    const deepseek = { ...manifest, qualificationProvider: 'DEEPSEEK', operatorDialogue: { replies: [] } };
    const toolTrace = ['search_skills', 'read_skill', 'preview_skills'].map(name => ({ name, status: 'data', sourceRefs: [] }));
    for (const tools of [toolTrace.slice(0, 2), toolTrace]) {
      const client = { readTask: vi.fn().mockResolvedValueOnce(view('QUEUED', 0, 1))
        .mockResolvedValueOnce(view('WAITING_CONFIRMATION', 1, 2, { proposal, toolTrace: tools })), reply: vi.fn() };
      const emit = vi.fn();
      const result = runOperatorDialogue(deepseek, taskId, client as any, async () => {}, emit);
      if (tools.length < 3) await expect(result).rejects.toThrow('QUALIFICATION_OPERATOR_TOOL_TRACE_INCOMPLETE');
      else await expect(result).resolves.toMatchObject({ proposal });
      expect(emit).toHaveBeenCalledWith(expect.objectContaining({ event: 'OPERATOR_SEGMENT', elapsedMs: expect.any(Number) }));
    }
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

  it('allows settled PARTIAL deterministic no-match (0 decisions) and settled PARTIAL failure in wpR4Study mode while stopping on UNKNOWN/FAILED', async () => {
    const wpR4Manifest: any = { ...manifest, wpR4Study: true, limits: { maxOperatorCalls: 2, maxOperatorTools: 8 } };

    // Case 4B deterministic no-match: PARTIAL with 0 model decisions returns cleanly without crashing.
    const noMatchClient = {
      readTask: vi.fn().mockResolvedValueOnce(view('QUEUED', 0, 1)).mockResolvedValueOnce(view('PARTIAL', 0, 2)),
      reply: vi.fn(),
    };
    const noMatchResult = await runOperatorDialogue(wpR4Manifest, taskId, noMatchClient as any, async () => undefined, vi.fn());
    expect(noMatchResult).toMatchObject({ status: 'PARTIAL', counters: { decisions: 0 } });
    expect(noMatchClient.reply).not.toHaveBeenCalled();

    // Settled episode failure (PARTIAL after 1 model decision) also returns cleanly so draft/run summary settles.
    const failClient = {
      readTask: vi.fn().mockResolvedValueOnce(view('QUEUED', 0, 1)).mockResolvedValueOnce(view('PARTIAL', 1, 2)),
      reply: vi.fn(),
    };
    const failResult = await runOperatorDialogue(wpR4Manifest, taskId, failClient as any, async () => undefined, vi.fn());
    expect(failResult).toMatchObject({ status: 'PARTIAL', counters: { decisions: 1 } });

    // UNKNOWN and FAILED must STILL throw to trigger campaign stop.
    for (const status of ['UNKNOWN', 'FAILED']) {
      const stopClient = {
        readTask: vi.fn().mockResolvedValueOnce(view('QUEUED', 0, 1)).mockResolvedValueOnce(view(status, 1, 2)),
        reply: vi.fn(),
      };
      await expect(runOperatorDialogue(wpR4Manifest, taskId, stopClient as any, async () => undefined, vi.fn()))
        .rejects.toThrow();
    }

    // Unexpected ask_user (WAITING_INPUT when replies: [] is empty in WP-R4 single-turn cases) returns WAITING_INPUT cleanly instead of HARNESS_FAILURE throw.
    const singleTurnWpR4: any = { ...wpR4Manifest, operatorDialogue: { replies: [] } };
    const unexpectedAskClient = {
      readTask: vi.fn().mockResolvedValueOnce(view('QUEUED', 0, 1)).mockResolvedValueOnce(view('WAITING_INPUT', 1, 2, { question: 'Which skill?' })),
      reply: vi.fn(),
    };
    const askResult = await runOperatorDialogue(singleTurnWpR4, taskId, unexpectedAskClient as any, async () => undefined, vi.fn());
    expect(askResult).toMatchObject({ status: 'WAITING_INPUT', counters: { decisions: 1 } });
    expect(unexpectedAskClient.reply).not.toHaveBeenCalled();
  });
});
