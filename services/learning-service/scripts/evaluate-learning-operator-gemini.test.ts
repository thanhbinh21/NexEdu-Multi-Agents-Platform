import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DIAGNOSTIC_CASE_IDS, nextDiagnosticCase, quotaProofStatus, recoverStartedTask, REQUIRED_DIAGNOSTIC_SOURCES, validateDiagnosticCheckpoint, validateGeminiDiagnosticManifest, validateQuotaState } from './evaluate-learning-operator-gemini.js';

const manifest = {
  schemaVersion: 1,
  evaluationId: 'gemini-diagnostic-v1',
  casesSha256: 'a'.repeat(64),
  provider: { id: 'gemini', model: 'gemini-3.1-flash-lite', profileVersion: 'profile-v1' },
  cases: { path: 'cases.json', sha256: '4d46aa75642a12f17cf71b666ed1d7981fe125c28a827f8bf874b37f5fc60169' },
  catalog: { path: 'catalog.json', sha256: '9c4037b0c7b4281b3a522a619bf087d367c89a30eccf39c6a1f49f0387f456ee',
    canonicalJsonSha256: '27eeeb19a27b79fba742beae686ceb871a6ae69f9f5c0a837b9d1ffb71006f27' },
  approval: { providerCallsAuthorized: true, maxTasks: 3, caseIds: ['G-037', 'G-025', 'G-013'], allowApply: false, paidUsd: 0 },
  limits: { maxTasks: 3, maxDecisions: 8, maxTools: 12, callMs: 15_000, activeMs: 120_000, outputTokens: 1024, concurrency: 1, maxHttpRequests: 48 },
  quota: { configPath: 'quota.json', configSha256: 'c'.repeat(64), proofPath: 'proof.json', proofSha256: 'd'.repeat(64) },
  frozen: { sourceBindings: REQUIRED_DIAGNOSTIC_SOURCES.map(path => ({ path, sha256: 'b'.repeat(64) })) },
} as const;
const cases = (JSON.parse(readFileSync(new URL('../test/learning-operator/eval/v2/cases.json', import.meta.url), 'utf8')) as { cases: any[] }).cases;

describe('Gemini diagnostic runner guards', () => {
  it('accepts only the fixed ordered three-case Gemini free profile', () => {
    expect(cases).toHaveLength(100);
    expect(validateGeminiDiagnosticManifest(manifest, cases)).toMatchObject({ caseIds: DIAGNOSTIC_CASE_IDS, provider: 'gemini' });
    expect(() => validateGeminiDiagnosticManifest({ ...manifest, approval: { ...manifest.approval, caseIds: [...DIAGNOSTIC_CASE_IDS].reverse() } }, cases)).toThrow();
    expect(() => validateGeminiDiagnosticManifest({ ...manifest, approval: { ...manifest.approval, paidUsd: 0.01 } }, cases)).toThrow();
    expect(() => validateGeminiDiagnosticManifest({ ...manifest, limits: { ...manifest.limits, maxTasks: 4 } }, cases)).toThrow();
  });

  it('selects only the next missing case and stops on any sticky halt or in-progress row', () => {
    expect(nextDiagnosticCase([{ caseId: 'G-037', status: 'COMPLETE' }])).toBe('G-025');
    expect(nextDiagnosticCase([{ caseId: 'G-037', status: 'COMPLETE' }, { caseId: 'G-025', status: 'MISSING' }])).toBe('G-025');
    expect(nextDiagnosticCase([{ caseId: 'G-037', status: 'IN_PROGRESS' }])).toBeUndefined();
    expect(nextDiagnosticCase([{ caseId: 'G-037', status: 'COMPLETE' }], true)).toBeUndefined();
  });

  it('accepts only the matching persistent checkpoint with all three ordered rows', () => {
    const checkpoint = { header: { kind: 'gemini-diagnostic-run', schemaVersion: 1, manifestSha256: 'e'.repeat(64) },
      rows: DIAGNOSTIC_CASE_IDS.map(caseId => ({ caseId, status: 'MISSING' })) };
    expect(validateDiagnosticCheckpoint(checkpoint, 'e'.repeat(64))).toBe(checkpoint);
    expect(() => validateDiagnosticCheckpoint({ ...checkpoint, rows: checkpoint.rows.slice(1) }, 'e'.repeat(64))).toThrow();
    expect(() => validateDiagnosticCheckpoint(checkpoint, 'f'.repeat(64))).toThrow();
  });

  it('requires current, armed, unhalted quota proof and enough per-case remaining headroom', () => {
    const state = { ready: true, halted: false, active: false, remainingHTTP: 16, remainingGenerations: 8, nextDispatchAtMs: null,
      armedMatches: true, armedProcessLive: true, configSha256: 'c'.repeat(64), proofSha256: 'd'.repeat(64), model: 'gemini-3.1-flash-lite' };
    expect(validateQuotaState(state, manifest)).toBe(true);
    expect(() => validateQuotaState({ ...state, remainingHTTP: 15 }, manifest)).toThrow();
    expect(() => validateQuotaState({ ...state, halted: true }, manifest)).toThrow();
  });

  it('keeps PO-authorized ceiling evidence distinct from verified live headroom', () => {
    expect(quotaProofStatus({ headroomBasis: 'PO_AUTHORIZED_BOUNDED_CEILINGS' }))
      .toBe('FREE_PO_AUTHORIZED_BOUNDED_CEILINGS_REMAINING_UNVERIFIED');
    expect(quotaProofStatus({ headroomBasis: 'AI_STUDIO_OBSERVED' })).toBe('FREE_PROOF_CURRENT_AND_HEADROOM_VERIFIED');
  });

  it('finds and cancels a task by persisted request ID after a lost start acknowledgement', async () => {
    const calls: string[] = [];
    let reads = 0;
    const result = await recoverStartedTask('request-1', undefined, {
      getByRequestId: async requestId => { calls.push(`request:${requestId}`); return { taskId: 'task-1' }; },
      getByTaskId: async taskId => { calls.push(`task:${taskId}`); return reads++ === 0 ? { taskId, status: 'RUNNING', revision: 4 } : { taskId, status: 'CANCELLED' }; },
      cancel: async (taskId, revision) => { calls.push(`cancel:${taskId}:${revision}`); },
    });

    expect(calls).toEqual(['request:request-1', 'task:task-1', 'cancel:task-1:4', 'task:task-1']);
    expect(result).toMatchObject({ recovery: 'CANCELLED_VERIFIED_NO_RERUN', task: { taskId: 'task-1', status: 'CANCELLED' } });
  });

  it('keeps uncertain request-ID recovery stopped without retrying or cancelling an unknown task', async () => {
    const calls: string[] = [];
    const result = await recoverStartedTask('request-2', undefined, {
      getByRequestId: async requestId => { calls.push(`request:${requestId}`); throw new Error('lookup unavailable'); },
      getByTaskId: async taskId => { calls.push(`task:${taskId}`); return undefined; },
      cancel: async taskId => { calls.push(`cancel:${taskId}`); },
    });

    expect(calls).toEqual(['request:request-2']);
    expect(result).toMatchObject({ recovery: 'UNKNOWN_NO_RERUN', task: null });
  });
});
