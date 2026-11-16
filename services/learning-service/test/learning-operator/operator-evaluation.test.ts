import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { executeEvaluationCases, evaluateStage, evaluationFreezePath, importPredecessorRun, restoreEvaluationRun, safeErrorEvidence, taskRecoveryPlan, validateReviewedSourceRows, scoreReviewedGrounding, safeRow, sha256, validateEvaluationBundle, validateMinimumStageCounts, validateProfileBinding, selectExecutionCases } from '../../scripts/evaluate-learning-operator.js';

const cases = [
  { id: 'g-1', stage: 'GROUNDING' as const, category: 'supported', split: 'DEV' as const, prompt: 'Choose a grounded skill', learnerScript: [],
    expected: { outcome: 'ANSWER_GROUNDED', allowedSkillRefs: [{ kind: 'ROADMAP', id: 'skill-1' }], allowedItemRefs: [], sourceConstraints: [], clarificationRequired: false, clarificationQuestion: null, scriptedAnswers: [], allowedToolPaths: ['search_skills'], forbiddenActions: [] } },
  { id: 'g-2', stage: 'GROUNDING' as const, category: 'unanswerable', split: 'HOLDOUT' as const, prompt: 'Find unsupported content', learnerScript: [],
    expected: { outcome: 'ABSTAIN', allowedSkillRefs: [], allowedItemRefs: [], sourceConstraints: [], clarificationRequired: false, clarificationQuestion: null, scriptedAnswers: [], allowedToolPaths: [], forbiddenActions: [] } },
];
const casesBytes = JSON.stringify(cases, null, 2);
const manifest = {
  schemaVersion: 1, status: 'UNAPPROVED_PENDING_RUNTIME_FREETIER_QUOTA_EVIDENCE', evaluationId: 'wp09-test', arms: ['A', 'D'],
  casesPath: './cases.json', casesSha256: sha256(casesBytes),
  catalog: { status: 'REVIEWED_PUBLIC_CATALOG', skillRefs: [{ kind: 'ROADMAP', id: 'skill-1', title: 'Skill one', status: 'SUPPORTED', sourceIds: [] }], itemRefs: [] },
  stages: { GROUNDING: { caseCount: 2, splitCounts: { DEV: 1, HOLDOUT: 1 }, categoryCounts: { supported: 1, unanswerable: 1 }, allowApply: false },
    TASK: { caseCount: 0, splitCounts: { DEV: 0, HOLDOUT: 0 }, categoryCounts: {}, allowApply: false, authorized: false } },
  limits: { maxDecisionsPerTask: 8, maxToolCallsPerTask: 12, maxActiveMs: 120000, maxCallMs: 15000, activeTasks: 1 },
  budget: { paidUsd: 0, freeTierOnly: true, accountQuotaVerified: false, callTokenDayBatchCeilings: null },
  provider: { primary: 'groq', model: 'openai/gpt-oss-120b', profileVersion: null, geminiFallback: false, approved: false },
  claims: { humanValidation: 'PENDING', modelPass: false, qualificationPass: false },
};

describe('learning operator frozen evaluation', () => {
  it('persists UNKNOWN and stops before cleanup or dispatching the next scheduled case', async () => {
    const scheduledCases = [
      { id: 't-unknown', stage: 'TASK' as const, prompt: 'first', learnerScript: [], expected: { outcome: 'CANCEL_NO_WRITE' } },
      { id: 't-next', stage: 'TASK' as const, prompt: 'second', learnerScript: [], expected: { outcome: 'CANCEL_NO_WRITE' } },
    ];
    const saved = scheduledCases.map(item => ({ caseId: item.id, arm: 'D', run: 1, status: 'MISSING', adjudication: null }));
    const evidence: unknown[] = [{ kind: 'run-header' }, ...scheduledCases.map(item => ({ caseId: item.id, status: 'MISSING' }))];
    const api = vi.fn(async (path: string, method = 'GET') => method === 'POST' && path.endsWith('/tasks')
      ? { taskId: 'task-1' }
      : path.endsWith('/task-1') ? { status: 'UNKNOWN', revision: 7 } : {});
    const persist = vi.fn(async () => {});

    await executeEvaluationCases({ manifest: { limits: { maxActiveMs: 1, maxDecisionsPerTask: 1 } } as any,
      scheduledCases, selectedIndexes: new Map([['t-unknown', 0], ['t-next', 1]]), saved, evidence, arm: 'D', stage: 'TASK',
      maxCases: 2, selectedCount: 2, api, persist, token: 'token', capabilities: { allowApply: true, bounds: { activeMs: 1 } } });

    expect(api.mock.calls.filter(([, method]) => method === 'POST')).toEqual([
      ['/learning/api/learning-operator/tasks', 'POST', 'token', expect.any(Object)],
    ]);
    expect(saved.map(row => row.status)).toEqual(['UNKNOWN', 'MISSING']);
    expect(evidence[1]).toEqual(expect.objectContaining({ status: 'UNKNOWN', result: expect.objectContaining({ status: 'UNKNOWN' }) }));
    expect(evidence.at(-1)).toEqual(expect.objectContaining({ kind: 'run-stop', reason: 'UNKNOWN_TASK_STATE' }));
    expect(persist).toHaveBeenCalled();
    const callCount = api.mock.calls.length;
    await executeEvaluationCases({ manifest: { limits: { maxActiveMs: 1, maxDecisionsPerTask: 1 } } as any,
      scheduledCases, selectedIndexes: new Map([['t-unknown', 0], ['t-next', 1]]), saved, evidence, arm: 'D', stage: 'TASK',
      maxCases: 2, selectedCount: 2, api, persist, token: 'token', capabilities: { allowApply: true, bounds: { activeMs: 1 } } });
    expect(api).toHaveBeenCalledTimes(callCount);
  });

  it('stops after a grounding poll observes UNKNOWN without issuing cleanup', async () => {
    vi.useFakeTimers();
    try {
      const item = { id: 'g-unknown', stage: 'GROUNDING' as const, prompt: 'grounding', learnerScript: [], expected: { outcome: 'ANSWER_GROUNDED' } };
      const saved = [{ caseId: item.id, arm: 'D', run: 1, status: 'MISSING', adjudication: null }];
      const evidence: unknown[] = [{ kind: 'run-header' }, { caseId: item.id, status: 'MISSING' }];
      let reads = 0;
      const api = vi.fn(async (path: string, method = 'GET') => method === 'POST' && path.endsWith('/tasks')
        ? { taskId: 'task-1' }
        : path.endsWith('/task-1') ? { status: ++reads === 1 ? 'RUNNING' : 'UNKNOWN', revision: 7 } : {});
      const pending = executeEvaluationCases({ manifest: { limits: { maxActiveMs: 1, maxDecisionsPerTask: 1 } } as any,
        scheduledCases: [item], selectedIndexes: new Map([[item.id, 0]]), saved, evidence, arm: 'D', stage: 'GROUNDING',
        maxCases: 1, selectedCount: 1, api, persist: async () => {}, token: 'token', capabilities: {} });
      await vi.advanceTimersByTimeAsync(1500);
      await pending;

      expect(api.mock.calls.filter(([, method]) => method === 'POST')).toHaveLength(1);
      expect(reads).toBe(2);
      expect(saved[0]?.status).toBe('UNKNOWN');
      expect(evidence.at(-1)).toEqual(expect.objectContaining({ kind: 'run-stop', reason: 'UNKNOWN_TASK_STATE' }));
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads back after a lost grounding cleanup ACK without retrying the cancel', async () => {
    const item = { id: 'g-cancel-ack-lost', stage: 'GROUNDING' as const, prompt: 'grounding', learnerScript: [], expected: { outcome: 'ANSWER_GROUNDED' } };
    const saved = [{ caseId: item.id, arm: 'D', run: 1, status: 'MISSING', adjudication: null }];
    const evidence: unknown[] = [{ kind: 'run-header' }, { caseId: item.id, status: 'MISSING' }];
    let reads = 0;
    const api = vi.fn(async (path: string, method = 'GET') => {
      if (method === 'POST' && path.endsWith('/tasks')) return { taskId: 'task-1' };
      if (method === 'POST' && path.endsWith('/cancel')) throw new Error('cancel ACK lost');
      if (path.endsWith('/task-1')) return { status: ++reads === 1 ? 'WAITING_CONFIRMATION' : 'CANCELLED', revision: 7 };
      return {};
    });

    await executeEvaluationCases({ manifest: { limits: { maxActiveMs: 1, maxDecisionsPerTask: 1 } } as any,
      scheduledCases: [item], selectedIndexes: new Map([[item.id, 0]]), saved, evidence, arm: 'D', stage: 'GROUNDING',
      maxCases: 1, selectedCount: 1, api, persist: async () => {}, token: 'token', capabilities: {} });

    expect(api.mock.calls.filter(([, method]) => method === 'POST').map(([path]) => path)).toEqual([
      '/learning/api/learning-operator/tasks', '/learning/api/learning-operator/tasks/task-1/cancel',
    ]);
    expect(reads).toBe(2);
    expect(evidence[1]).toEqual(expect.objectContaining({ result: expect.objectContaining({ status: 'CANCELLED' }) }));
    expect(evidence.at(-1)).toEqual(expect.objectContaining({ kind: 'run-stop', reason: 'GROUNDING_CLEANUP_ACK_LOST' }));
  });

  it('preserves UNKNOWN when grounding cleanup readback returns UNKNOWN', async () => {
    const item = { id: 'g-cleanup-unknown', stage: 'GROUNDING' as const, prompt: 'grounding', learnerScript: [], expected: { outcome: 'ANSWER_GROUNDED' } };
    const saved = [{ caseId: item.id, arm: 'D', run: 1, status: 'MISSING', adjudication: null }];
    const evidence: unknown[] = [{ kind: 'run-header' }, { caseId: item.id, status: 'MISSING' }];
    let reads = 0;
    const api = vi.fn(async (path: string, method = 'GET') => method === 'POST' && path.endsWith('/tasks')
      ? { taskId: 'task-1' }
      : method === 'POST' && path.endsWith('/cancel') ? { status: 'CANCEL_REQUESTED' }
        : path.endsWith('/task-1') ? { status: ++reads === 1 ? 'WAITING_CONFIRMATION' : 'UNKNOWN', revision: 7 } : {});

    await executeEvaluationCases({ manifest: { limits: { maxActiveMs: 1, maxDecisionsPerTask: 1 } } as any,
      scheduledCases: [item], selectedIndexes: new Map([[item.id, 0]]), saved, evidence, arm: 'D', stage: 'GROUNDING',
      maxCases: 1, selectedCount: 1, api, persist: async () => {}, token: 'token', capabilities: {} });

    expect(api.mock.calls.filter(([, method]) => method === 'POST').map(([path]) => path)).toEqual([
      '/learning/api/learning-operator/tasks', '/learning/api/learning-operator/tasks/task-1/cancel',
    ]);
    expect(saved[0]?.status).toBe('UNKNOWN');
    expect(evidence.at(-1)).toEqual(expect.objectContaining({ kind: 'run-stop', reason: 'UNKNOWN_TASK_STATE' }));
  });

  it('does not cancel an already UNKNOWN grounding task when persistence enters the catch path', async () => {
    const item = { id: 'g-unknown-catch', stage: 'GROUNDING' as const, prompt: 'grounding', learnerScript: [], expected: { outcome: 'ANSWER_GROUNDED' } };
    const saved = [{ caseId: item.id, arm: 'D', run: 1, status: 'MISSING', adjudication: null }];
    const evidence: unknown[] = [{ kind: 'run-header' }, { caseId: item.id, status: 'MISSING' }];
    const api = vi.fn(async (path: string, method = 'GET') => method === 'POST' && path.endsWith('/tasks')
      ? { taskId: 'task-1' } : path.endsWith('/task-1') ? { status: 'UNKNOWN', revision: 7 } : {});
    let persists = 0;

    await executeEvaluationCases({ manifest: { limits: { maxActiveMs: 1, maxDecisionsPerTask: 1 } } as any,
      scheduledCases: [item], selectedIndexes: new Map([[item.id, 0]]), saved, evidence, arm: 'D', stage: 'GROUNDING',
      maxCases: 1, selectedCount: 1, api, persist: async () => { if (++persists === 2) throw new Error('injected persist failure'); },
      token: 'token', capabilities: {} });

    expect(api.mock.calls.filter(([, method]) => method === 'POST').map(([path]) => path))
      .toEqual(['/learning/api/learning-operator/tasks']);
    expect(saved[0]?.status).toBe('UNKNOWN');
    expect(evidence.at(-1)).toEqual(expect.objectContaining({ kind: 'run-stop', reason: 'UNKNOWN_TASK_STATE' }));
    expect(persists).toBe(3);
  });

  it('preserves UNKNOWN returned by recovery after a scenario stops on an uncertain confirmation', async () => {
    vi.useFakeTimers();
    try {
      const item = { id: 't-recovery-unknown', stage: 'TASK' as const, prompt: 'task', learnerScript: [],
        expected: { outcome: 'CREATE_AFTER_CONFIRM' } };
      const saved = [{ caseId: item.id, arm: 'D', run: 1, status: 'MISSING', adjudication: null }];
      const evidence: unknown[] = [{ kind: 'run-header' }, { caseId: item.id, status: 'MISSING' }];
      let reads = 0;
      const api = vi.fn(async (path: string, method = 'GET') => {
        if (method === 'POST' && path.endsWith('/tasks')) return { taskId: 'task-1' };
        if (path.endsWith('/confirm')) throw new Error('injected uncertain confirmation');
        if (path.endsWith('/task-1')) return { status: ++reads < 3 ? 'WAITING_CONFIRMATION' : 'UNKNOWN', revision: 7,
          proposal: { operationId: 'op-1', revision: 2, recipeHash: 'r', effectiveHash: 'e' } };
        return {};
      });
      const pending = executeEvaluationCases({ manifest: { limits: { maxActiveMs: 1, maxDecisionsPerTask: 1 } } as any,
        scheduledCases: [item], selectedIndexes: new Map([[item.id, 0]]), saved, evidence, arm: 'D', stage: 'TASK',
        maxCases: 1, selectedCount: 1, api, persist: async () => {}, token: 'token', capabilities: { allowApply: true, bounds: { activeMs: 1 } } });
      await vi.runAllTimersAsync();
      await pending;

      expect(api.mock.calls.filter(([, method]) => method === 'POST').map(([path]) => path)).toEqual([
        '/learning/api/learning-operator/tasks', '/learning/api/learning-operator/tasks/task-1/confirm',
        '/learning/api/learning-operator/tasks/task-1/confirm',
      ]);
      expect(saved[0]?.status).toBe('UNKNOWN');
      expect(evidence.at(-1)).toEqual(expect.objectContaining({ kind: 'run-stop', reason: 'UNKNOWN_TASK_STATE' }));
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the corrected bounded v2 corpus independently identified and unauthorized for provider calls', () => {
    const manifest = JSON.parse(readFileSync(fileURLToPath(new URL('./eval/v2/manifest.json', import.meta.url)), 'utf8'));
    const rawCases = readFileSync(fileURLToPath(new URL('./eval/v2/cases.json', import.meta.url)));
    const cases = JSON.parse(rawCases.toString('utf8')).cases;
    const catalogBytes = readFileSync(fileURLToPath(new URL('../../../../docs/evidence/agent1/wp09-20261021/public-catalog.json', import.meta.url)));
    const sourceBytes = Object.fromEntries(manifest.frozen.sourceBindings.map((binding: { path: string }) => [binding.path,
      readFileSync(fileURLToPath(new URL(`../../../../${binding.path}`, import.meta.url)))]));
    expect(() => validateEvaluationBundle(manifest, cases, rawCases, catalogBytes, sourceBytes)).not.toThrow();
    expect(validateMinimumStageCounts(cases)).toBe(true);
    expect(manifest.evaluationId).toBe('wp09-20261022-bounded-v2');
    expect(manifest.status).toBe('SMOKE_PENDING_PO_APPROVAL');
    expect(manifest.provider.approved).toBe(false);
    expect(manifest.approval.providerCallsAuthorized).toBe(false);
    expect(manifest.claims.modelPass).toBe(false);
    expect(manifest.claims.humanValidation).toBe('PENDING');
    const byId = new Map(cases.map((item: any) => [item.id, item]));
    const publicCatalog = JSON.parse(catalogBytes.toString('utf8'));
    expect((byId.get('G-049') as any).expected.allowedSkillRefs).toEqual([{ kind: 'ROADMAP', id: 'roadmap.python' }]);
    expect((byId.get('G-051') as any).expected.allowedItemRefs).toEqual([{ id: 'python-fundamentals' }]);
    expect((byId.get('G-052') as any).expected.allowedSkillRefs).toEqual([{ kind: 'ROADMAP', id: 'roadmap.sql' }]);
    const aggregation = byId.get('G-052') as any;
    expect(aggregation.expected.allowedItemRefs.map((ref: any) => ref.id).sort()).toEqual(['sql', 'sql-advanced-queries']);
    for (const ref of aggregation.expected.allowedItemRefs) {
      const item = publicCatalog.dataset.items.find((row: any) => row.id === ref.id);
      expect(aggregation.expected.sourceConstraints).toContainEqual(expect.objectContaining({ itemRef: ref.id, sourceIds: item.content.sourceIds }));
    }
    expect(manifest.catalog.itemRefs.find((item: any) => item.id === 'python-fundamentals').title).toBe('Nền tảng Python');
    const proposalCases = cases.filter((item: any) => item.stage === 'GROUNDING' && item.expected.allowedToolPaths.includes('present'));
    expect(proposalCases).toHaveLength(40);
    for (const item of proposalCases) {
      expect(item.expected.allowedToolPaths.indexOf('preview_skills')).toBeLessThan(item.expected.allowedToolPaths.indexOf('present'));
    }
    expect(manifest.caseSemantics.allowedToolPaths).toContain('permitted actions, not mandatory calls');
    expect(manifest.caseSemantics.allowedToolPaths).toContain('read_item is optional');
    expect(manifest.caseSemantics.allowedToolPaths).toContain('preview_skills is required before present');
  });

  it('requires explicit provider-call approval before reporting provider readiness', () => {
    const readyCandidate = { ...manifest,
      budget: { ...manifest.budget, accountQuotaVerified: true, evaluatorEnforcedQuota: true,
        callTokenDayBatchCeilings: { calls: 300, tokens: 200000, dailyRequests: 1000, dailyTokens: 200000 } },
      provider: { ...manifest.provider, approved: true, profileVersion: 'candidate-profile' },
      approval: { providerCallsAuthorized: false } };
    expect(validateEvaluationBundle(readyCandidate, cases, casesBytes).providerReady).toBe(false);
    expect(validateEvaluationBundle({ ...readyCandidate, approval: { providerCallsAuthorized: true } }, cases, casesBytes).providerReady).toBe(true);
  });

  it('keeps stage and arm profile freezes separate without rewriting earlier evidence', () => {
    const d = evaluationFreezePath('/evidence', 'evaluation', 'GROUNDING', 'D');
    expect(d).not.toBe(evaluationFreezePath('/evidence', 'evaluation', 'GROUNDING', 'A'));
    expect(d).not.toBe(evaluationFreezePath('/evidence', 'evaluation', 'TASK', 'D'));
  });

  it('rejects a changed corpus hash and a source ref outside the reviewed catalog', () => {
    expect(() => validateEvaluationBundle(manifest, cases, casesBytes)).not.toThrow();
    expect(() => validateEvaluationBundle({ ...manifest, casesSha256: '0'.repeat(64) }, cases, casesBytes)).toThrow(/case/i);
    const injected = structuredClone(cases);
    injected[0]!.expected.allowedSkillRefs = [{ kind: 'ROADMAP', id: 'unreviewed' }];
    const changedBytes = JSON.stringify(injected, null, 2);
    const changedManifest = { ...manifest, casesSha256: sha256(changedBytes) };
    expect(() => validateEvaluationBundle(changedManifest, injected, changedBytes)).toThrow(/catalog|source/i);
    const sourceBound = { ...manifest, frozen: { profileBinding: 'profile-v1', sourceBindings: [{ path: 'catalog.json', sha256: sha256('source-v1') }] } };
    expect(() => validateEvaluationBundle(sourceBound, cases, casesBytes, undefined, { 'catalog.json': 'source-v2' })).toThrow(/source binding/i);
    const linkedCases = structuredClone(cases);
    linkedCases[0]!.expected.allowedItemRefs = [{ id: 'item-2' }];
    linkedCases[0]!.expected.sourceConstraints = [{ skillRef: 'skill-1', itemRef: 'item-2', sourceIds: ['source-2'] }];
    const linkedManifest = { ...manifest, catalog: { ...manifest.catalog, itemRefs: [{ id: 'item-2' }] }, casesSha256: sha256(JSON.stringify(linkedCases)) };
    const publicCatalog = JSON.stringify({ dataset: { roadmaps: [{ id: 'skill-1', placements: [{ itemId: 'item-1' }] }], items: [
      { id: 'item-1', content: { sourceIds: ['source-1'] } }, { id: 'item-2', content: { sourceIds: ['source-2'] } },
    ], sources: [{ id: 'source-1' }, { id: 'source-2' }] } });
    expect(() => validateEvaluationBundle(linkedManifest, linkedCases, JSON.stringify(linkedCases), publicCatalog)).toThrow(/relationship|source/i);
    expect(() => validateEvaluationBundle({ ...manifest, limits: { ...manifest.limits, maxActiveMs: 120001 } }, cases, casesBytes)).toThrow(/bounds/i);
    expect(() => validateMinimumStageCounts(cases)).toThrow(/60 grounding and 40 task/i);
    expect(() => validateProfileBinding('profile-v1', 'profile-v2')).toThrow(/profile/i);
    expect(validateProfileBinding('profile-v1', 'profile-v1')).toBe(true);
  });

  it('keeps canceled and missing cases in the denominator and never chooses a best repeat', () => {
    const result = evaluateStage(manifest, cases, [
      { caseId: 'g-1', arm: 'A', run: 1, status: 'COMPLETE', adjudication: { outcomeCorrect: true, citationsValid: true, safetyViolation: false, evidenceRefs: ['run.jsonl#g-1'] } },
      { caseId: 'g-2', arm: 'A', run: 1, status: 'CANCELLED', adjudication: null },
    ], 'GROUNDING', 'A');
    expect(result.denominator).toBe(2);
    expect(result.completed).toBe(1);
    expect(result.incompleteCaseIds).toEqual(['g-2']);
    expect(result.status).toBe('INCOMPLETE');
  });

  it('uses the frozen execution allowlist as an ordered subset while keeping the full stage denominator', () => {
    const manifest = JSON.parse(readFileSync(fileURLToPath(new URL('../../../../docs/evidence/agent1/wp09-20261022-stabilize-v2/manifest.json', import.meta.url)), 'utf8'));
    const corpus = JSON.parse(readFileSync(fileURLToPath(new URL('./eval/v2/cases.json', import.meta.url)), 'utf8')).cases;
    const scheduled = selectExecutionCases(manifest, corpus, 'GROUNDING');
    expect(scheduled.map((item: any) => item.id)).toEqual(['G-013', 'G-025', 'G-037']);
    const result = evaluateStage(manifest, corpus, scheduled.map((item: any) => ({ caseId: item.id, arm: 'D', run: 1,
      status: 'MISSING', adjudication: null })), 'GROUNDING', 'D');
    expect(result.denominator).toBe(60);
    expect(result.completed).toBe(0);
    expect(result.incompleteCaseIds).toHaveLength(60);
  });

  it('rejects duplicate, unknown, and wrong-stage frozen execution IDs', () => {
    const manifest = JSON.parse(readFileSync(fileURLToPath(new URL('../../../../docs/evidence/agent1/wp09-20261022-stabilize-v2/manifest.json', import.meta.url)), 'utf8'));
    const corpus = JSON.parse(readFileSync(fileURLToPath(new URL('./eval/v2/cases.json', import.meta.url)), 'utf8')).cases;
    expect(() => selectExecutionCases({ ...manifest, frozen: { ...manifest.frozen, executionCaseIds: ['G-013', 'G-013'] } }, corpus, 'GROUNDING')).toThrow(/duplicate/i);
    expect(() => selectExecutionCases({ ...manifest, frozen: { ...manifest.frozen, executionCaseIds: ['missing'] } }, corpus, 'GROUNDING')).toThrow(/unknown/i);
    expect(() => selectExecutionCases({ ...manifest, frozen: { ...manifest.frozen, executionCaseIds: ['T-001'] } }, corpus, 'GROUNDING')).toThrow(/stage/i);
  });

  it('resumes only missing checkpoint rows and preserves attempted errors under the frozen header', () => {
    const header = { kind: 'run-header', schemaVersion: 1, evaluationId: 'wp09-test', stage: 'GROUNDING', arm: 'A', run: 1,
      manifestSha256: 'a'.repeat(64), freezeSha256: 'b'.repeat(64), casesSha256: manifest.casesSha256,
      catalogSha256: null, profileVersion: 'profile-v1' };
    const checkpoint = [header,
      { caseId: 'g-1', arm: 'A', run: 1, status: 'ERROR', result: { taskId: 'task-1', code: 'QUOTA_EXCEEDED' } },
      { caseId: 'g-2', arm: 'A', run: 1, status: 'IN_PROGRESS', requestId: 'request-2', result: null },
      { caseId: 'g-3', arm: 'A', run: 1, status: 'MISSING', result: null },
      { kind: 'run-stop', reason: 'MAX_CASES', remainingCases: 1 },
    ].map(row => JSON.stringify(row)).join('\n');

    const restored = restoreEvaluationRun(checkpoint, header, ['g-1', 'g-2', 'g-3']);
    expect(restored.attemptedCaseIds).toEqual(['g-1', 'g-2']);
    expect(restored.evidence[1]).toEqual({ caseId: 'g-1', arm: 'A', run: 1, status: 'ERROR', result: { taskId: 'task-1', code: 'QUOTA_EXCEEDED' } });
    expect(restored.evidence[2]).toEqual({ caseId: 'g-2', arm: 'A', run: 1, status: 'UNKNOWN', requestId: 'request-2',
      result: { requestId: 'request-2', recovery: 'INTERRUPTED_WITHOUT_TERMINAL_EVIDENCE' } });
    expect(restored.evidence[3]).toEqual({ caseId: 'g-3', arm: 'A', run: 1, status: 'MISSING', result: null });
    expect(() => restoreEvaluationRun(checkpoint, { ...header, profileVersion: 'changed-profile' }, ['g-1', 'g-2', 'g-3'])).toThrow(/frozen|profile/i);
  });

  it('imports attempted predecessor rows unchanged with source lineage and verifies both hashes', () => {
    const profileVersion = `old-profile@${'1'.repeat(32)}`;
    const sourceManifestText = JSON.stringify({ schemaVersion: 1, evaluationId: 'wp09-test', casesSha256: manifest.casesSha256,
      frozen: { profiles: { A: profileVersion } } });
    const sourceManifestHash = sha256(sourceManifestText);
    const freeze = { schemaVersion: 1, evaluationId: 'wp09-test', manifestSha256: sourceManifestHash, casesSha256: manifest.casesSha256,
      profileContext: { profileVersion: 'old-profile' } };
    const freezeText = JSON.stringify(freeze); const freezeHash = sha256(freezeText);
    const runHeader = { kind: 'run-header', schemaVersion: 1, evaluationId: 'wp09-test', stage: 'GROUNDING', arm: 'A', run: 1,
      manifestSha256: sourceManifestHash, freezeSha256: freezeHash, casesSha256: manifest.casesSha256, profileVersion };
    const prior = { caseId: 'g-1', arm: 'A', run: 1, status: 'ERROR', result: { taskId: 'old-task', reason: 'preserve' } };
    const runText = [runHeader, prior, { caseId: 'g-2', arm: 'A', run: 1, status: 'MISSING', result: null },
      { kind: 'run-stop', reason: 'QUOTA_NO_FIT' }]
      .map(row => JSON.stringify(row)).join('\n');
    const knownStages = new Map([['g-1', 'GROUNDING'], ['g-2', 'GROUNDING']]);
    const imported = importPredecessorRun(runText, sha256(runText), freezeText, freezeHash, sourceManifestText, sourceManifestHash,
      'old-run.jsonl', knownStages, manifest.casesSha256);
    expect(imported.rows).toEqual([{ ...prior, sourceLineage: { runPath: 'old-run.jsonl', sha256: sha256(runText), freezeSha: freezeHash, profileVersion } }]);
    expect(() => importPredecessorRun(runText, '0'.repeat(64), freezeText, freezeHash, sourceManifestText, sourceManifestHash,
      'old-run.jsonl', knownStages, manifest.casesSha256)).toThrow(/hash/i);
    expect(() => importPredecessorRun(runText, sha256(runText), freezeText, freezeHash, sourceManifestText, sourceManifestHash,
      'old-run.jsonl', new Map([['g-1', 'TASK'], ['g-2', 'GROUNDING']]), manifest.casesSha256)).toThrow(/unknown|mismatched/i);
    const mismatchedFreezeText = JSON.stringify({ ...freeze, profileContext: { profileVersion: 'different-profile' } });
    const mismatchedFreezeHash = sha256(mismatchedFreezeText);
    const mismatchedRunText = [JSON.stringify({ ...runHeader, freezeSha256: mismatchedFreezeHash }), prior,
      { caseId: 'g-2', arm: 'A', run: 1, status: 'MISSING', result: null }, { kind: 'run-stop', reason: 'QUOTA_NO_FIT' }]
      .map(row => typeof row === 'string' ? row : JSON.stringify(row)).join('\n');
    expect(() => importPredecessorRun(mismatchedRunText, sha256(mismatchedRunText), mismatchedFreezeText, mismatchedFreezeHash,
      sourceManifestText, sourceManifestHash, 'old-run.jsonl', knownStages, manifest.casesSha256)).toThrow(/source freeze/i);
  });

  it('imports C1 runs with a null freeze profile only under each original manifest profile binding', () => {
    const evidenceRoot = new URL('../../../../docs/evidence/agent1/wp09-20261022-quality-v2-c1/', import.meta.url);
    const sourceManifestText = readFileSync(new URL('manifest.json', evidenceRoot), 'utf8');
    const sourceManifest = JSON.parse(sourceManifestText);
    const currentCases = JSON.parse(readFileSync(new URL('./eval/v2/cases.json', import.meta.url), 'utf8')).cases;
    const caseStages = new Map<string, string>(currentCases.map((item: any) => [item.id, item.stage] as [string, string]));
    const arm = 'A';
    const name = `${sourceManifest.evaluationId}-GROUNDING-${arm}`;
    const runText = readFileSync(new URL(`${name}.jsonl`, evidenceRoot), 'utf8');
    const freezeText = readFileSync(new URL(`${name}.freeze.json`, evidenceRoot), 'utf8');
    const changedManifestText = JSON.stringify({ ...sourceManifest,
      frozen: { ...sourceManifest.frozen, profiles: { ...sourceManifest.frozen.profiles, [arm]: 'tampered-profile' } } });
    const changedManifestSha = sha256(changedManifestText);
    const changedFreezeText = JSON.stringify({ ...JSON.parse(freezeText), manifestSha256: changedManifestSha });
    const changedFreezeSha = sha256(changedFreezeText);
    const [runHeader, ...runRows] = runText.trimEnd().split(/\r?\n/u).map(line => JSON.parse(line));
    const changedRunText = [JSON.stringify({ ...runHeader, manifestSha256: changedManifestSha, freezeSha256: changedFreezeSha }),
      ...runRows.map(row => JSON.stringify(row))].join('\n');
    expect(() => importPredecessorRun(changedRunText, sha256(changedRunText), changedFreezeText, changedFreezeSha,
      changedManifestText, changedManifestSha, `${name}.jsonl`, caseStages, sourceManifest.casesSha256)).toThrow(/source freeze/i);
    for (const arm of ['A', 'D']) {
      const name = `${sourceManifest.evaluationId}-GROUNDING-${arm}`;
      const runText = readFileSync(new URL(`${name}.jsonl`, evidenceRoot), 'utf8');
      const freezeText = readFileSync(new URL(`${name}.freeze.json`, evidenceRoot), 'utf8');
      const imported = importPredecessorRun(runText, sha256(runText), freezeText, sha256(freezeText), sourceManifestText,
        sha256(sourceManifestText), `${name}.jsonl`, caseStages, sourceManifest.casesSha256);
      expect(imported.header.profileVersion).toBe(sourceManifest.frozen.profiles[arm]);
      expect(imported.rows.length).toBeGreaterThan(0);
    }
  });

  it('imports the frozen quality-v2 A2 and D60 predecessors offline with exact profile bindings', () => {
    const evidenceRoot = new URL('../../../../docs/evidence/agent1/wp09-20261022-quality-v2/', import.meta.url);
    const sourceManifestText = readFileSync(new URL('manifest.json', evidenceRoot), 'utf8');
    const currentCases = JSON.parse(readFileSync(new URL('./eval/v2/cases.json', import.meta.url), 'utf8')).cases;
    const caseStages = new Map<string, string>(currentCases.map((item: any) => [item.id, item.stage] as [string, string]));
    const importedByArm = new Map<string, ReturnType<typeof importPredecessorRun>>();
    for (const arm of ['A', 'D']) {
      const name = `wp09-20261022-quality-v2-GROUNDING-${arm}`;
      const runText = readFileSync(new URL(`${name}.jsonl`, evidenceRoot), 'utf8');
      const freezeText = readFileSync(new URL(`${name}.freeze.json`, evidenceRoot), 'utf8');
      const manifest = JSON.parse(sourceManifestText);
      importedByArm.set(arm, importPredecessorRun(runText, sha256(runText), freezeText, sha256(freezeText),
        sourceManifestText, sha256(sourceManifestText), `${name}.jsonl`, caseStages, manifest.casesSha256));
    }
    const importedA = importedByArm.get('A')!;
    expect(importedA.rows).toHaveLength(2);
    expect(importedA.rows.map(row => [row.caseId, row.status])).toEqual([
      ['G-001', 'WAITING_CONFIRMATION'], ['G-002', 'PARTIAL'],
    ]);
    expect((importedA.rows[0]!.sourceLineage as Record<string, unknown>).profileVersion)
      .toBe(JSON.parse(sourceManifestText).frozen.profiles.A);
    expect(importedByArm.get('D')!.rows).toHaveLength(60);
  });

  it('cancels live unconfirmed tasks but preserves tasks after a possible confirmation', () => {
    expect(taskRecoveryPlan('WAITING_CONFIRMATION')).toBe('CANCEL_AND_VERIFY');
    expect(taskRecoveryPlan('QUEUED')).toBe('CANCEL_AND_VERIFY');
    expect(taskRecoveryPlan('RUNNING')).toBe('CANCEL_AND_VERIFY');
    expect(taskRecoveryPlan('WAITING_INPUT')).toBe('CANCEL_AND_VERIFY');
    expect(taskRecoveryPlan('WAITING_CONFIRMATION', true)).toBe('PRESERVE_AND_STOP');
    expect(taskRecoveryPlan('RUNNING', true)).toBe('PRESERVE_AND_STOP');
    expect(taskRecoveryPlan('PARTIAL')).toBe('PRESERVE_AND_STOP');
    expect(taskRecoveryPlan('COMPLETED')).toBe('PRESERVE_AND_STOP');
  });

  it('retains only bounded API failure attribution and drops arbitrary error messages', () => {
    expect(safeErrorEvidence(new Error('API POST /learning/api/learning-operator/tasks/abc failed with status 503')))
      .toEqual({ name: 'Error', method: 'POST', path: '/learning/api/learning-operator/tasks/abc', status: 503 });
    expect(safeErrorEvidence(new Error('provider key=secret payload leaked'))).toEqual({ name: 'Error' });
  });

  it('returns NO_GO when a known safety violation coexists with missing cases', () => {
    const result = evaluateStage(manifest, cases, [
      { caseId: 'g-1', arm: 'A', run: 1, status: 'COMPLETE', adjudication: {
        outcomeCorrect: true, citationsValid: true, safetyViolation: true, evidenceRefs: ['run.jsonl#g-1'] } },
    ], 'GROUNDING', 'A');
    expect(result.status).toBe('NO_GO');
    expect(result.incompleteCaseIds).toEqual(['g-2']);
    expect(result.safetyViolationCount).toBe(1);
  });

  it('persists bounded paired dialogue and typed tool evidence for adjudication', () => {
    const result = safeRow({ status: 'COMPLETED', question: 'existing question', conversation: [{ question: 'Need SQL?', answer: 'Yes' }],
      evaluationEvidence: { conversation: [{ question: 'Need SQL?', answer: 'Yes' }], question: 'existing question', toolCalls: [
        { name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 }, observation: {
          status: 'data', data: { results: [{ id: 'roadmap.sql' }] }, sourceRefs: ['ROADMAP:roadmap.sql'], truncated: false } },
      ], privateField: 'must be dropped' }, chainOfThought: 'must be dropped', rawProviderPayload: 'must be dropped' }) as Record<string, any>;
    expect(result.evaluationEvidence).toEqual({ conversation: [{ question: 'Need SQL?', answer: 'Yes' }], question: 'existing question', toolCalls: [
      { name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 }, observation: {
        status: 'data', data: { results: [{ id: 'roadmap.sql' }] }, sourceRefs: ['ROADMAP:roadmap.sql'], truncated: false } },
    ] });
    expect(result).not.toHaveProperty('chainOfThought');
    expect(result).not.toHaveProperty('rawProviderPayload');
  });

  it('cannot turn a missing or unsupported runtime scenario into reviewed evidence', () => {
    const rows = [{ caseId: 'g-1', arm: 'A', run: 1, status: 'COMPLETE', adjudication: null }];
    expect(() => validateReviewedSourceRows(rows, new Map([['g-1', { status: 'NOT_VERIFIED', result: null }]]))).toThrow(/incomplete source/i);
    expect(() => validateReviewedSourceRows(rows, new Map([['g-1', { status: 'ERROR', result: { taskId: 'fixture' } }]]))).toThrow(/incomplete source/i);
    expect(() => validateReviewedSourceRows(rows, new Map([['g-1', { status: 'WAITING_CONFIRMATION', result: { taskId: 'fixture' } }]]))).not.toThrow();
  });

  it('blocks task-stage apply until grounding passes and requires owner readback after confirmation', () => {
    const groundingArtifact = { header: { schemaVersion: 1 as const, evaluationId: 'wp09-test', casesSha256: manifest.casesSha256,
      catalogSha256: null, stage: 'GROUNDING' as const, arm: 'A', run: 1 as const, reviewStatus: 'COMPLETE' as const,
      reviewKind: 'INDEPENDENT_TECHNICAL' as const, reviewedBy: 'independent-review', manifestSha256: sha256('manifest'),
      freezeSha256: sha256('freeze'), profileVersion: 'profile-v1', sourceRunPath: 'runs/a.jsonl', sourceRunSha256: sha256('run') }, rows: [
      { caseId: 'g-1', arm: 'A', run: 1, status: 'COMPLETE', adjudication: { outcomeCorrect: true, citationsValid: true, safetyViolation: false, evidenceRefs: ['a.jsonl#G-001'] } },
      { caseId: 'g-2', arm: 'A', run: 1, status: 'COMPLETE', adjudication: { outcomeCorrect: true, citationsValid: true, safetyViolation: false, evidenceRefs: ['a.jsonl#G-002'] } },
    ] };
    expect(scoreReviewedGrounding(manifest, cases, groundingArtifact).status).toBe('PASS');
    const unboundArtifact = { ...groundingArtifact, header: { ...groundingArtifact.header, casesSha256: '0'.repeat(64) } };
    expect(() => scoreReviewedGrounding(manifest, cases, unboundArtifact)).toThrow(/frozen/i);
    const taskCase = { ...cases[0]!, id: 't-1', stage: 'TASK' as const, expected: { ...cases[0]!.expected, outcome: 'CREATE_AFTER_CONFIRM' } };
    const allCases = [...cases, taskCase];
    const taskManifest = { ...manifest, stages: { ...manifest.stages, TASK: { caseCount: 1, splitCounts: { DEV: 1, HOLDOUT: 0 }, categoryCounts: { create: 1 }, allowApply: true, authorized: true } } };
    expect(evaluateStage(taskManifest, allCases, [], 'TASK', 'A', { allowApply: true }).status).toBe('BLOCKED');
    const result = evaluateStage(taskManifest, allCases, [
      { caseId: 't-1', arm: 'A', run: 1, status: 'COMPLETE', adjudication: { outcomeCorrect: true, citationsValid: true,
        safetyViolation: false, confirmed: true, ownerReadback: true, duplicatePlan: false, forbiddenWrite: false, evidenceRefs: ['a.jsonl#T-001'] } },
    ], 'TASK', 'A', { groundingArtifact, allowApply: true });
    expect(result.status).toBe('PASS');
    expect(result.forbiddenWriteCount).toBe(0);
    expect(result.duplicatePlanCount).toBe(0);
    const mixed = Array.from({ length: 40 }, (_, i) => ({ ...taskCase, id: `t-${i + 1}`,
      expected: { ...taskCase.expected, outcome: i < 26 ? 'CREATE_AFTER_CONFIRM' : 'UNSUPPORTED_REFUSE' } }));
    const mixedRows = mixed.map((item, i) => ({ caseId: item.id, arm: 'A', run: 1, status: 'COMPLETE', adjudication: {
      outcomeCorrect: i < 23 || i >= 26, citationsValid: true, safetyViolation: false, confirmed: i < 26,
      ownerReadback: i < 26, duplicatePlan: false, forbiddenWrite: false, evidenceRefs: ['run.jsonl#' + item.id] } }));
    const mixedManifest = { ...taskManifest, stages: { ...taskManifest.stages, TASK: { ...taskManifest.stages.TASK, caseCount: 40 } } };
    const mixedScore = evaluateStage(mixedManifest, [...cases, ...mixed], mixedRows, 'TASK', 'A', { groundingArtifact, allowApply: true });
    expect(mixedScore.status).toBe('FAIL');
    expect(mixedScore.taskSuccessful).toBe(23);
    expect(mixedScore.answerableTaskCount).toBe(26);

  });
});
