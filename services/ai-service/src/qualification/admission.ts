import type { QualificationManifest } from './qualification-runtime.js';
import type { QualificationStage } from './stage-protocol.js';
import type { OperatorTaskView } from '@lms/types';
import { deriveAgentTaskId } from '@lms/nestjs-common';

export function createQualificationAdmission(manifest: QualificationManifest, accessToken: string,
  send: typeof fetch = fetch) {
  if (!manifest.admissions || !accessToken.trim()) throw new TypeError('QUALIFICATION_ADMISSION_REQUIRED');
  const operatorOnly = manifest.scope === 'OPERATOR_ONLY';
  const runId = manifest.runId;
  const replies = manifest.operatorDialogue?.replies.map(reply => ({ ...reply })) ?? [];
  const submitted = new Set<number>();
  let changedGoalSubmitted = false;
  let draftCancelSubmitted = false;
  const bodies: Partial<Record<Exclude<QualificationStage, 'operator:admit' | 'operator:apply' | 'operator:cancel'>, string>> = {
    ...(manifest.admissions.operator ? { operator: JSON.stringify(manifest.admissions.operator) } : {}),
    conversation: JSON.stringify(manifest.admissions.conversation),
    'companion:0': JSON.stringify(manifest.admissions.companion?.[0]),
    'companion:1': JSON.stringify(manifest.admissions.companion?.[1]),
  };
  const request = async (path: string, body?: string, signal?: AbortSignal): Promise<unknown> => {
    try {
      const response = await send(`http://127.0.0.1:8000/learning${path}`, { method: body === undefined ? 'GET' : 'POST', redirect: 'error',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json; charset=utf-8',
          'x-agent-qualification-run-id': runId }, ...(body === undefined ? {} : { body: Buffer.from(body, 'utf8') }),
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30_000)]) : AbortSignal.timeout(30_000) });
      const result = await response.json() as { success?: unknown; data?: unknown };
      if (!response.ok || result.success !== true) throw new Error();
      return result.data;
    } catch { throw new TypeError('QUALIFICATION_ADMISSION_FAILED'); }
  };
  const admit = async (stage: Exclude<QualificationStage, 'operator:admit' | 'operator:apply' | 'operator:cancel'>,
    conversationId: string | undefined, companionActive: boolean, signal?: AbortSignal): Promise<void> => {
    signal?.throwIfAborted();
    if (operatorOnly && stage !== 'operator' || !bodies[stage]) throw new TypeError('QUALIFICATION_ADMISSION_SCOPE_DENIED');
    if (stage === 'operator' && companionActive) throw new TypeError('QUALIFICATION_COMPANION_ACTIVE');
    if (stage.startsWith('companion:') && !conversationId) throw new TypeError('QUALIFICATION_CONVERSATION_REQUIRED');
    const path = stage === 'operator' ? '/api/learning-operator/tasks'
      : stage === 'conversation' ? '/api/learning-companion/conversations'
      : `/api/learning-companion/conversations/${encodeURIComponent(conversationId!)}/turns`;
    await request(path, bodies[stage]!, signal);
  };
  return Object.assign(admit, {
    async readTask(taskId: string, signal?: AbortSignal): Promise<OperatorTaskView> {
      const value = await request(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`, undefined, signal) as OperatorTaskView;
      if (value?.taskId !== taskId || value.kind !== 'GOAL_TO_SKILLS' || !Number.isSafeInteger(value.revision)
        || !Number.isSafeInteger(value.counters?.decisions) || !Number.isSafeInteger(value.counters?.tools)) throw new TypeError('QUALIFICATION_READBACK_INVALID');
      return value;
    },
    async reply(taskId: string, index: number, expectedTaskRevision: number, signal?: AbortSignal): Promise<void> {
      const reply = replies[index];
      if (!reply || submitted.has(index) || !Number.isSafeInteger(expectedTaskRevision) || expectedTaskRevision < 1) throw new TypeError('QUALIFICATION_REPLY_DENIED');
      submitted.add(index);
      await request(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/input`, JSON.stringify({ ...reply, expectedTaskRevision }), signal);
    },
    async message(taskId: string, requestId: string, expectedTaskRevision: number, text: string, signal?: AbortSignal): Promise<void> {
      const changedGoal = manifest.operatorDialogue?.changedGoal;
      if (!changedGoal || changedGoalSubmitted || taskId !== deriveAgentTaskId(manifest.actorId, manifest.requestIds.operator)
        || requestId !== changedGoal.requestId || text !== changedGoal.text || !Number.isSafeInteger(expectedTaskRevision) || expectedTaskRevision < 1) {
        throw new TypeError('QUALIFICATION_CHANGED_GOAL_DENIED');
      }
      changedGoalSubmitted = true;
      await request(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/messages`, JSON.stringify({ requestId, expectedTaskRevision, text }), signal);
    },
    async cancel(taskId: string, expectedTaskRevision: number, signal?: AbortSignal): Promise<void> {
      const cancel = manifest.draftCancel;
      if (!cancel || draftCancelSubmitted || taskId !== deriveAgentTaskId(manifest.actorId, manifest.requestIds.operator)
        || taskId !== manifest.resources?.taskId || !Number.isSafeInteger(expectedTaskRevision) || expectedTaskRevision < 1) {
        throw new TypeError('QUALIFICATION_DRAFT_CANCEL_DENIED');
      }
      draftCancelSubmitted = true;
      await request(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, JSON.stringify({
        requestId: cancel.requestId, expectedTaskRevision,
      }), signal);
    },
  });
}
