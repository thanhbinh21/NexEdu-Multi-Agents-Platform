import { validatePersonalRoadmapDocument, type OperatorTaskView } from '@lms/types';
import type { QualificationManifest } from './qualification-runtime.js';
import type { createQualificationAdmission } from './admission.js';

export async function runOperatorDialogue(manifest: QualificationManifest, taskId: string,
  client: Pick<ReturnType<typeof createQualificationAdmission>, 'readTask' | 'reply' | 'message'>,
  executeSegment: () => Promise<void>, emit: (value: Record<string, unknown>) => void, signal?: AbortSignal,
  admittedAt = performance.now()): Promise<OperatorTaskView> {
  if (!manifest.operatorDialogue) throw new TypeError('QUALIFICATION_DIALOGUE_REQUIRED');
  let current = await client.readTask(taskId, signal);
  if (current.taskId !== taskId || current.status !== 'QUEUED' || current.counters.decisions !== 0 || current.proposal) {
    throw new TypeError('QUALIFICATION_DIALOGUE_NOT_FRESH');
  }
  let replyIndex = 0;
  let changedGoalSent = false;
  let previousProposal: OperatorTaskView['proposal'];
  let segmentStarted = admittedAt;
  const observedTools = new Set<string>();
  while (true) {
    signal?.throwIfAborted();
    const before = current.counters.decisions;
    await executeSegment();
    current = await client.readTask(taskId, signal);
    const wpR4Partial = Boolean(manifest.wpR4Study && current.status === 'PARTIAL' && !current.proposal
      && current.counters.decisions >= before);
    if (current.taskId !== taskId || (!wpR4Partial && current.counters.decisions <= before)
      || current.counters.decisions > manifest.limits.maxOperatorCalls || current.counters.tools > manifest.limits.maxOperatorTools) {
      throw new TypeError('QUALIFICATION_DIALOGUE_BOUNDS');
    }
    emit({ mode: 'LIVE', runId: manifest.runId, event: 'OPERATOR_SEGMENT', status: current.status, revision: current.revision,
      counters: current.counters, toolTrace: current.toolTrace, ...(current.question ? { question: current.question } : {}),
      ...(manifest.qualificationProvider === 'DEEPSEEK' ? { elapsedMs: Math.round(performance.now() - segmentStarted),
        ...(current.proposal && current.proposal.document ? { proposal: { operationId: current.proposal.operationId,
          proposalRevision: current.proposal.revision, skillRoadmapIds: current.proposal.skillRoadmapIds,
          canonicalItemIds: current.proposal.document.placements.flatMap(placement => placement.ref.kind === 'CANONICAL' ? [placement.ref.itemId] : []),
        } } : {}) } : {}) });
    for (const trace of current.toolTrace ?? []) if (trace.status === 'data') observedTools.add(trace.name);
    if (wpR4Partial) return current;
    if (current.status === 'WAITING_CONFIRMATION') {
      const proposal = current.proposal;
      if (!proposal || proposal.operationStatus !== 'DRAFT' || !proposal.operationId || !proposal.skillRoadmapIds?.length
        || !/^[a-f0-9]{64}$/u.test(proposal.recipeHash) || !/^[a-f0-9]{64}$/u.test(proposal.effectiveHash)
        || !proposal.document?.placements.length || validatePersonalRoadmapDocument(proposal.document).errors.length) {
        throw new TypeError('QUALIFICATION_NATIVE_PROPOSAL_INVALID');
      }
      if (manifest.qualificationProvider === 'DEEPSEEK') {
        if (replyIndex !== manifest.operatorDialogue.replies.length) throw new TypeError('QUALIFICATION_DIALOGUE_CLARIFICATION_MISSING');
        if (previousProposal && (proposal.operationId === previousProposal.operationId || proposal.revision <= previousProposal.revision)) {
          throw new TypeError('QUALIFICATION_REFINEMENT_PROPOSAL_STALE');
        }
        if (!observedTools.has('search_skills') || !observedTools.has('read_skill')
          || !current.toolTrace?.some(trace => trace.name === 'preview_skills' && trace.status === 'data')) {
          throw new TypeError('QUALIFICATION_OPERATOR_TOOL_TRACE_INCOMPLETE');
        }
      }
      const changedGoal = manifest.operatorDialogue.changedGoal;
      if (changedGoal && !changedGoalSent) {
        previousProposal = proposal;
        segmentStarted = performance.now();
        await client.message(taskId, changedGoal.requestId, current.revision, changedGoal.text, signal);
        const queued = await client.readTask(taskId, signal);
        if (queued.taskId !== taskId || queued.status !== 'QUEUED' || queued.revision <= current.revision
          || queued.counters.decisions !== current.counters.decisions || queued.counters.tools !== current.counters.tools || queued.proposal) {
          throw new TypeError('QUALIFICATION_CHANGED_GOAL_NOT_BOUND');
        }
        changedGoalSent = true;
        current = queued;
        continue;
      }
      return current;
    }
    if (current.status !== 'WAITING_INPUT' || !current.question || current.proposal) throw new TypeError('QUALIFICATION_DIALOGUE_STOPPED');
    if (manifest.wpR4Study && !manifest.operatorDialogue.replies[replyIndex]) return current;
    if (current.counters.decisions >= manifest.limits.maxOperatorCalls || current.counters.tools >= manifest.limits.maxOperatorTools
      || !manifest.operatorDialogue.replies[replyIndex]) throw new TypeError('QUALIFICATION_DIALOGUE_BOUNDS');
    signal?.throwIfAborted();
    segmentStarted = performance.now();
    await client.reply(taskId, replyIndex, current.revision, signal);
    const queued = await client.readTask(taskId, signal);
    if (queued.taskId !== taskId || queued.status !== 'QUEUED' || queued.revision <= current.revision
      || queued.counters.decisions !== current.counters.decisions || queued.counters.tools !== current.counters.tools) {
      throw new TypeError('QUALIFICATION_REPLY_NOT_BOUND');
    }
    current = queued;
    replyIndex++;
  }
}
