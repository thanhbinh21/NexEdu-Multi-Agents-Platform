export const QUALIFICATION_STAGES = ['conversation', 'companion:0', 'companion:1', 'operator'] as const;
export type QualificationStage = typeof QUALIFICATION_STAGES[number] | 'operator:admit' | 'operator:apply' | 'operator:cancel'
  | 'companion:readback';
export type QualificationStageResult = { status: 'ADMISSION_REQUIRED' | 'ADMITTED' | 'EXECUTED' | 'DECISION_SETTLED' | 'PROPOSAL_READY';
  code?: string; dispatchCertainty?: 'MAY_HAVE_BEEN_SENT'; resourceId?: string; taskStatus?: string };

export async function runQualificationStageProtocol(lines: AsyncIterable<string>, run: (stage: QualificationStage) => Promise<QualificationStageResult>,
  emit: (value: Record<string, unknown>) => void, runId: string, signal?: AbortSignal, scope?: 'OPERATOR_ONLY' | 'COMPANION_ONLY', dialogue = false, ownerApply = false,
  draftCancel = false): Promise<0 | 1> {
  const stages: readonly QualificationStage[] = scope === 'OPERATOR_ONLY' ? dialogue
    ? ownerApply ? ['operator:admit', 'operator', 'operator:apply'] : draftCancel ? ['operator:admit', 'operator', 'operator:cancel'] : ['operator:admit', 'operator'] : ['operator']
    : scope === 'COMPANION_ONLY' ? ['conversation', 'companion:0', 'companion:1', 'companion:readback'] : QUALIFICATION_STAGES;
  if (signal?.aborted) return 1;
  let next = 0;
  for await (const raw of lines) {
    if (signal?.aborted) return 1;
    if (next >= stages.length) return 0;
    const stage = raw.trim();
    if (stage !== stages[next]) {
      emit({ mode: 'LIVE', runId, status: 'DENIED', code: 'INVALID_STAGE_ORDER' });
      return 1;
    }
    try {
      const result = await run(stage);
      if (signal?.aborted) {
        emit({ mode: 'LIVE', runId, stage, status: 'DENIED', code: 'QUALIFICATION_RUN_STOPPED' });
        return 1;
      }
      const { resourceId: _resourceId, ...safeResult } = result;
      emit({ mode: 'LIVE', runId, stage, ...safeResult });
      if (result.status !== 'ADMISSION_REQUIRED') next++;
      if (next >= stages.length) return 0;
    } catch {
      emit({ mode: 'LIVE', runId, stage, status: 'DENIED',
        code: signal?.aborted ? 'QUALIFICATION_RUN_STOPPED' : 'QUALIFICATION_STAGE_FAILED' });
      return 1;
    }
  }
  return !signal?.aborted && next === stages.length ? 0 : 1;
}
