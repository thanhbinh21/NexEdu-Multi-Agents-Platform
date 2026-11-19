import { readFileSync } from 'node:fs';
import { Socket } from 'node:net';

export const QUALIFICATION_STAGES = ['conversation', 'companion:0', 'companion:1', 'operator'] as const;
export type QualificationStage = typeof QUALIFICATION_STAGES[number] | 'operator:admit' | 'operator:apply' | 'operator:cancel'
  | 'companion:readback';
export type QualificationStageResult = { status: 'ADMISSION_REQUIRED' | 'ADMITTED' | 'EXECUTED' | 'DECISION_SETTLED' | 'PROPOSAL_READY';
  code?: string; dispatchCertainty?: 'MAY_HAVE_BEEN_SENT'; resourceId?: string; taskStatus?: string };

export function onQualificationParentDisconnect(onDisconnect: () => void, heartbeatTimeoutMs = 2_000): () => void {
  const channel = (process.env.NEXEDU_AI_QUALIFICATION_PARENT_PIPE === '3'
    ? new Socket({ fd: 3, readable: true, writable: false })
    : (process as NodeJS.Process & { stdio?: Array<NodeJS.ReadWriteStream | null> }).stdio?.[3]) as NodeJS.ReadWriteStream | undefined;
  const parentPid = Number(process.env.NEXEDU_AI_QUALIFICATION_PARENT_PID);
  const hasParentPid = Number.isSafeInteger(parentPid) && parentPid > 0 && parentPid !== process.pid;
  const heartbeatPath = process.env.NEXEDU_AI_QUALIFICATION_PARENT_HEARTBEAT_FILE;
  if ((!channel || typeof channel.on !== 'function') && !hasParentPid && !heartbeatPath) return () => undefined;
  let stopped = false;
  let lastHeartbeat = Date.now();
  let lastParentHeartbeat: string | undefined;
  let lastParentHeartbeatAt = Date.now();
  const receiveHeartbeat = (data: Buffer | string) => {
    const message = data.toString();
    if (message.includes('QUALIFICATION_STOP')) stop();
    else if (message.includes('QUALIFICATION_HEARTBEAT')) lastHeartbeat = Date.now();
  };
  const detach = () => {
    stopped = true;
    clearInterval(timer);
    channel?.off('data', receiveHeartbeat);
    channel?.off('end', stop);
    channel?.off('error', stop);
    if (channel && 'pause' in channel && typeof channel.pause === 'function') channel.pause();
    if (channel && 'destroy' in channel && typeof channel.destroy === 'function') channel.destroy();
    process.off('disconnect', stop);
  };
  const stop = () => {
    if (stopped) return;
    detach();
    onDisconnect();
  };
  const parentAlive = () => {
    if (heartbeatPath) {
      try {
        const heartbeat = readFileSync(heartbeatPath, 'utf8').trim();
        if (!heartbeat) return false;
        if (heartbeat !== lastParentHeartbeat) {
          lastParentHeartbeat = heartbeat;
          lastParentHeartbeatAt = Date.now();
        }
        return Date.now() - lastParentHeartbeatAt <= heartbeatTimeoutMs;
      }
      catch { return false; }
    }
    if (!hasParentPid) return true;
    try { process.kill(parentPid, 0); return true; }
    catch (error) { return (error as NodeJS.ErrnoException).code !== 'ESRCH'; }
  };
  const timer = setInterval(() => {
    if (!parentAlive() || channel && Date.now() - lastHeartbeat > heartbeatTimeoutMs) stop();
  }, Math.min(250, Math.max(50, Math.floor(heartbeatTimeoutMs / 4))));
  timer.unref();
  channel?.on('data', receiveHeartbeat);
  channel?.once('end', stop);
  channel?.once('error', stop);
  process.once('disconnect', stop);
  return detach;
}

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
    } catch (error) {
      emit({ mode: 'LIVE', runId, stage, status: 'DENIED',
        code: signal?.aborted ? 'QUALIFICATION_RUN_STOPPED' : 'QUALIFICATION_STAGE_FAILED' });
      return 1;
    }
  }
  return !signal?.aborted && next === stages.length ? 0 : 1;
}
