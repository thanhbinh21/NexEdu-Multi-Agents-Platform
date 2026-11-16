import { spawn } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import { runQualificationStageProtocol } from '../../src/qualification/stage-protocol.js';

async function* lines(values: string[], consumed: string[]) {
  for (const value of values) { consumed.push(value); yield value; }
}

describe('qualification stage protocol', () => {
  it('holds the process for one Apply stage only after proposal readiness', async () => {
    const executed: string[] = [];
    const run = async (stage: any) => { executed.push(stage); return { status: 'EXECUTED' as const }; };
    await expect(runQualificationStageProtocol(lines(['operator:admit', 'operator', 'operator:apply'], []), run,
      vi.fn(), 'real-e2e', undefined, 'OPERATOR_ONLY', true, true)).resolves.toBe(0);
    expect(executed).toEqual(['operator:admit', 'operator', 'operator:apply']);
    expect(await runQualificationStageProtocol(lines(['operator:admit', 'operator'], []), run,
      vi.fn(), 'missing-apply', undefined, 'OPERATOR_ONLY', true, true)).toBe(1);
  });
  it('runs an isolated Companion pair without Operator stages', async () => {
    const executed: string[] = [];
    await expect(runQualificationStageProtocol(lines(['conversation', 'companion:0', 'companion:1', 'companion:readback'], []), async stage => {
      executed.push(stage); return { status: 'EXECUTED' as const };
    }, vi.fn(), 'companion-only', undefined, 'COMPANION_ONLY')).resolves.toBe(0);
    expect(executed).toEqual(['conversation', 'companion:0', 'companion:1', 'companion:readback']);
  });
  it('supports draft-only cancellation after proposal readiness without an Apply stage', async () => {
    const executed: string[] = [];
    await expect(runQualificationStageProtocol(lines(['operator:admit', 'operator', 'operator:cancel'], []), async stage => {
      executed.push(stage); return { status: 'EXECUTED' as const };
    }, vi.fn(), 'draft-cancel', undefined, 'OPERATOR_ONLY', true, false, true)).resolves.toBe(0);
    expect(executed).toEqual(['operator:admit', 'operator', 'operator:cancel']);
  });
  it('requires separate non-dispatch admission before executing a dialogue on the same process', async () => {
    const executed: string[] = [];
    const run = async (stage: any) => { executed.push(stage); return { status: 'ADMITTED' as const }; };
    await expect(runQualificationStageProtocol(lines(['operator:admit', 'operator'], []), run, vi.fn(), 'dialogue', undefined, 'OPERATOR_ONLY', true))
      .resolves.toBe(0);
    expect(executed).toEqual(['operator:admit', 'operator']);
  });
  it('does not start Operator admission while the awaited C2 stage is active', async () => {
    const stages: string[] = [];
    let finishC2!: () => void;
    const c2 = new Promise<void>(resolve => { finishC2 = resolve; });
    const result = runQualificationStageProtocol(lines(['conversation', 'companion:0', 'companion:1', 'operator'], []), async stage => {
      stages.push(stage);
      if (stage === 'companion:1') await c2;
      return { status: 'EXECUTED' };
    }, vi.fn(), 'ordered-run');
    await vi.waitFor(() => expect(stages).toEqual(['conversation', 'companion:0', 'companion:1']));
    finishC2();
    await expect(result).resolves.toBe(0);
    expect(stages).toEqual(['conversation', 'companion:0', 'companion:1', 'operator']);
  });
  it('runs only a fresh Operator first decision when explicitly scoped', async () => {
    const run = vi.fn(async () => ({ status: 'DECISION_SETTLED' as const }));
    await expect(runQualificationStageProtocol(lines(['operator', 'companion:0'], []), run, vi.fn(), 'operator-only', undefined, 'OPERATOR_ONLY')).resolves.toBe(0);
    expect(run.mock.calls).toHaveLength(1);
  });
  it('processes the stages once in order and returns without reading another line', async () => {
    const consumed: string[] = [];
    const run = vi.fn(async (stage: string) => stage === 'operator'
      ? { status: 'DECISION_SETTLED' as const, taskStatus: 'PARTIAL' }
      : { status: 'EXECUTED' as const });
    const emit = vi.fn();
    await expect(runQualificationStageProtocol(lines(['conversation', 'companion:0', 'companion:1', 'operator', 'operator'], consumed),
      run, emit, 'run-1')).resolves.toBe(0);
    expect(consumed).toEqual(['conversation', 'companion:0', 'companion:1', 'operator']);
    expect(run.mock.calls.map(([stage]) => stage)).toEqual(['conversation', 'companion:0', 'companion:1', 'operator']);
    expect(emit).toHaveBeenLastCalledWith({ mode: 'LIVE', runId: 'run-1', stage: 'operator',
      status: 'DECISION_SETTLED', taskStatus: 'PARTIAL' });
  });

  it('retries only the admission wait stage and stops immediately on execution failure', async () => {
    const consumed: string[] = [];
    const run = vi.fn().mockResolvedValueOnce({ status: 'ADMISSION_REQUIRED' as const })
      .mockResolvedValueOnce({ status: 'ADMITTED' as const }).mockRejectedValueOnce(new Error('provider failure'));
    const emit = vi.fn();
    await expect(runQualificationStageProtocol(lines(['conversation', 'conversation', 'companion:0', 'operator'], consumed),
      run, emit, 'run-2')).resolves.toBe(1);
    expect(consumed).toEqual(['conversation', 'conversation', 'companion:0']);
    expect(run.mock.calls.map(([stage]) => stage)).toEqual(['conversation', 'conversation', 'companion:0']);
    expect(emit).toHaveBeenLastCalledWith({ mode: 'LIVE', runId: 'run-2', stage: 'companion:0',
      status: 'DENIED', code: 'QUALIFICATION_STAGE_FAILED' });
  });

  it.each(['settled', 'thrown'])('stops after cancellation with a %s active stage', async (outcome) => {
    const consumed: string[] = [];
    const controller = new AbortController();
    const run = vi.fn(async () => {
      controller.abort();
      if (outcome === 'thrown') throw new Error('cancelled');
      return { status: 'EXECUTED' as const };
    });
    const emit = vi.fn();
    await expect(runQualificationStageProtocol(lines(['conversation', 'companion:0'], consumed), run, emit, 'run-3', controller.signal))
      .resolves.toBe(1);
    expect(run).toHaveBeenCalledOnce();
    expect(consumed).toEqual(['conversation']);
    expect(emit).toHaveBeenLastCalledWith({ mode: 'LIVE', runId: 'run-3', stage: 'conversation',
      status: 'DENIED', code: 'QUALIFICATION_RUN_STOPPED' });
  });

  it('rejects out-of-order stages before execution and incomplete EOF', async () => {
    const run = vi.fn(async () => ({ status: 'ADMITTED' as const }));
    const emit = vi.fn();
    await expect(runQualificationStageProtocol(lines(['operator'], []), run, emit, 'wrong-order')).resolves.toBe(1);
    expect(run).not.toHaveBeenCalled();
    await expect(runQualificationStageProtocol(lines(['conversation'], []), run, emit, 'incomplete')).resolves.toBe(1);
    expect(run).toHaveBeenCalledOnce();
  });

  it('releases the fd:3 parent-pipe ReadStream on cleanup so the child event loop exits cleanly', async () => {
    const helperUrl = new URL('../../src/qualification/stage-protocol.ts', import.meta.url).href;
    const script = `import { onQualificationParentDisconnect } from ${JSON.stringify(helperUrl)};
      const cleanup = onQualificationParentDisconnect(() => {});
      setTimeout(() => cleanup(), 100);`;
    const child = spawn(process.execPath, ['-e', script], {
      stdio: ['pipe', 'pipe', 'ignore', 'pipe'],
      env: { ...process.env, NEXEDU_AI_QUALIFICATION_PARENT_PIPE: '3' },
    });
    const exited = await new Promise<number | null>(resolve => {
      const timer = setTimeout(() => { child.kill('SIGKILL'); resolve(null); }, 2_000);
      child.once('close', code => { clearTimeout(timer); resolve(code); });
    });
    expect(exited).toBe(0);
  });
});
