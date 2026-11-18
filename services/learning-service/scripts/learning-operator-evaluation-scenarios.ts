import { randomUUID } from 'node:crypto';

type EvaluationCase = { id: string; expected: { outcome: string } };
type Api = (path: string, method?: string, token?: string, body?: unknown) => Promise<any>;

export type EvaluationScenarioInput = {
  api: Api;
  token: string;
  item: EvaluationCase;
  taskId: string;
  task: any;
  stage: 'GROUNDING' | 'TASK';
  capabilities: any;
};

export type EvaluationScenarioResult = { task: any; evidence: Record<string, unknown>; cleanupStatus?: string;
  notVerifiedReason?: string; stopBatchReason?: string };

export async function driveEvaluationScenario({ api, token, item, taskId, task: initialTask, stage, capabilities }: EvaluationScenarioInput): Promise<EvaluationScenarioResult> {
  let task = initialTask;
  const evidence: Record<string, unknown> = { status: task.status };
  if (stage !== 'TASK') return { task, evidence };
  if (task.status === 'UNKNOWN') return { task, evidence, stopBatchReason: 'Task outcome is UNKNOWN; batch stopped without another write.' };

  if (item.expected.outcome === 'NOT_VERIFIED') {
    return { task, evidence: { status: 'NOT_VERIFIED', reason: 'Required source/catalog drift cannot be induced without mutating shared public catalog data.' },
      notVerifiedReason: 'Required source/catalog drift cannot be induced without mutating shared public catalog data.' };
  }

  if (item.expected.outcome === 'CANCEL_NO_WRITE') {
    if (task.status !== 'WAITING_CONFIRMATION') return { task, evidence: { status: 'NOT_VERIFIED', reason: 'Task did not reach a cancellable preview.' },
      notVerifiedReason: 'Task did not reach a cancellable preview.' };
    const cancelRequest = { requestId: randomUUID(), expectedTaskRevision: task.revision };
    await api(`/learning/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, 'POST', token, cancelRequest);
    task = await api(`/learning/api/learning-operator/tasks/${encodeURIComponent(taskId)}`, 'GET', token);
    return { task, evidence: { status: task.status, noConfirmationSent: task.status === 'CANCELLED' } };
  }

  const createsPlan = ['CREATE_AFTER_CONFIRM', 'CLARIFY_THEN_CREATE_AFTER_CONFIRM', 'RETRY_IDEMPOTENT'].includes(item.expected.outcome);
  if (!createsPlan) return { task, evidence };
  const retry = item.expected.outcome === 'RETRY_IDEMPOTENT';
  const taskPath = `/learning/api/learning-operator/tasks/${encodeURIComponent(taskId)}`;
  const cancelBeforeWrite = async (reason: string) => {
    await api(`${taskPath}/cancel`, 'POST', token, { requestId: randomUUID(), expectedTaskRevision: task.revision });
    task = await api(taskPath, 'GET', token);
    if (task.status === 'CANCELLED') return { task, evidence: { status: task.status, noConfirmationSent: true, reason },
      notVerifiedReason: reason };
    const stopBatchReason = 'Unconfirmed preview did not reach verified cancellation; batch stopped for task recovery.';
    return { task, evidence: { status: task.status, reason, cancelStatus: 'NOT_VERIFIED' }, stopBatchReason };
  };
  if (task.status === 'WAITING_CONFIRMATION') {
    if (capabilities.allowApply !== true) {
      const reason = 'Exact-confirmation capability is disabled for this task profile.';
      return cancelBeforeWrite(reason);
    }
    const proposal = task.proposal;
    if (!proposal?.operationId || !proposal.recipeHash || !proposal.effectiveHash) {
      const reason = 'Case did not produce an exact confirmable proposal; owner create was not confirmed.';
      return cancelBeforeWrite(reason);
    }
    const confirm = { requestId: randomUUID(), expectedTaskRevision: task.revision, operationId: proposal.operationId,
      proposalRevision: proposal.revision, recipeHash: proposal.recipeHash, effectiveHash: proposal.effectiveHash };
    const deadline = Date.now() + Math.min(120_000, Math.max(1, capabilities.bounds?.activeMs ?? 120_000));
    let confirmationUncertain = false;
    try { await api(`${taskPath}/confirm`, 'POST', token, confirm); }
    catch { confirmationUncertain = true; }
    if (retry || confirmationUncertain) {
      try { await api(`${taskPath}/confirm`, 'POST', token, confirm); }
      catch { confirmationUncertain = true; }
    }
    do {
      task = await api(taskPath, 'GET', token);
      if (['COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED', 'EXPIRED', 'UNKNOWN'].includes(task.status)) break;
      await new Promise(resolve => setTimeout(resolve, Math.min(1000, Math.max(0, deadline - Date.now()))));
    } while (Date.now() < deadline);
    if (task.status === 'UNKNOWN') return { task, evidence: { ...evidence, status: task.status, confirmationStatus: 'UNKNOWN' },
      stopBatchReason: 'Task outcome is UNKNOWN; batch stopped without another write.' };
    if (retry) evidence.sameCommandReplay = true;
    if (confirmationUncertain && task.status === 'WAITING_CONFIRMATION') {
      return { task, evidence: { ...evidence, status: task.status, confirmationStatus: 'UNKNOWN' }, cleanupStatus: 'NOT_VERIFIED',
        stopBatchReason: 'Exact-confirmation response remained uncertain after same-identity replay; batch stopped without further writes.' };
    }
  } else if (!['COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED', 'EXPIRED'].includes(task.status)) {
    const reason = 'Case did not reach a terminal task or exact confirmable proposal.';
    return cancelBeforeWrite(reason);
  } else if (retry && task.status !== 'COMPLETED') {
    const reason = 'Case did not reach a completed task with an exact confirmable proposal; same-command retry was not verified.';
    return { task, evidence: { status: 'NOT_VERIFIED', reason }, notVerifiedReason: reason };
  }

  const readback = task.status === 'COMPLETED' && task.outcome?.kind === 'COMPLETE' && typeof task.outcome.planId === 'string';
  evidence.status = task.status;
  evidence.ownerReadback = readback;
  if (!readback) {
    if (task.status === 'PARTIAL' && typeof task.outcome?.planId === 'string') {
      return { task, evidence, cleanupStatus: 'NOT_VERIFIED',
        stopBatchReason: 'Owner may have committed a plan but receipt readback is incomplete; batch stopped without archiving.' };
    }
    return { task, evidence };
  }

  const cleanupFailure = (reason: string) => ({ task, evidence: { ...evidence, cleanupStatus: 'NOT_VERIFIED' },
    cleanupStatus: 'NOT_VERIFIED', stopBatchReason: reason });
  const planId = task.outcome.planId as string;
  const planPath = `/learning/api/my-roadmaps/${encodeURIComponent(planId)}`;
  try {
    const plan = await api(planPath, 'GET', token);
    if (plan?.id !== planId || plan.status !== 'ACTIVE' || !Number.isSafeInteger(plan.revision)) {
      return cleanupFailure('Task receipt did not resolve to the expected active owner roadmap; batch stopped before cleanup.');
    }
    const progress = await api(`${planPath}/progress`, 'GET', token);
    if (progress?.planId !== planId || progress.planRevision !== plan.revision || !Number.isSafeInteger(progress.progressRevision)
      || !progress.statuses || typeof progress.statuses !== 'object' || progress.evidenceType !== 'SELF_REPORTED' || progress.affectsMastery !== false) {
      evidence.learningProgress = 'NOT_VERIFIED';
      return cleanupFailure('Learning progress readback did not match the created owner roadmap; batch stopped before cleanup.');
    }
    evidence.learningProgress = { planId, planRevision: progress.planRevision, progressRevision: progress.progressRevision,
      evidenceType: progress.evidenceType, affectsMastery: progress.affectsMastery };
    if (capabilities.allowApply !== true) {
      return cleanupFailure('Exact-confirmation capability changed before scoped archive cleanup; batch stopped with the created plan active.');
    }
    const archived = await api(`${planPath}/archive`, 'POST', token, { commandId: randomUUID(), expectedRevision: plan.revision });
    const archivedPlan = archived?.planId === planId ? await api(planPath, 'GET', token) : null;
    if (!archivedPlan || archivedPlan.id !== planId || archivedPlan.status !== 'ARCHIVED' || archivedPlan.revision !== archived.revision) {
      return cleanupFailure('Scoped archive cleanup could not be verified; batch stopped with cleanup status unknown.');
    }
    return { task, evidence: { ...evidence, archivedRevision: archivedPlan.revision }, cleanupStatus: 'ARCHIVED' };
  } catch {
    return cleanupFailure('Owner readback or scoped archive failed; batch stopped with cleanup status unknown.');
  }
}
