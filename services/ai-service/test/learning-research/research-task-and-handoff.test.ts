import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import {
  AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL,
  RESEARCH_BOUNDS,
  RESEARCH_QUALITY_BOUNDS_V3,
  parseAiBackgroundJobEnvelope,
  researchCapabilityViewV1Schema,
  researchExecutionJournalV2Schema,
  researchPlanV2Schema,
  researchResultV1Schema,
  researchViewV1Schema,
  startResearchInputV1Schema,
} from '@lms/types';
import { serviceBodyHash } from '@lms/nestjs-common';
import { ResearchHandoffService } from '../../src/learning-research/research-handoff.service.js';
import { ResearchRunnerService } from '../../src/learning-research/research-runner.service.js';
import { createInitialLangGraphQualityJournalV2, ResearchTaskService, toResearchTaskSummary, toResearchView } from '../../src/learning-research/research-task.service.js';
import { ResearchController } from '../../src/learning-research/research.controller.js';
import { classifyResearchPublicationIntegrity } from '../../src/learning-research/research-finalization-integrity.js';
import { AiProviderRegistry } from '../../src/infrastructure/llm/provider-registry.js';
import { isResearchBackupEnabled, type ProviderProfile } from '../../src/agent-core/policies/ai-policy.js';
import * as developmentSessionMod from '../../src/agent-core/policies/development-session.js';
import * as browserLiveSessionMod from '../../src/qualification/browser-live-session.js';

beforeEach(() => {
  vi.stubEnv('NEXEDU_GEMINI_ENABLED', 'true');
  vi.stubEnv('NEXEDU_RESEARCH_V2_ENABLED', 'false');
  vi.stubEnv('NEXEDU_RESEARCH_GRAPH_ENABLED', 'false');
});
afterEach(() => vi.unstubAllEnvs());

describe('WP2 & WP3 Research Task, v3 Envelope & Handoff', () => {
  it('projects an overdue Research task as expired with a rejected pending handoff', () => {
    const ended = new Date(Date.now() - 1000);
    const view = toResearchView({ id: randomUUID(), requestId: randomUUID(), conversationId: randomUUID(),
      status: 'PLANNING', phase: 'PLANNING', revision: 2, workflowEpoch: 1, handoffStatus: 'PENDING',
      handoffRevision: 0, input: null, result: null, handoff: null, reason: null,
      acceptedAt: new Date(ended.getTime() - 180_000), updatedAt: ended, deadlineAt: ended });
    expect(view).toMatchObject({ status: 'EXPIRED', phase: 'TERMINAL', handoffStatus: 'REJECTED', canCancel: false });
  });
  it('hides a V4 result whose finalization marker is attached to a legacy V3 journal', () => {
    const now = new Date();
    const asOf = now.toISOString();
    const result = researchResultV1Schema.parse({
      version: 1,
      status: 'COMPLETE',
      summary: 'A report with evidence-backed goals.',
      reportText: '# Report\n\nA cited result. [1]',
      findings: [],
      sources: [],
      conflicts: [],
      limitations: [],
      asOf,
      reportMeta: { researchMode: 'GENERAL_RESEARCH', generatedAt: asOf, provenanceMode: 'EVIDENCE_BACKED', finalizationVersion: 1 },
    });
    const legacyV3Journal = researchExecutionJournalV2Schema.parse({
      version: 2,
      engine: 'LANGGRAPH_V2',
      boundsVersion: RESEARCH_QUALITY_BOUNDS_V3.boundsVersion,
      qualityVersion: 1,
      quality: { bounds: { ...RESEARCH_QUALITY_BOUNDS_V3 }, contentVersion: 1 },
      asOf,
    });
    const row = Object.assign({
      id: randomUUID(),
      requestId: randomUUID(),
      conversationId: null,
      status: 'COMPLETED',
      phase: 'TERMINAL',
      revision: 2,
      workflowEpoch: 1,
      handoffStatus: 'NONE',
      handoffRevision: 0,
      input: { requestId: randomUUID(), goal: 'Read a technical report', seeds: [], language: 'en',
        consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true } },
      result,
      handoff: null,
      usageJournal: legacyV3Journal,
      reason: null,
      acceptedAt: now,
      updatedAt: now,
      workingExpiresAt: new Date(now.getTime() + 60_000),
      deadlineAt: new Date(now.getTime() + 60_000),
    }, { resultHash: serviceBodyHash(result) });

    const view = toResearchView(row);
    const summary = toResearchTaskSummary(row);

    expect(view).toMatchObject({ status: 'FAILED', reason: 'RESEARCH_OUTPUT_INVALID', result: null, reportAvailable: false });
    expect(summary).toMatchObject({ status: 'FAILED', reportAvailable: false });
  });
  it('fails a marked publication through the real terminal commit before writing a report or JOIN', async () => {
    const now = new Date();
    const asOf = now.toISOString();
    const taskId = randomUUID();
    const conversationId = randomUUID();
    const parentRequestId = randomUUID();
    const journal = researchExecutionJournalV2Schema.parse({
      version: 2, engine: 'LANGGRAPH_V2', boundsVersion: RESEARCH_QUALITY_BOUNDS_V3.boundsVersion,
      qualityVersion: 1, quality: { bounds: { ...RESEARCH_QUALITY_BOUNDS_V3 }, contentVersion: 1 }, asOf,
    });
    const markedResult = researchResultV1Schema.parse({
      version: 1, status: 'COMPLETE', summary: 'A marked report with an incompatible journal.',
      reportText: '# Report\n\nThis must not be committed.', findings: [], sources: [], conflicts: [], limitations: [], asOf,
      reportMeta: { researchMode: 'GENERAL_RESEARCH', generatedAt: asOf, provenanceMode: 'EVIDENCE_BACKED', finalizationVersion: 1 },
    });
    const updates: Array<Record<string, unknown>> = [];
    const current = {
      status: 'SYNTHESIZING', workflowEpoch: 1, leaseToken: 7, leaseUntil: new Date(now.getTime() + 60_000),
      revision: 3, handoffStatus: 'PENDING', conversationId, parentRequestId,
      writerGeneration: 1, profileVersion: 'research-gemini-free-v1', deadlineAt: new Date(now.getTime() + 120_000),
      deliveryUntil: new Date(now.getTime() + 180_000), workingExpiresAt: new Date(now.getTime() + 180_000),
    };
    const prismaMock = {
      $queryRaw: vi.fn(async () => []),
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
      researchTask: {
        findUnique: vi.fn(async () => current),
        updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => { updates.push(args.data); return { count: 1 }; }),
      },
    };
    const runner = new ResearchRunnerService(prismaMock as never, {} as never);
    const lease = {
      taskId, ownerId: 'owner-1', requestId: randomUUID(), conversationId, parentRequestId,
      leaseToken: 7, writerGeneration: 1, workflowEpoch: 1, revision: 3,
      deadlineAt: current.deadlineAt,
      input: { requestId: randomUUID(), goal: 'Read a report', seeds: [], language: 'en',
        consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true } },
      policyVersion: 'policy-v1', profileVersion: 'research-gemini-free-v1', termsVersion: 'terms-v1',
      sourcePolicyVersion: 'publisher-index-v1',
    };

    const outcome = await (runner as any).commitTerminal(lease, 'COMPLETED', undefined, markedResult, [], 'trace-v4', journal);

    expect(outcome).toBe('COMPLETED');
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({ status: 'FAILED', reason: 'RESEARCH_OUTPUT_INVALID', resultHash: null, handoffStatus: 'REJECTED' });
    expect(updates[0]?.result).toBeDefined();
    expect(updates[0]?.resultHash).toBeNull();
    expect(updates[0]?.result).not.toMatchObject({ reportText: expect.any(String) });
  });
  it('keeps a fully paired V4 publication visible when its persisted evidence and result hash agree', () => {
    const now = new Date();
    const asOf = now.toISOString();
    const evidence = {
      evidenceId: 'ev-v4',
      sourceKind: 'EXTERNAL' as const,
      publisherKey: 'postgresql-docs',
      normalizedUrl: 'https://www.postgresql.org/docs/current/',
      title: 'PostgreSQL Documentation',
      locator: 'Transactions',
      retrievedAt: asOf,
      contentHash: 'a'.repeat(64),
      rightsRef: 'rights-v4',
      attribution: 'PostgreSQL Global Development Group',
      licenseUrl: 'https://www.postgresql.org/about/licence/',
    };
    const journal = createInitialLangGraphQualityJournalV2(1, asOf, 'deepseek');
    journal.quality!.brief = {
      version: 1,
      objective: 'Compare database transaction guarantees.',
      audience: 'A small product team',
      language: 'en',
      scope: 'PostgreSQL transaction behavior',
      exclusions: [],
      assumptions: [],
      deliverables: [{ deliverableId: 'deliverable-main', title: 'Evidence-backed report' }],
      goals: [{ goalId: 'goal-main', question: 'What transaction guarantee is documented?', priority: 'CORE',
        answerCriteria: ['Describe the documented guarantee'], evidenceNeeds: [], deliverableIds: ['deliverable-main'] }],
      queryPlan: [{ queryId: 'query-main', goalIds: ['goal-main'], query: 'PostgreSQL transactions',
        publisherFamilies: ['postgresql-docs'], purpose: 'capability' }],
    };
    journal.quality!.goalCoverage = [{ goalId: 'goal-main', evidenceState: 'SUFFICIENT', answerState: 'ANSWERED',
      missingCriteria: [], evidenceIds: ['ev-v4'], searchedQueryIds: ['query-main'] }];
    journal.evidenceRefs = [evidence];
    const result = researchResultV1Schema.parse({
      version: 1,
      status: 'COMPLETE',
      summary: 'PostgreSQL documents transaction guarantees.',
      reportText: '# Report\n\n## [goal-main] Transaction guarantees\n\nPostgreSQL documents its transaction guarantees. [1]',
      findings: [],
      sources: [{ evidenceId: 'ev-v4', publisherKey: 'postgresql-docs', title: 'PostgreSQL Documentation',
        url: evidence.normalizedUrl, attribution: evidence.attribution, licenseUrl: evidence.licenseUrl,
        retrievedAt: asOf, rightsRef: 'rights-v4' }],
      conflicts: [],
      limitations: [],
      asOf,
      reportMeta: { researchMode: 'GENERAL_RESEARCH', generatedAt: asOf, provenanceMode: 'EVIDENCE_BACKED', finalizationVersion: 1 },
    });
    const row = Object.assign({
      id: randomUUID(), requestId: randomUUID(), conversationId: null,
      status: 'COMPLETED', phase: 'TERMINAL', revision: 2, workflowEpoch: 1,
      handoffStatus: 'NONE', handoffRevision: 0,
      input: { requestId: randomUUID(), goal: 'Read a technical report', seeds: [], language: 'en',
        consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true } },
      result, handoff: null, usageJournal: journal, reason: null,
      acceptedAt: now, updatedAt: now,
      workingExpiresAt: new Date(now.getTime() + 60_000), deadlineAt: new Date(now.getTime() + 60_000),
    }, { resultHash: serviceBodyHash(result) });
    journal.resultCandidate = result;

    expect(toResearchView(row)).toMatchObject({ status: 'COMPLETED', reportAvailable: true, result: { reportText: expect.stringContaining('## [goal-main] Transaction guarantees') } });
    expect(toResearchTaskSummary(row)).toMatchObject({ status: 'COMPLETED', reportAvailable: true });

    const legacyResult = researchResultV1Schema.parse({ ...result, reportMeta: {
      researchMode: 'GENERAL_RESEARCH', generatedAt: asOf, provenanceMode: 'EVIDENCE_BACKED',
    } });
    const legacyRow = { ...row, result: legacyResult, resultHash: serviceBodyHash(legacyResult),
      usageJournal: researchExecutionJournalV2Schema.parse({
        version: 2, engine: 'LANGGRAPH_V2', boundsVersion: RESEARCH_QUALITY_BOUNDS_V3.boundsVersion,
        qualityVersion: 1, quality: { bounds: { ...RESEARCH_QUALITY_BOUNDS_V3 }, contentVersion: 1 }, asOf,
      }) };
    expect(toResearchView(legacyRow)).toMatchObject({ status: 'COMPLETED', reportAvailable: true });

    const invalidPublications = [
      { ...row, resultHash: 'f'.repeat(64) },
      { ...row, status: 'PARTIAL' },
      { ...row, result: { ...result, reportMeta: { ...result.reportMeta, provenanceMode: 'MODEL_ONLY_ADVISORY' } },
        resultHash: serviceBodyHash({ ...result, reportMeta: { ...result.reportMeta, provenanceMode: 'MODEL_ONLY_ADVISORY' } }) },
      { ...row, result: { ...result, sources: [{ ...result.sources[0]!, evidenceId: 'unpersisted-source' }] },
        resultHash: serviceBodyHash({ ...result, sources: [{ ...result.sources[0]!, evidenceId: 'unpersisted-source' }] }) },
    ];
    for (const invalidRow of invalidPublications) {
      expect(toResearchView(invalidRow)).toMatchObject({ status: 'FAILED', reason: 'RESEARCH_OUTPUT_INVALID', reportAvailable: false, result: null, handoff: null });
      expect(toResearchTaskSummary(invalidRow)).toMatchObject({ status: 'FAILED', reportAvailable: false });
    }

    const partialJournal = structuredClone(journal);
    partialJournal.quality!.goalCoverage = [{ goalId: 'goal-main', evidenceState: 'SUFFICIENT', answerState: 'PARTIAL',
      missingCriteria: ['goal-main:criterion-1'], evidenceIds: [], searchedQueryIds: ['query-main'] }];
    const partialResult = researchResultV1Schema.parse({ ...result, status: 'PARTIAL', reportMeta: {
      ...result.reportMeta, provenanceMode: 'MODEL_ONLY_ADVISORY',
    } });
    partialJournal.resultCandidate = partialResult;
    const partialRow = { ...row, status: 'PARTIAL', result: partialResult, resultHash: serviceBodyHash(partialResult), usageJournal: partialJournal };
    expect(toResearchView(partialRow)).toMatchObject({ status: 'PARTIAL', reportAvailable: true, result: { status: 'PARTIAL' } });

    const noReportJournal = structuredClone(journal);
    noReportJournal.quality!.goalCoverage = [{ goalId: 'goal-main', evidenceState: 'PARTIAL', answerState: 'MISSING',
      missingCriteria: ['goal-main:criterion-1'], evidenceIds: ['ev-v4'], searchedQueryIds: ['query-main'] }];
    const noReport = researchResultV1Schema.parse({ ...result, status: 'INSUFFICIENT_EVIDENCE', summary: 'A report could not be finalized within the available research budget.',
      reportText: undefined, findings: [], sources: [], limitations: ['Insufficient time to finalize the report.'], reportMeta: {
        ...result.reportMeta, provenanceMode: 'MODEL_ONLY_ADVISORY',
      } });
    noReportJournal.resultCandidate = noReport;
    const noReportRow = { ...row, status: 'PARTIAL', reason: 'INSUFFICIENT_EVIDENCE', result: noReport,
      resultHash: serviceBodyHash(noReport), usageJournal: noReportJournal };
    expect(toResearchView(noReportRow)).toMatchObject({ status: 'PARTIAL', reportAvailable: false, result: { status: 'INSUFFICIENT_EVIDENCE' } });
  });
  it('parses valid v2 and v3 envelopes and rejects unknown job kinds', () => {
    const jobId = randomUUID();
    const targetId = randomUUID();
    const v2 = JSON.stringify({
      event_id: `${jobId}:1`,
      event_type: 'ai.background.jobs.v2',
      timestamp: '2026-11-22T00:00:00Z',
      trace_id: 'trace-1',
      data: {
        schemaVersion: 2,
        jobId,
        kind: 'RUN_OPERATOR',
        targetId,
        targetRevision: 1,
        deliveryRevision: 1,
        writerGeneration: 1,
        profileVersion: 'v1',
        expiresAt: '2026-11-22T01:00:00Z',
      },
    });
    expect(parseAiBackgroundJobEnvelope(v2).data.kind).toBe('RUN_OPERATOR');

    const v3 = JSON.stringify({
      event_id: `${jobId}:1`,
      event_type: 'ai.background.jobs.v2',
      timestamp: '2026-11-22T00:00:00Z',
      trace_id: 'trace-2',
      data: {
        schemaVersion: 3,
        jobId,
        kind: 'RUN_RESEARCH',
        targetId,
        targetRevision: 1,
        deliveryRevision: 1,
        writerGeneration: 1,
        workflowEpoch: 1,
        profileVersion: 'research-gemini-free-v1',
        expiresAt: '2026-11-22T01:00:00Z',
      },
    });
    expect(parseAiBackgroundJobEnvelope(v3).data.kind).toBe('RUN_RESEARCH');

    const badKind = v3.replace('RUN_RESEARCH', 'RUN_UNKNOWN');
    expect(() => parseAiBackgroundJobEnvelope(badKind)).toThrow('INVALID_AI_BACKGROUND_ENVELOPE');
  });

  it('rejects duplicate requestId with different payload (409 REQUEST_MISMATCH)', async () => {
    const requestId = randomUUID();
    const prismaMock = {
      $executeRaw: vi.fn(async () => 1),
      researchTask: {
        findUnique: vi.fn(async () => ({
          id: randomUUID(),
          ownerId: 'user-1',
          requestId,
          requestHash: 'a'.repeat(64),
        })),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
    };
    vi.stubEnv('NEXEDU_RESEARCH_V2_ENABLED', 'true');
    vi.stubEnv('NEXEDU_RESEARCH_GRAPH_ENABLED', 'true');
    const svc = new ResearchTaskService(prismaMock as never, undefined, {
      evaluateCapabilityRoutes: vi.fn(async () => ({
        routes: [{ profile: { enabled: true, provider: 'deepseek', profileVersion: 'p1', termsVersion: 'v1' }, capacityState: 'AVAILABLE' }],
      })),
    } as never);
    await expect(
      svc.startResearch(
        'user-1',
        {
          requestId,
          goal: 'Compare PostgreSQL 16 and 18',
          seeds: [],
          language: 'en',
          consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
        },
        { traceId: 'trace-1' },
      ),
    ).rejects.toMatchObject({ code: 'REQUEST_MISMATCH', statusCode: 409 });
  });

  it('fences stale JOIN_RESEARCH when workflowEpoch mismatches (cancel-vs-join race)', async () => {
    const taskId = randomUUID();
    const convId = randomUUID();
    const parentRequestId = randomUUID();
    const prismaMock = {
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          $queryRaw: vi.fn(async () => []),
          aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
          researchTask: {
            findUnique: vi.fn(async () => ({
              id: taskId,
              ownerId: 'user-1',
              conversationId: convId,
              parentRequestId,
              status: 'CANCELLED',
              handoffStatus: 'REJECTED',
              workflowEpoch: 2,
              revision: 3,
              handoffRevision: 0,
              writerGeneration: 1,
              profileVersion: 'research-gemini-free-v1',
            })),
          },
        }),
      ),
    };
    const handoff = new ResearchHandoffService(prismaMock as never);
    const outcome = await handoff.joinResearch({
      schemaVersion: 3,
      jobId: randomUUID(),
      kind: 'JOIN_RESEARCH',
      targetId: taskId,
      targetRevision: 2,
      deliveryRevision: 1,
      writerGeneration: 1,
      workflowEpoch: 1,
      profileVersion: 'research-gemini-free-v1',
      expiresAt: '2026-11-22T01:00:00Z',
    });
    expect(outcome).toBe('REJECTED');
  });

  it('locks authority, conversation, then task and rejects a result whose raw payload no longer matches resultHash', async () => {
    const taskId = randomUUID();
    const convId = randomUUID();
    const parentRequestId = randomUUID();
    const lockOrder: string[] = [];
    const taskUpdates: Array<Record<string, unknown>> = [];
    const result = {
      version: 1 as const,
      status: 'PARTIAL' as const,
      summary: 'Research result with no supported evidence.',
      findings: [], sources: [], conflicts: [], limitations: [], asOf: '2026-11-22T00:00:00Z',
    };
    const prismaMock = {
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({
        $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
          lockOrder.push(strings.join(' '));
          return [];
        }),
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId, ownerId: 'user-1', conversationId: convId, parentRequestId,
            status: 'PARTIAL', handoffStatus: 'PENDING', workflowEpoch: 1, revision: 2,
            handoffRevision: 0, writerGeneration: 1, profileVersion: 'research-gemini-free-v1',
            requestHash: 'b'.repeat(64), resultHash: 'c'.repeat(64), result,
            input: {
              requestId: parentRequestId, goal: 'Compare current PostgreSQL support', seeds: [], language: 'en',
              consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
            },
          })),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
            taskUpdates.push(args.data);
            return { count: 1 };
          }),
        },
      })),
    };
    const handoff = new ResearchHandoffService(prismaMock as never);
    const outcome = await handoff.joinResearch({
      schemaVersion: 3, jobId: randomUUID(), kind: 'JOIN_RESEARCH', targetId: taskId,
      targetRevision: 2, deliveryRevision: 1, writerGeneration: 1, workflowEpoch: 1,
      profileVersion: 'research-gemini-free-v1', expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    expect(serviceBodyHash(result)).not.toBe('c'.repeat(64));
    expect(outcome).toBe('REJECTED');
    expect(lockOrder[0]).toContain('ai_runtime_authorities');
    expect(lockOrder[1]).toContain('learning_companion_conversations');
    expect(lockOrder[2]).toContain('research_tasks');
    expect(taskUpdates.some((update) => update.handoffStatus === 'REJECTED')).toBe(true);
  });

  it('retries JOIN when the task conversation binding changes before the task lock', async () => {
    const taskId = randomUUID();
    const originalConversationId = randomUUID();
    const changedConversationId = randomUUID();
    const taskReads = [
      { conversationId: originalConversationId },
      { id: taskId, conversationId: changedConversationId },
    ];
    const updateMany = vi.fn();
    const conversationRead = vi.fn();
    const prismaMock = {
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({
        $queryRaw: vi.fn(async () => []),
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => taskReads.shift()),
          updateMany,
        },
        learningCompanionConversation: { findUnique: conversationRead },
      })),
    };

    const outcome = await new ResearchHandoffService(prismaMock as never).joinResearch({
      schemaVersion: 3,
      jobId: randomUUID(),
      kind: 'JOIN_RESEARCH',
      targetId: taskId,
      targetRevision: 1,
      deliveryRevision: 1,
      writerGeneration: 1,
      workflowEpoch: 1,
      profileVersion: 'research-profile-v1',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });

    expect(outcome).toBe('RETRY_REQUIRED');
    expect(updateMany).not.toHaveBeenCalled();
    expect(conversationRead).not.toHaveBeenCalled();
  });

  it('rejects a marked result with a legacy journal before creating a UC1 receipt', async () => {
    const taskId = randomUUID();
    const conversationId = randomUUID();
    const parentRequestId = randomUUID();
    const now = new Date();
    const asOf = now.toISOString();
    const result = researchResultV1Schema.parse({
      version: 1, status: 'COMPLETE', summary: 'A result with a spoofed V4 marker.',
      reportText: '# Report\n\nThis must not be delivered.', findings: [], sources: [], conflicts: [], limitations: [], asOf,
      reportMeta: { researchMode: 'GENERAL_RESEARCH', generatedAt: asOf, provenanceMode: 'EVIDENCE_BACKED', finalizationVersion: 1 },
    });
    const journal = researchExecutionJournalV2Schema.parse({
      version: 2, engine: 'LANGGRAPH_V2', boundsVersion: RESEARCH_QUALITY_BOUNDS_V3.boundsVersion,
      qualityVersion: 1, quality: { bounds: { ...RESEARCH_QUALITY_BOUNDS_V3 }, contentVersion: 1 }, asOf,
    });
    const updates: Array<{ data: Record<string, unknown> }> = [];
    const createTurn = vi.fn();
    const prismaMock = {
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({
        $queryRaw: vi.fn(async () => []),
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId, ownerId: 'user-1', conversationId, parentRequestId,
            status: 'COMPLETED', handoffStatus: 'PENDING', workflowEpoch: 1, revision: 2,
            handoffRevision: 0, writerGeneration: 1, profileVersion: 'research-gemini-free-v1',
            requestHash: 'b'.repeat(64), resultHash: serviceBodyHash(result), result, usageJournal: journal,
            reason: null, deliveryUntil: new Date(now.getTime() + 60_000), workingExpiresAt: new Date(now.getTime() + 60_000),
          })),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => { updates.push(args); return { count: 1 }; }),
        },
        learningCompanionTurn: { create: createTurn },
      })),
    };

    const outcome = await new ResearchHandoffService(prismaMock as never).joinResearch({
      schemaVersion: 3, jobId: randomUUID(), kind: 'JOIN_RESEARCH', targetId: taskId,
      targetRevision: 2, deliveryRevision: 1, writerGeneration: 1, workflowEpoch: 1,
      profileVersion: 'research-gemini-free-v1', expiresAt: new Date(now.getTime() + 60_000).toISOString(),
    });

    expect(outcome).toBe('REJECTED');
    expect(updates[0]?.data).toMatchObject({ handoffStatus: 'REJECTED', deliveryReason: 'INTEGRITY_FAILURE' });
    expect(createTurn).not.toHaveBeenCalled();
  });

  it('keeps a prebrief clarification nonreportable, delivers the prompt, and rejects injected report content or sources', async () => {
    const now = new Date();
    const asOf = now.toISOString();
    const prompt = 'Which product version should this research cover?';
    const journal = createInitialLangGraphQualityJournalV2(1, asOf, 'deepseek');
    journal.plan = researchPlanV2Schema.parse({
      version: 2,
      researchMode: 'GENERAL_RESEARCH',
      outputProfile: { includeArchitectureBlueprint: false, includeComparisonMatrix: false, includeSkillLinks: false },
      subQuestions: [{ questionId: 'q1', question: 'Which product version?', desiredEvidenceKind: 'MANUAL' }],
      queries: ['Clarify product version'],
      publisherFamilies: ['postgresql-docs'],
      initialActions: [],
      clarificationNeeded: true,
      clarificationPrompt: prompt,
    });
    const clarification = researchResultV1Schema.parse({
      version: 1,
      status: 'PARTIAL',
      summary: 'No qualifying verified public sources were collected to support a complete report.',
      findings: [{ findingId: 'f-1', questionId: 'q1', claim: prompt, status: 'INSUFFICIENT', evidenceIds: [], scopeOrVersion: 'N/A' }],
      sources: [], conflicts: [], limitations: [prompt], nextCheck: prompt, asOf,
      reportMeta: { researchMode: 'GENERAL_RESEARCH', generatedAt: asOf, provenanceMode: 'MODEL_ONLY_ADVISORY' },
    });
    const taskId = randomUUID();
    const conversationId = randomUUID();
    const parentRequestId = randomUUID();
    const makeInput = () => ({
      requestId: parentRequestId,
      goal: 'Choose a supported version',
      seeds: [],
      language: 'en' as const,
      consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true as const },
    });
    const baseRow = {
      id: taskId, requestId: randomUUID(), conversationId, status: 'PARTIAL', phase: 'TERMINAL', revision: 2,
      workflowEpoch: 1, handoffStatus: 'PENDING', handoffRevision: 0, profileVersion: 'research-gemini-free-v1',
      requestHash: 'b'.repeat(64), input: makeInput(), handoff: null,
      usageJournal: journal, reason: 'CLARIFICATION_REQUIRED', acceptedAt: now, updatedAt: now,
      workingExpiresAt: new Date(now.getTime() + 60_000), deadlineAt: new Date(now.getTime() + 60_000),
    };
    const validRow = { ...baseRow, result: clarification, resultHash: serviceBodyHash(clarification) };
    expect(classifyResearchPublicationIntegrity({ taskStatus: 'PARTIAL', taskReason: 'CLARIFICATION_REQUIRED', result: clarification,
      resultHash: serviceBodyHash(clarification), journal })).toBe('NO_PUBLICATION');
    expect(toResearchView(validRow)).toMatchObject({
      status: 'PARTIAL', reason: 'CLARIFICATION_REQUIRED', reportAvailable: false,
      result: { summary: clarification.summary, nextCheck: prompt },
    });
    expect(toResearchTaskSummary({ ...validRow, leaseUntil: null })).toMatchObject({ status: 'PARTIAL', reportAvailable: false });

    const join = async (result: unknown) => {
      const createdTurns: Array<{ result: Record<string, unknown> }> = [];
      const updates: Array<Record<string, unknown>> = [];
      const task = { ...baseRow, ownerId: 'user-1', parentRequestId, result, resultHash: serviceBodyHash(result),
        deliveryUntil: new Date(now.getTime() + 60_000) };
      const prismaMock = {
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({
          $queryRaw: vi.fn(async () => []),
          aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
          researchTask: {
            findUnique: vi.fn(async () => task),
            updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => { updates.push(args.data); return { count: 1 }; }),
          },
          learningCompanionConversation: {
            findUnique: vi.fn(async () => ({ id: conversationId, ownerId: 'user-1', revision: 1, nextSequence: 1,
              status: 'ACTIVE', payloadExpiresAt: new Date(now.getTime() + 86_400_000), metadataExpiresAt: new Date(now.getTime() + 30 * 86_400_000) })),
            update: vi.fn(async () => ({})),
          },
          learningCompanionTurn: {
            findUnique: vi.fn(async () => null),
            create: vi.fn(async (args: { data: { result: Record<string, unknown> } }) => { createdTurns.push(args.data); return {}; }),
          },
        })),
      };
      const outcome = await new ResearchHandoffService(prismaMock as never).joinResearch({
        schemaVersion: 3, jobId: randomUUID(), kind: 'JOIN_RESEARCH', targetId: taskId, targetRevision: 2,
        deliveryRevision: 1, writerGeneration: 1, workflowEpoch: 1, profileVersion: 'research-gemini-free-v1',
        expiresAt: new Date(now.getTime() + 60_000).toISOString(),
      });
      return { outcome, createdTurns, updates };
    };

    const delivered = await join(clarification);
    expect(delivered.updates).toHaveLength(1);
    expect(delivered.outcome).toBe('JOINED');
    expect(delivered.createdTurns).toHaveLength(1);
    expect(JSON.stringify(delivered.createdTurns[0]?.result)).toContain(prompt);
    expect(JSON.stringify(delivered.createdTurns[0]?.result)).not.toContain('# Report');

    for (const injected of [
      { ...clarification, reportText: `# Report\n\n${prompt}` },
      { ...clarification, sources: [{ evidenceId: 'unpersisted-source', publisherKey: 'postgresql-docs', title: 'Injected',
        url: 'https://example.com/', retrievedAt: asOf, rightsRef: 'rights' }] },
    ]) {
      const rejected = await join(injected);
      expect(rejected.outcome).toBe('REJECTED');
      expect(rejected.createdTurns).toHaveLength(0);
      expect(rejected.updates[0]).toMatchObject({ handoffStatus: 'REJECTED', deliveryReason: 'INTEGRITY_FAILURE' });
    }
  });

  it('rejects JOIN when a finding or Blueprint cites evidence missing from canonical sources', async () => {
    const taskId = randomUUID();
    const convId = randomUUID();
    const parentRequestId = randomUUID();
    const taskUpdates: Array<Record<string, unknown>> = [];
    const result = {
      version: 1 as const,
      status: 'PARTIAL' as const,
      summary: 'A partially supported result.',
      findings: [{ findingId: 'f-orphan', questionId: 'q1', claim: 'An unsupported scoped claim.',
        status: 'INSUFFICIENT' as const, evidenceIds: ['ev-omitted'], scopeOrVersion: 'Current version' }],
      sources: [], conflicts: [], limitations: [], asOf: '2026-11-22T00:00:00Z',
    };
    const prismaMock = {
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({
        $queryRaw: vi.fn(async () => []),
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId, ownerId: 'user-1', conversationId: convId, parentRequestId,
            status: 'PARTIAL', handoffStatus: 'PENDING', workflowEpoch: 1, revision: 2,
            handoffRevision: 0, writerGeneration: 1, profileVersion: 'research-gemini-free-v1',
            requestHash: 'b'.repeat(64), resultHash: serviceBodyHash(result), result,
            input: {
              requestId: parentRequestId, goal: 'Check database error modes', seeds: [], language: 'en',
              consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
            },
          })),
          updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
            taskUpdates.push(args.data);
            return { count: 1 };
          }),
        },
      })),
    };
    const handoff = new ResearchHandoffService(prismaMock as never);
    const outcome = await handoff.joinResearch({
      schemaVersion: 3, jobId: randomUUID(), kind: 'JOIN_RESEARCH', targetId: taskId,
      targetRevision: 2, deliveryRevision: 1, writerGeneration: 1, workflowEpoch: 1,
      profileVersion: 'research-gemini-free-v1', expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    expect(outcome).toBe('REJECTED');
    expect(taskUpdates.some((update) => update.handoffStatus === 'REJECTED')).toBe(true);
  });

  it.each([false, true, 'missing24'])('commits a valid CompanionDraftAnswer on JOIN_RESEARCH with canonical24=%s', async canonical => {
    const taskId = randomUUID();
    const convId = randomUUID();
    const parentRequestId = randomUUID();
    const createdTurns: Array<{ input: unknown; result: Record<string, unknown> }> = [];
    const prismaMock = {
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          $queryRaw: vi.fn(async () => []),
          aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
          researchTask: {
            findUnique: vi.fn(async () => {
              const row: any = {
              id: taskId,
              ownerId: 'user-1',
              conversationId: convId,
              parentRequestId,
              status: 'COMPLETED',
              handoffStatus: 'PENDING',
              workflowEpoch: 1,
              revision: 2,
              handoffRevision: 0,
              writerGeneration: 1,
              profileVersion: 'research-gemini-free-v1',
              requestHash: 'b'.repeat(64),
              resultHash: 'c'.repeat(64),
              input: {
                requestId: parentRequestId,
                goal: 'Check PostgreSQL 16 standby logical replication',
                seeds: [],
                language: 'vi',
                consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
              },
              result: {
                version: 1,
                status: 'COMPLETE',
                summary: 'PostgreSQL 16 hỗ trợ logical replication từ standby server.',
                findings: [
                  {
                    findingId: 'f1',
                    questionId: 'q1',
                    claim: 'Standby server có thể đóng vai trò publisher khi wal_level=logical.',
                    status: 'SUPPORTED',
                    evidenceIds: ['ev-1'],
                    scopeOrVersion: 'PostgreSQL 16',
                  },
                ],
                sources: [
                  {
                    evidenceId: 'ev-1',
                    publisherKey: 'postgresql-docs',
                    title: 'PostgreSQL 16 Release Notes',
                    url: 'https://www.postgresql.org/docs/16/release-16.html',
                    retrievedAt: '2026-11-22T00:00:00Z',
                    publishedAtOrVersion: '16',
                    rightsRef: 'POSTGRESQL_DOC_LICENSE',
                  },
                ],
                conflicts: [],
                limitations: [],
                nextCheck: 'Kiểm tra cấu hình hot_standby_feedback và primary_slot_name.',
                asOf: '2026-11-22T00:00:00Z',
              },
              };
              if (canonical) {
                row.result.sources = Array.from({ length: 24 }, (_, index) => ({ ...row.result.sources[0], evidenceId: `ev-${index + 1}`, title: `Reference ${index + 1}` }));
                row.result.reportDocument = { version: 1, language: 'vi', title: 'Triển khai PostgreSQL', summary: row.result.summary, summaryAssertionIds: ['fact-24'], disposition: 'REPORT',
                  assertions: [{ assertionId: 'fact-24', kind: 'VERIFIED_FACT', text: row.result.summary, goalIds: ['q1'],
                    evidenceAnchors: [{ evidenceId: 'ev-24', locator: 'Release notes', quote: row.result.summary }], scopeOrVersion: '16' },
                    { assertionId: 'recommendation', kind: 'INFORMED_RECOMMENDATION', text: 'Thử nghiệm replication trước khi triển khai.', goalIds: ['q1'],
                      rationale: 'Đo độ trễ trên tải thật.', basisType: 'EVIDENCE', basisAssertionIds: ['fact-24'], assumptionIds: [], tradeoffs: ['Cần môi trường thử nghiệm.'] }],
                  sections: [{ sectionId: 'implementation', title: 'Hướng triển khai', goalIds: ['q1'], blocks: [{ kind: 'PARAGRAPH', text: 'Thử nghiệm replication trước khi triển khai.', assertionIds: ['recommendation'] }] }],
                  assumptions: [], materialLimitations: [] };
              }
              if (canonical === 'missing24') row.result.sources.pop();
              row.resultHash = serviceBodyHash(row.result);
              return row;
            }),
            updateMany: vi.fn(async () => ({ count: 1 })),
          },
          learningCompanionConversation: {
            findUnique: vi.fn(async () => ({
              id: convId,
              ownerId: 'user-1',
              revision: 1,
              nextSequence: 1,
              status: 'ACTIVE',
              payloadExpiresAt: new Date(Date.now() + 86_400_000),
              metadataExpiresAt: new Date(Date.now() + 30 * 86_400_000),
            })),
            update: vi.fn(async () => ({})),
          },
          learningCompanionTurn: {
            findUnique: vi.fn(async () => null),
            create: vi.fn(async (args: { data: { input: unknown; result: Record<string, unknown> } }) => {
              createdTurns.push(args.data);
              return {};
            }),
          },
        }),
      ),
    };

    const handoff = new ResearchHandoffService(prismaMock as never);
    const outcome = await handoff.joinResearch({
      schemaVersion: 3,
      jobId: randomUUID(),
      kind: 'JOIN_RESEARCH',
      targetId: taskId,
      targetRevision: 2,
      deliveryRevision: 1,
      writerGeneration: 1,
      workflowEpoch: 1,
      profileVersion: 'research-gemini-free-v1',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });

    if (canonical === 'missing24') {
      expect(outcome).toBe('REJECTED');
      expect(createdTurns).toHaveLength(0);
      return;
    }
    expect(outcome).toBe('JOINED');
    expect(createdTurns).toHaveLength(1);
    const savedResult = createdTurns[0]!.result as {
      answer?: { groundingStatus?: string; blocks?: Array<{ text: string; evidence: string }> };
      knowledgeBundle?: { retrievalReason?: string; passages?: unknown[] };
      researchHandoff?: { disposition?: string; replySummary?: string };
    };
    expect(savedResult.answer?.groundingStatus).toBe('GENERAL');
    expect(savedResult.answer?.blocks?.[0]?.text).toContain('PostgreSQL 16 hỗ trợ logical replication');
    if (canonical) expect(savedResult.answer?.blocks?.[0]?.text).toContain('Đo độ trễ trên tải thật.');
    else expect(savedResult.answer?.blocks?.[0]?.text).toContain('Kiểm tra cấu hình hot_standby_feedback');
    expect(savedResult.knowledgeBundle?.retrievalReason).toBe('NO_MATCH');
    expect(savedResult.researchHandoff?.disposition).toBe('ANSWER');
  });

  it('includes AppTechBlueprintV1 sections and verified NexEdu Catalog relatedLearning cards on JOIN_RESEARCH', async () => {
    const taskId = randomUUID();
    const convId = randomUUID();
    const parentRequestId = randomUUID();
    const createdTurns: Array<{ input: unknown; result: Record<string, unknown> }> = [];
    const prismaMock = {
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          $queryRaw: vi.fn(async () => []),
          aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
          researchTask: {
            findUnique: vi.fn(async () => {
              const row: any = {
              id: taskId,
              ownerId: 'user-1',
              conversationId: convId,
              parentRequestId,
              status: 'COMPLETED',
              handoffStatus: 'PENDING',
              workflowEpoch: 1,
              revision: 2,
              handoffRevision: 0,
              writerGeneration: 1,
              profileVersion: 'research-gemini-free-v1',
              requestHash: 'b'.repeat(64),
              resultHash: 'c'.repeat(64),
              input: {
                requestId: parentRequestId,
                goal: 'Build a dental clinic booking web app for 2 branches',
                seeds: [],
                language: 'vi',
                researchMode: 'APP_BLUEPRINT',
                constraints: { teamSize: '2 devs', skillLevel: 'BEGINNER', timeline: '6 weeks', budget: 'Free Tier' },
                consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
              },
              result: {
                version: 1,
                status: 'COMPLETE',
                summary: 'Khuyến nghị Modular Monolith với React + Node.js + PostgreSQL 16 cho nhóm 2 người.',
                blueprint: {
                  researchMode: 'APP_BLUEPRINT',
                  projectFrame: {
                    appGoal: 'Dental clinic booking for 2 branches',
                    functionalRequirements: ['Booking'],
                    nonFunctionalPriorities: ['ACID'],
                    assumptionsAndConstraints: ['2 beginner devs', '6 weeks'],
                  },
                  architectureOverview: {
                    patternName: 'Modular Monolith',
                    patternRationale: 'Tối giản vận hành cho 2 dev trong 6 tuần.',
                    componentFlow: ['React UI -> REST API -> PostgreSQL'],
                  },
                  stackRecommendations: [
                    {
                      layer: 'DATABASE',
                      recommendedChoice: 'PostgreSQL 16',
                      recommendedVersionOrTier: '16 LTS',
                      alternativeChoice: 'SQLite',
                      fitRationale: 'Đảm bảo ACID tránh đặt lịch trùng.',
                      tradeoffs: 'Cần quản trị schema migration.',
                      evidenceIds: ['ev-1'],
                    },
                  ],
                  mvpRoadmap: {
                    inScopeMvp: ['Đặt lịch 2 chi nhánh', 'Quản lý bệnh nhân'],
                    deferredPostMvp: ['Ứng dụng mobile native'],
                    milestones: ['Tuần 1-2: DB & Auth', 'Tuần 3-4: Đặt lịch'],
                    technicalRisks: ['Xung đột lịch đồng thời'],
                  },
                  skillLinks: [
                    {
                      skillName: 'SQL & Relational Design',
                      priority: 'CORE',
                      whyNeeded: 'Thiết kế bảng lịch hẹn ACID',
                      catalogStatus: 'SUPPORTED',
                      roadmapOrItemId: 'roadmap-sql',
                      roadmapOrItemTitle: 'SQL',
                      evidenceId: 'ev-cat-sql1',
                    },
                  ],
                },
                findings: [],
                sources: [
                  {
                    evidenceId: 'ev-1',
                    publisherKey: 'postgresql-docs',
                    title: 'PostgreSQL 16 Docs',
                    url: 'https://www.postgresql.org/docs/16/index.html',
                    retrievedAt: '2026-11-22T00:00:00Z',
                    rightsRef: 'POSTGRESQL_DOC_LICENSE',
                  },
                  {
                    evidenceId: 'ev-cat-sql1',
                    publisherKey: 'nexedu-public-catalog',
                    title: 'SQL',
                    url: '/roadmaps/sql',
                    entityId: 'roadmap-sql',
                    retrievedAt: '2026-11-22T00:00:00Z',
                    publishedAtOrVersion: 'SUPPORTED',
                    rightsRef: 'NEXEDU_PUBLIC_CATALOG',
                  },
                ],
                conflicts: [],
                limitations: [],
                asOf: '2026-11-22T00:00:00Z',
              },
              };
              row.resultHash = serviceBodyHash(row.result);
              return row;
            }),
            updateMany: vi.fn(async () => ({ count: 1 })),
          },
          learningCompanionConversation: {
            findUnique: vi.fn(async () => ({
              id: convId,
              ownerId: 'user-1',
              revision: 1,
              nextSequence: 1,
              status: 'ACTIVE',
              payloadExpiresAt: new Date(Date.now() + 86_400_000),
              metadataExpiresAt: new Date(Date.now() + 30 * 86_400_000),
            })),
            update: vi.fn(async () => ({})),
          },
          learningCompanionTurn: {
            findUnique: vi.fn(async () => null),
            create: vi.fn(async (args: { data: { input: unknown; result: Record<string, unknown> } }) => {
              createdTurns.push(args.data);
              return {};
            }),
          },
        }),
      ),
    };

    const handoff = new ResearchHandoffService(prismaMock as never);
    const outcome = await handoff.joinResearch({
      schemaVersion: 3,
      jobId: randomUUID(),
      kind: 'JOIN_RESEARCH',
      targetId: taskId,
      targetRevision: 2,
      deliveryRevision: 1,
      writerGeneration: 1,
      workflowEpoch: 1,
      profileVersion: 'research-gemini-free-v1',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });

    expect(outcome).toBe('JOINED');
    const savedResult = createdTurns[0]!.result as {
      answer?: { blocks?: Array<{ text: string }> };
      knowledgeBundle?: { relatedLearning?: Array<{ roadmapId: string; href: string; title: string }> };
    };
    const reply = savedResult.answer?.blocks?.[0]?.text ?? '';
    expect(reply).toContain('Modular Monolith');
    expect(reply).toContain('PostgreSQL 16');
    expect(reply).toContain('Tuần 1-2: DB & Auth');
    expect(reply).toContain('SQL');
    expect(savedResult.knowledgeBundle?.relatedLearning?.[0]?.roadmapId).toBe('roadmap-sql');
    expect(savedResult.knowledgeBundle?.relatedLearning?.[0]?.href).toBe('/roadmaps/sql');
  });

  it('passes researchMode and constraints through ProviderRegistry and ResearchRunnerService while merging EXTERNAL + NEXEDU_PUBLIC evidence', async () => {
    const registry = new AiProviderRegistry();
    const profile: ProviderProfile = {
      capability: 'research-text',
      enabled: true,
      configured: true,
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      projectId: 'proj-1',
      apiKey: 'fake-key',
      routeVersion: 'v1',
      profileVersion: 'research-gemini-free-v1',
      termsVersion: 'research-free-20261122-v1',
      policyVersion: 'research-gemini-development-v1',
      requiredScope: 'ai:research:use',
      timeoutMs: 60_000,
      maxPromptBytes: 96_000,
      maxSchemaBytes: 32_000,
      maxInputTokens: 24_000,
      maxOutputTokens: 6_000,
      limits: { rpm: 15, tpm: 250_000, rpd: 500 },
      freeTier: true,
      pricing: {
        version: 'v1',
        inputMicrosPerMillion: 0n,
        outputMicrosPerMillion: 0n,
        requestMicros: 0n,
        actorDailyUsdMicros: 0n,
        projectDailyUsdMicros: 0n,
        globalDailyUsdMicros: 0n,
      },
      disclosure: 'Public only',
    };

    const preparedPlan = registry.prepare(
      {
        requestId: randomUUID(),
        purpose: 'research-text',
        resource: { kind: 'RESEARCH_TASK', id: randomUUID(), revision: 1 },
        provenance: { source: 'SYSTEM', actorId: 'user-1', traceId: 't-1' },
        inputHash: 'd'.repeat(64),
        inputSchema: 'research.plan.v1',
        dataPolicy: 'GENERAL',
        consent: { termsVersion: 'research-free-20261122-v1', profileVersion: 'research-gemini-free-v1', accepted: true },
        input: {
          goal: 'Build a clinic web app for 2 students in 6 weeks',
          language: 'vi',
          researchMode: 'APP_BLUEPRINT',
          constraints: { teamSize: '2', skillLevel: 'BEGINNER', timeline: '6 weeks', budget: 'Free Tier' },
          allowedPublishers: ['postgresql-docs', 'react-docs', 'nodejs-docs', 'owasp-cheatsheets'],
        },
        options: { maxOutputTokens: 1_200 },
        deadlineAt: new Date(Date.now() + 60_000).toISOString(),
      },
      profile,
    );
    expect(preparedPlan.kind).toBe('RESEARCH_PLAN');
    expect(preparedPlan.generationBody).toContain('APP_BLUEPRINT');
    expect(preparedPlan.generationBody).toContain('BEGINNER');

    const submittedPayloads: Array<Record<string, unknown>> = [];
    let savedTerminal: Record<string, unknown> | undefined;
    const taskId = randomUUID();
    const requestId = randomUUID();
    const prismaMock = {
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
      researchTask: {
        findUnique: vi.fn(async () => ({
          id: taskId,
          status: 'PLANNING',
          workflowEpoch: 1,
          leaseToken: 1,
          leaseUntil: new Date(Date.now() + 60_000),
          revision: 1,
          handoffStatus: 'NONE',
          conversationId: null,
          parentRequestId: null,
          writerGeneration: 1,
          profileVersion: 'research-gemini-free-v1',
          deadlineAt: new Date(Date.now() + 120_000),
          plan: null,
          evidence: null,
          usageJournal: null,
        })),
        updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
          if (args.data.result) savedTerminal = args.data.result as Record<string, unknown>;
          return { count: 1 };
        }),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
    };
    const capabilityMock = {
      submitCapability: vi.fn(async (_caller: string, req: { inputSchema: string; input: Record<string, unknown> }) => {
        submittedPayloads.push(req.input);
        if (req.inputSchema === 'research.plan.v1') {
          return {
            status: 'SETTLED',
            result: {
              plan: {
                version: 1,
                researchMode: 'APP_BLUEPRINT',
                subQuestions: [
                  { questionId: 'q1', question: 'Database & backend architecture', desiredEvidenceKind: 'MANUAL' },
                  { questionId: 'q2', question: 'NexEdu SQL roadmap fit', desiredEvidenceKind: 'CATALOG_PUBLIC' },
                ],
                queries: ['PostgreSQL 16 clinic booking', 'SQL roadmap'],
                publisherFamilies: ['postgresql-docs'],
                clarificationNeeded: false,
              },
            },
          };
        }
        return {
          status: 'SETTLED',
          result: {
            result: {
              version: 1,
              status: 'COMPLETE',
              summary: 'Use Modular Monolith + PostgreSQL 16.',
              blueprint: {
                researchMode: 'APP_BLUEPRINT',
                projectFrame: {
                  appGoal: 'Clinic booking app',
                  functionalRequirements: ['Booking'],
                  nonFunctionalPriorities: ['ACID'],
                  assumptionsAndConstraints: ['2 beginner devs', '6 weeks'],
                },
                architectureOverview: {
                  patternName: 'Modular Monolith',
                  patternRationale: 'Low ops overhead for 2 devs',
                  componentFlow: ['React -> API -> PostgreSQL'],
                },
                stackRecommendations: [
                  {
                    layer: 'DATABASE',
                    recommendedChoice: 'PostgreSQL 16',
                    fitRationale: 'ACID transactions',
                    tradeoffs: 'Needs SQL migrations',
                    evidenceIds: ['ev-ext-1'],
                  },
                ],
                skillLinks: [
                  {
                    skillName: 'SQL',
                    priority: 'CORE',
                    whyNeeded: 'Relational schema design',
                    catalogStatus: 'SUPPORTED',
                    roadmapOrItemId: 'roadmap-sql',
                    roadmapOrItemTitle: 'SQL',
                    evidenceId: 'ev-cat-1',
                  },
                ],
              },
              findings: [
                {
                  findingId: 'f1',
                  questionId: 'q1',
                  claim: 'PostgreSQL 16 supports ACID booking transactions.',
                  status: 'SUPPORTED',
                  evidenceIds: ['ev-ext-1'],
                  scopeOrVersion: 'PostgreSQL 16',
                },
              ],
              sources: [
                {
                  evidenceId: 'ev-ext-1',
                  publisherKey: 'postgresql-docs',
                  title: 'PostgreSQL 16',
                  url: 'https://www.postgresql.org/docs/16/index.html',
                  retrievedAt: '2026-11-22T00:00:00Z',
                  rightsRef: 'POSTGRESQL_DOC_LICENSE',
                },
                {
                  evidenceId: 'ev-cat-1',
                  publisherKey: 'nexedu-public-catalog',
                  title: 'SQL',
                  url: '/roadmaps/sql',
                  entityId: 'roadmap-sql',
                  retrievedAt: '2026-11-22T00:00:00Z',
                  publishedAtOrVersion: 'SUPPORTED',
                  rightsRef: 'NEXEDU_PUBLIC_CATALOG',
                },
              ],
              conflicts: [],
              limitations: [],
              asOf: new Date().toISOString(),
            },
          },
        };
      }),
    };

    const runner = new ResearchRunnerService(prismaMock as never, capabilityMock as never);
    const outcome = await runner.runClaimed(
      {
        taskId,
        requestId,
        ownerId: 'user-1',
        conversationId: null,
        parentRequestId: null,
        revision: 1,
        workflowEpoch: 1,
        writerGeneration: 1,
        leaseToken: 1,
        profileVersion: 'research-gemini-free-v1',
        deadlineAt: new Date(Date.now() + 120_000),
        input: {
          requestId,
          goal: 'Build a clinic web app for 2 students in 6 weeks',
          seeds: [],
          language: 'vi',
          researchMode: 'APP_BLUEPRINT',
          constraints: { teamSize: '2 students', skillLevel: 'BEGINNER', timeline: '6 weeks' },
          consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
        },
      },
      new AbortController().signal,
      {
        searchIndex: async () => [
          {
            evidenceId: 'ev-ext-1',
            sourceKind: 'EXTERNAL',
            publisherKey: 'postgresql-docs',
            normalizedUrl: 'https://www.postgresql.org/docs/16/index.html',
            title: 'PostgreSQL 16',
            rightsRef: 'POSTGRESQL_DOC_LICENSE',
            score: 80,
          },
        ],
        collectExternal: async () => ({
          evidence: [
            {
              evidenceId: 'ev-ext-1',
              sourceKind: 'EXTERNAL',
              publisherKey: 'postgresql-docs',
              normalizedUrl: 'https://www.postgresql.org/docs/16/index.html',
              title: 'PostgreSQL 16',
              locator: 'heading:PostgreSQL',
              retrievedAt: '2026-11-22T00:00:00Z',
              contentHash: 'e'.repeat(64),
              rightsRef: 'POSTGRESQL_DOC_LICENSE',
              excerpt: 'PostgreSQL 16 provides ACID guarantees.',
              stale: false,
            },
          ],
          failedUrls: [],
          sourceGets: 1,
        }),
        collectCatalog: async () => [
          {
            evidenceId: 'ev-cat-1',
            sourceKind: 'NEXEDU_PUBLIC',
            publisherKey: 'nexedu-public-catalog',
            normalizedUrl: '/roadmaps/sql',
            entityId: 'roadmap-sql',
            title: 'SQL',
            locator: 'catalog:roadmap:roadmap-sql',
            retrievedAt: '2026-11-22T00:00:00Z',
            publishedAtOrVersion: 'SUPPORTED',
            contentHash: 'f'.repeat(64),
            rightsRef: 'NEXEDU_PUBLIC_CATALOG',
            excerpt: 'NexEdu SQL roadmap.',
            stale: false,
          },
        ],
      },
    );

    expect(outcome).toBe('COMPLETED');
    expect(submittedPayloads[0]?.researchMode).toBe('APP_BLUEPRINT');
    expect((submittedPayloads[1]?.evidencePacket as unknown[])?.length).toBe(2);
    expect((savedTerminal?.blueprint as { architectureOverview?: { patternName?: string } })?.architectureOverview?.patternName).toBe('Modular Monolith');
  });

  it('includes researchMode and constraints in requestHash idempotency check (409 on mode change)', async () => {
    const requestId = randomUUID();
    let storedHash: string | null = null;
    let storedOutboxJob: unknown = null;
    const prismaMock = {
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          $executeRaw: vi.fn(async () => 1),
          aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
          researchTask: {
            count: vi.fn(async () => 0),
            findUnique: vi.fn(async () =>
              storedHash
                ? {
                    id: randomUUID(),
                    ownerId: 'user-1',
                    requestId,
                    requestHash: storedHash,
                    conversationId: null,
                    status: 'QUEUED',
                    phase: 'QUEUED',
                    revision: 1,
                    workflowEpoch: 1,
                    handoffStatus: 'NONE',
                    handoffRevision: 0,
                    input: {
                      requestId,
                      goal: 'Build a clinic web app',
                      seeds: [],
                      language: 'vi',
                      researchMode: 'APP_BLUEPRINT',
                      constraints: { timeline: '6 weeks' },
                      consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
                    },
                    result: null,
                    handoff: null,
                    reason: null,
                    acceptedAt: new Date(),
                    updatedAt: new Date(),
                    deadlineAt: new Date(Date.now() + 60_000),
                  }
                : null,
            ),
            findFirst: vi.fn(async () => null),
            create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
              storedHash = data.requestHash as string;
              return {
                id: randomUUID(),
                ownerId: 'user-1',
                requestId,
                requestHash: storedHash,
                conversationId: null,
                status: 'QUEUED',
                phase: 'QUEUED',
                revision: 1,
                backgroundRevision: 1,
                writerGeneration: 1,
                workflowEpoch: 1,
                profileVersion: data.profileVersion,
                handoffStatus: 'NONE',
                handoffRevision: 0,
                input: data.input,
                result: null,
                handoff: null,
                reason: null,
                acceptedAt: new Date(),
                updatedAt: new Date(),
                deadlineAt: data.deadlineAt,
              };
            }),
          },
          aiAgentJobOutbox: {
            createMany: vi.fn(async ({ data }: { data: { id: string; job: unknown } }) => {
              storedOutboxJob = { id: data.id, job: data.job };
              return { count: 1 };
            }),
            findUnique: vi.fn(async () => storedOutboxJob),
          },
        }),
      ),
    };

    vi.stubEnv('NEXEDU_RESEARCH_V2_ENABLED', 'true');
    vi.stubEnv('NEXEDU_RESEARCH_GRAPH_ENABLED', 'true');
    const svc = new ResearchTaskService(prismaMock as never, undefined, {
      evaluateCapabilityRoutes: vi.fn(async () => ({
        routes: [{ profile: { enabled: true, provider: 'deepseek', profileVersion: 'p1', termsVersion: 'v1' }, capacityState: 'AVAILABLE' }],
      })),
    } as never);
    await svc.startResearch(
      'user-1',
      {
        requestId,
        goal: 'Build a clinic web app',
        seeds: [],
        language: 'vi',
        researchMode: 'APP_BLUEPRINT',
        constraints: { timeline: '6 weeks' },
        consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
      },
      { traceId: 'trace-1' },
    );

    await expect(
      svc.startResearch(
        'user-1',
        {
          requestId,
          goal: 'Build a clinic web app',
          seeds: [],
          language: 'vi',
          researchMode: 'TECH_DECISION',
          constraints: { timeline: '6 weeks' },
          consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
        },
        { traceId: 'trace-2' },
      ),
    ).rejects.toMatchObject({ code: 'REQUEST_MISMATCH', statusCode: 409 });
  });

  it('returns research capabilities metadata with backup OFF by default, routeHash when backup ON, zero secrets, and zero G4 jargon in controller', async () => {
    const prismaMock = {
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ state: 'ACTIVE' })) },
    };
    vi.stubEnv('NEXEDU_RESEARCH_V2_ENABLED', 'true');
    vi.stubEnv('NEXEDU_RESEARCH_GRAPH_ENABLED', 'true');
    const svc = new ResearchTaskService(prismaMock as never);
    const controller = new ResearchController(svc);

    const offView = await (svc as any).getCapabilities('user-1', { NODE_ENV: 'development' });
    const parsedOff = researchCapabilityViewV1Schema.parse(offView);
    expect(parsedOff.backup).toEqual({ available: false, profileVersion: null, termsVersion: null, disclosure: null });
    expect(parsedOff.primary.profileVersion).toBe('research-general-v2');
    expect(parsedOff.primary.termsVersion).toBe('research-general-consent-v2');
    expect(parsedOff.approvedPublishers.length).toBeGreaterThanOrEqual(6);

    const onEnv: NodeJS.ProcessEnv = {
      NODE_ENV: 'development',
      CACHE_REDIS_URL: 'redis://localhost:6379',
      DEEPSEEK_API_KEY: 'fixture-deepseek-key-should-never-leak',
      DEEPSEEK_BASE_URL: 'https://api.deepseek.example/v1',
      DEEPSEEK_MODEL: 'deepseek-v4-flash',
      DEEPSEEK_ACCOUNT_ALIAS: 'nexedu-dev-deepseek',
      NEXEDU_GROQ_FREE_TIER_VERIFIED: 'true',
      NEXEDU_GROQ_FREE_TIER_BINDING_SHA256: createHash('sha256').update(JSON.stringify([
        'nexedu-dev-groq', 'openai/gpt-oss-120b', createHash('sha256').update('fixture-groq-key-should-never-leak').digest('hex'),
      ])).digest('hex'),
      NEXEDU_GROQ_ZDR_VERIFIED: 'true',
      NEXEDU_GROQ_QUALIFIED_MODEL: 'openai/gpt-oss-120b',
      NEXEDU_GROQ_RESEARCH_QUALIFIED: 'true',
      NEXEDU_GROQ_ACCOUNT_ALIAS: 'nexedu-dev-groq',
      GROQ_API_KEY: 'fixture-groq-key-should-never-leak',
    };

    const devSpy = vi.spyOn(developmentSessionMod, 'developmentSession').mockReturnValue({
      startsAt: Date.now() - 60_000,
      expiresAt: Date.now() + 300_000,
      isStopped: () => false,
      withinWindow: () => true,
      allows: (actorId: string) => actorId === 'user-1',
      definition: {
        id: AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL.id,
        operational: {
          companion: { model: 'openai/gpt-oss-120b', profileVersion: 'p', termsVersion: 't' },
          operator: { model: 'openai/gpt-oss-120b', profileVersion: 'p', termsVersion: 't' },
        },
      },
    } as any);
    try {
      const onView = await (svc as any).getCapabilities('user-1', onEnv);
      const parsedOn = researchCapabilityViewV1Schema.parse(onView);
      expect(parsedOn.primary.available).toBe(true);
      expect(parsedOn.backup.available).toBe(true);
      expect(parsedOn.backup.profileVersion).toMatch(/^groq-v1@[a-f0-9]{32}$/u);
      expect(parsedOn.backup.termsVersion).toBe('groq-zdr-general-v1');
      expect(parsedOn.backup.disclosure).toBeTruthy();
      const serialized = JSON.stringify(parsedOn);
      expect(serialized).not.toContain('fixture-groq-key-should-never-leak');
      expect(serialized).not.toContain('fixture-deepseek-key-should-never-leak');
      expect(serialized).not.toContain('nexedu-dev-groq');
      expect(serialized).not.toContain('openai/gpt-oss-120b');
      expect(serialized).not.toContain('api.groq.com');
      expect(serialized).not.toContain('api.deepseek.example');

      // Actor denied by developmentSession -> both primary & backup unavailable
      const deniedActorView = await (svc as any).getCapabilities('other-user', onEnv);
      expect(deniedActorView.primary.available).toBe(false);
      expect(deniedActorView.backup.available).toBe(false);

      // NEXEDU_RESEARCH_ENABLED=false disables both primary & backup
      expect(isResearchBackupEnabled({ ...onEnv, NEXEDU_RESEARCH_ENABLED: 'false' })).toBe(false);
      const disabledView = await (svc as any).getCapabilities('user-1', { ...onEnv, NEXEDU_RESEARCH_ENABLED: 'false' });
      expect(disabledView.primary.available).toBe(false);
      expect(disabledView.backup.available).toBe(false);

      // browserLiveSession active disables both primary & backup
      const browserSpy = vi.spyOn(browserLiveSessionMod, 'browserLiveSession').mockReturnValue({} as any);
      try {
        const browserView = await (svc as any).getCapabilities('user-1', onEnv);
        expect(browserView.primary.available).toBe(false);
        expect(browserView.backup.available).toBe(false);
      } finally {
        browserSpy.mockRestore();
      }
    } finally {
      devSpy.mockRestore();
    }

    // Non-operational developmentSession keeps backup unavailable while missing devSession allows Groq ZDR serving backup.
    const nonOpSpy = vi.spyOn(developmentSessionMod, 'developmentSession').mockReturnValueOnce({
      startsAt: Date.now() - 60_000,
      expiresAt: Date.now() + 300_000,
      isStopped: () => false,
      withinWindow: () => true,
      allows: () => true,
      definition: { id: 'non-operational-id' },
    } as any);
    try {
      const nonOpView = await (svc as any).getCapabilities('user-1', onEnv);
      expect(nonOpView.backup.available).toBe(false);
    } finally {
      nonOpSpy.mockRestore();
    }
    const localGroqView = await (svc as any).getCapabilities('user-1', onEnv);
    expect(localGroqView.backup.available).toBe(true);

    const ctrlRes = await (controller as any).getResearchCapabilities({ headers: { 'x-user-id': 'user-1' } });
    expect(ctrlRes.success).toBe(true);
    expect(ctrlRes.code).toBe(200);
    expect(ctrlRes.message).not.toContain('G4');
    expect(ctrlRes.data.limits.maxSeeds).toBe(5);
    expect(ctrlRes.data.limits.maxCustomFields).toBe(8);
  });

  it('accepts 0-5 seeds and 0-8 customFields, strips BiDi/control chars, and rejects 6 seeds, 9 customFields, or empty sanitized customFields (400)', async () => {
    expect(RESEARCH_BOUNDS.maxSeeds).toBe(5);
    expect((RESEARCH_BOUNDS as Record<string, unknown>).maxCustomFields).toBe(8);

    const createdInputs: Array<Record<string, unknown>> = [];
    let storedOutboxJob: unknown = null;
    const prismaMock = {
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          $executeRaw: vi.fn(async () => 1),
          aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
          researchTask: {
            count: vi.fn(async () => 0),
            findUnique: vi.fn(async () => null),
            findFirst: vi.fn(async () => null),
            create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
              createdInputs.push(data.input as Record<string, unknown>);
              return {
                id: randomUUID(),
                ownerId: 'user-1',
                requestId: data.requestId,
                requestHash: data.requestHash,
                conversationId: null,
                status: 'QUEUED',
                phase: 'QUEUED',
                revision: 1,
                backgroundRevision: 1,
                writerGeneration: 1,
                workflowEpoch: 1,
                profileVersion: data.profileVersion,
                handoffStatus: 'NONE',
                handoffRevision: 0,
                input: data.input,
                result: null,
                handoff: null,
                reason: null,
                acceptedAt: new Date(),
                updatedAt: new Date(),
                deadlineAt: data.deadlineAt,
              };
            }),
          },
          aiAgentJobOutbox: {
            createMany: vi.fn(async ({ data }: { data: { id: string; job: unknown } }) => {
              storedOutboxJob = { id: data.id, job: data.job };
              return { count: 1 };
            }),
            findUnique: vi.fn(async () => storedOutboxJob),
          },
        }),
      ),
    };

    vi.stubEnv('NEXEDU_RESEARCH_V2_ENABLED', 'true');
    vi.stubEnv('NEXEDU_RESEARCH_GRAPH_ENABLED', 'true');
    const svc = new ResearchTaskService(prismaMock as never, undefined, {
      evaluateCapabilityRoutes: vi.fn(async () => ({
        routes: [{ profile: { enabled: true, provider: 'deepseek', profileVersion: 'p1', termsVersion: 'v1' }, capacityState: 'AVAILABLE' }],
      })),
    } as never);
    const fiveSeeds = [
      'https://www.postgresql.org/docs/16/index.html',
      'https://nodejs.org/api/http.html',
      'https://react.dev/learn',
      'https://cheatsheetseries.owasp.org/index.html',
      'https://www.rfc-editor.org/rfc/rfc9457.html',
    ];
    const eightCustomFields = [
      { label: ' \u202ENgôn ngữ\u200B\u0007 ', value: '\uFEFFPython\u2066 3.12\u2069 ' },
      { label: 'Nền tảng', value: 'Offline PWA' },
      { label: 'CSDL', value: 'PostgreSQL 16' },
      { label: 'Triển khai', value: 'Single VPS' },
      { label: 'Xác thực', value: 'OAuth2 + JWT' },
      { label: 'Ngân sách', value: '0 VND' },
      { label: 'Thời hạn', value: '6 tuần' },
      { label: 'Ghi chú', value: 'Ưu tiên đơn giản' },
    ];

    const view = await svc.startResearch(
      'user-1',
      {
        requestId: randomUUID(),
        goal: 'Thiết kế hệ thống học tập ngoại tuyến cho nhóm nhỏ',
        seeds: fiveSeeds,
        language: 'vi',
        researchMode: 'APP_BLUEPRINT',
        constraints: {
          appType: 'EdTech PWA',
          customFields: eightCustomFields,
        },
        versionConstraint: 'PostgreSQL 16',
        consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
      },
      { traceId: 'trace-f2-1' },
    );

    expect(createdInputs).toHaveLength(1);
    const savedConstraints = createdInputs[0]!.constraints as {
      appType?: string;
      customFields?: Array<{ label: string; value: string }>;
    };
    expect(savedConstraints.customFields).toHaveLength(8);
    expect(savedConstraints.customFields?.[0]).toEqual({ label: 'Ngôn ngữ', value: 'Python 3.12' });
    expect((view as { inputSnapshot?: unknown }).inputSnapshot).toEqual({
      researchMode: 'APP_BLUEPRINT',
      constraints: {
        appType: 'EdTech PWA',
        customFields: [
          { label: 'Ngôn ngữ', value: 'Python 3.12' },
          ...eightCustomFields.slice(1),
        ],
      },
      seeds: fiveSeeds,
      versionConstraint: 'PostgreSQL 16',
    });

    // Rejects 6 seeds -> 400 INVALID_INPUT
    await expect(
      svc.startResearch(
        'user-1',
        {
          requestId: randomUUID(),
          goal: 'Too many seed URLs',
          seeds: [...fiveSeeds, 'https://www.w3.org/TR/WCAG22/'],
          language: 'vi',
          consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
        },
        { traceId: 'trace-f2-6seeds' },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT', statusCode: 400 });

    // Rejects 9 customFields -> 400 INVALID_INPUT
    await expect(
      svc.startResearch(
        'user-1',
        {
          requestId: randomUUID(),
          goal: 'Too many custom fields',
          seeds: [],
          language: 'vi',
          constraints: {
            customFields: [...eightCustomFields, { label: 'Extra', value: '9th' }],
          },
          consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
        },
        { traceId: 'trace-f2-9fields' },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT', statusCode: 400 });

    // Rejects customField that is empty after BiDi/control stripping
    const emptyAfterStrip = startResearchInputV1Schema.safeParse({
      requestId: randomUUID(),
      goal: 'Strip BiDi only field',
      seeds: [],
      language: 'vi',
      constraints: {
        customFields: [{ label: '\u202E\u200B\u0007  ', value: 'valid' }],
      },
      consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
    });
    expect(emptyAfterStrip.success).toBe(false);
  });

  it('includes customFields in requestHash (409 REQUEST_MISMATCH) and preserves backward compatibility in toResearchView', async () => {
    const requestId = randomUUID();
    let storedRow: Record<string, unknown> | null = null;
    let storedOutboxJob: unknown = null;
    const prismaMock = {
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          $executeRaw: vi.fn(async () => 1),
          aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
          researchTask: {
            count: vi.fn(async () => 0),
            findUnique: vi.fn(async () => storedRow),
            findFirst: vi.fn(async () => null),
            create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
              storedRow = {
                id: randomUUID(),
                ownerId: 'user-1',
                requestId,
                requestHash: data.requestHash,
                conversationId: null,
                status: 'QUEUED',
                phase: 'QUEUED',
                revision: 1,
                backgroundRevision: 1,
                writerGeneration: 1,
                workflowEpoch: 1,
                profileVersion: data.profileVersion,
                handoffStatus: 'NONE',
                handoffRevision: 0,
                input: data.input,
                result: null,
                handoff: null,
                reason: null,
                acceptedAt: new Date(),
                updatedAt: new Date(),
                deadlineAt: data.deadlineAt,
              };
              return storedRow;
            }),
          },
          aiAgentJobOutbox: {
            createMany: vi.fn(async ({ data }: { data: { id: string; job: unknown } }) => {
              storedOutboxJob = { id: data.id, job: data.job };
              return { count: 1 };
            }),
            findUnique: vi.fn(async () => storedOutboxJob),
          },
        }),
      ),
    };

    vi.stubEnv('NEXEDU_RESEARCH_V2_ENABLED', 'true');
    vi.stubEnv('NEXEDU_RESEARCH_GRAPH_ENABLED', 'true');
    const svc = new ResearchTaskService(prismaMock as never, undefined, {
      evaluateCapabilityRoutes: vi.fn(async () => ({
        routes: [{ profile: { enabled: true, provider: 'deepseek', profileVersion: 'p1', termsVersion: 'v1' }, capacityState: 'AVAILABLE' }],
      })),
    } as never);
    const baseReq = {
      requestId,
      goal: 'Build an offline-first EdTech app',
      seeds: ['https://www.postgresql.org/docs/16/index.html'],
      language: 'vi' as const,
      researchMode: 'APP_BLUEPRINT' as const,
      constraints: {
        customFields: [{ label: 'Ngôn ngữ', value: 'Python' }],
      },
      consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true as const },
    };

    const first = await svc.startResearch('user-1', baseReq, { traceId: 'trace-1' });
    const replay = await svc.startResearch('user-1', baseReq, { traceId: 'trace-2' });
    expect(replay.id).toBe(first.id);
    expect((replay as { inputSnapshot?: unknown }).inputSnapshot).toEqual({
      researchMode: 'APP_BLUEPRINT',
      constraints: { customFields: [{ label: 'Ngôn ngữ', value: 'Python' }] },
      seeds: ['https://www.postgresql.org/docs/16/index.html'],
    });

    await expect(
      svc.startResearch(
        'user-1',
        {
          ...baseReq,
          constraints: { customFields: [{ label: 'Ngôn ngữ', value: 'Go' }] },
        },
        { traceId: 'trace-3' },
      ),
    ).rejects.toMatchObject({ code: 'REQUEST_MISMATCH', statusCode: 409 });

    // Historical row with input: null -> valid ResearchViewV1 with inputSnapshot undefined
    const nullInputView = toResearchView({
      id: randomUUID(),
      requestId: randomUUID(),
      conversationId: null,
      status: 'COMPLETED',
      phase: 'TERMINAL',
      revision: 2,
      workflowEpoch: 1,
      handoffStatus: 'NONE',
      handoffRevision: 0,
      input: null,
      result: null,
      handoff: null,
      reason: null,
      acceptedAt: new Date(),
      updatedAt: new Date(),
      deadlineAt: new Date(Date.now() + 60_000),
    });
    expect(researchViewV1Schema.parse(nullInputView)).toBeTruthy();
    expect((nullInputView as { inputSnapshot?: unknown }).inputSnapshot).toBeUndefined();

    // Historical row with minimal legacy input (no researchMode, no constraints, empty seeds)
    const legacyInputView = toResearchView({
      id: randomUUID(),
      requestId: randomUUID(),
      conversationId: null,
      status: 'COMPLETED',
      phase: 'TERMINAL',
      revision: 2,
      workflowEpoch: 1,
      handoffStatus: 'NONE',
      handoffRevision: 0,
      input: {
        requestId: randomUUID(),
        goal: 'Legacy goal',
        seeds: [],
        language: 'en',
        consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
      },
      result: null,
      handoff: null,
      reason: null,
      acceptedAt: new Date(),
      updatedAt: new Date(),
      deadlineAt: new Date(Date.now() + 60_000),
    });
    expect(researchViewV1Schema.parse(legacyInputView)).toBeTruthy();
    expect((legacyInputView as { inputSnapshot?: unknown }).inputSnapshot).toEqual({});
  });
});

describe('WP-F4 Task F4.1 · Handoff evidence coverage & clean copy', () => {
  it('rejects JOIN when comparisonMatrix or databaseAndDataModel cites evidence missing from canonical sources', async () => {
    for (const variant of ['matrix', 'db'] as const) {
      const taskId = randomUUID();
      const convId = randomUUID();
      const parentRequestId = randomUUID();
      const taskUpdates: Array<Record<string, unknown>> = [];
      const result: Record<string, unknown> = {
        version: 1 as const,
        status: 'PARTIAL' as const,
        summary: 'Orphaned citation in extended fields.',
        findings: [],
        sources: [],
        conflicts: [],
        limitations: [],
        asOf: '2026-11-22T00:00:00Z',
      };
      if (variant === 'matrix') {
        result.comparisonMatrix = [
          {
            optionName: 'PostgreSQL 16',
            criteria: [{ criterion: 'ACID', assessment: 'Full ACID', rating: 'STRONG' }],
            bestFor: 'OLTP',
            limitations: 'Server ops',
            evidenceIds: ['ev-orphan-matrix'],
          },
        ];
      } else {
        result.blueprint = {
          researchMode: 'APP_BLUEPRINT',
          projectFrame: {
            appGoal: 'EdTech',
            functionalRequirements: [],
            nonFunctionalPriorities: [],
            assumptionsAndConstraints: [],
          },
          architectureOverview: {
            patternName: 'Monolith',
            patternRationale: 'Simple',
            componentFlow: [],
          },
          stackRecommendations: [],
          databaseAndDataModel: {
            storageStrategy: 'PostgreSQL 16',
            keyEntitiesOrPatterns: ['Users'],
            backupAndIntegrity: 'WAL archiving',
            evidenceIds: ['ev-orphan-db'],
          },
          skillLinks: [],
        };
      }
      const prismaMock = {
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({
          $queryRaw: vi.fn(async () => []),
          aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
          researchTask: {
            findUnique: vi.fn(async () => ({
              id: taskId, ownerId: 'user-1', conversationId: convId, parentRequestId,
              status: 'PARTIAL', handoffStatus: 'PENDING', workflowEpoch: 1, revision: 2,
              handoffRevision: 0, writerGeneration: 1, profileVersion: 'research-gemini-free-v1',
              requestHash: 'b'.repeat(64), resultHash: serviceBodyHash(result), result,
              input: {
                requestId: parentRequestId, goal: 'Check orphan evidence coverage', seeds: [], language: 'vi',
                consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
              },
            })),
            updateMany: vi.fn(async (args: { data: Record<string, unknown> }) => {
              taskUpdates.push(args.data);
              return { count: 1 };
            }),
          },
        })),
      };
      const handoff = new ResearchHandoffService(prismaMock as never);
      const outcome = await handoff.joinResearch({
        schemaVersion: 3, jobId: randomUUID(), kind: 'JOIN_RESEARCH', targetId: taskId,
        targetRevision: 2, deliveryRevision: 1, writerGeneration: 1, workflowEpoch: 1,
        profileVersion: 'research-gemini-free-v1', expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });
      expect(outcome).toBe('REJECTED');
      expect(taskUpdates.some((update) => update.handoffStatus === 'REJECTED')).toBe(true);
    }
  });

  it('produces zero raw enum strings in formatReplySummary and buildCatalogRelatedLearning', async () => {
    const taskId = randomUUID();
    const convId = randomUUID();
    const parentRequestId = randomUUID();
    const createdTurns: Array<{ result: Record<string, unknown> }> = [];
    const result = {
      version: 1 as const,
      status: 'COMPLETE' as const,
      summary: 'Kiến trúc đề xuất cho ứng dụng học tập.',
      blueprint: {
        researchMode: 'APP_BLUEPRINT' as const,
        projectFrame: {
          appGoal: 'Học tập',
          functionalRequirements: ['Auth'],
          nonFunctionalPriorities: ['Security'],
          assumptionsAndConstraints: ['Solo'],
        },
        architectureOverview: {
          patternName: 'Modular Monolith',
          patternRationale: 'Gọn nhẹ',
          componentFlow: ['Web -> API -> PostgreSQL'],
        },
        stackRecommendations: [
          {
            layer: 'FRONTEND' as const,
            recommendedChoice: 'Next.js 16',
            fitRationale: 'SSR tốt',
            tradeoffs: 'Cần Node server',
            evidenceIds: ['ev-pg'],
          },
          {
            layer: 'BACKEND' as const,
            recommendedChoice: 'NestJS',
            fitRationale: 'Cấu trúc rõ',
            tradeoffs: 'Boilerplate',
            evidenceIds: ['ev-pg'],
          },
        ],
        skillLinks: [
          {
            skillName: 'PostgreSQL Basics',
            priority: 'CORE' as const,
            whyNeeded: 'Quản lý dữ liệu',
            catalogStatus: 'SUPPORTED' as const,
            roadmapOrItemId: 'roadmap.backend',
            roadmapOrItemTitle: 'Backend Foundations',
            evidenceId: 'ev-cat',
          },
          {
            skillName: 'React Hooks',
            priority: 'RECOMMENDED' as const,
            whyNeeded: 'Xây dựng UI',
            catalogStatus: 'EXTERNAL_ONLY' as const,
          },
        ],
      },
      findings: [
        {
          findingId: 'f1',
          questionId: 'q1',
          claim: 'PostgreSQL 16 hỗ trợ logical replication.',
          status: 'SUPPORTED' as const,
          evidenceIds: ['ev-pg'],
          scopeOrVersion: '16',
        },
      ],
      sources: [
        {
          evidenceId: 'ev-pg',
          publisherKey: 'postgresql-docs',
          title: 'PostgreSQL 16 Docs',
          url: 'https://www.postgresql.org/docs/16/index.html',
          retrievedAt: '2026-11-22T00:00:00Z',
          rightsRef: 'POSTGRESQL_DOC_LICENSE',
        },
        {
          evidenceId: 'ev-cat',
          publisherKey: 'nexedu-public-catalog',
          title: 'Backend Foundations',
          url: '/roadmaps/backend-foundations',
          entityId: 'roadmap.backend',
          retrievedAt: '2026-11-22T00:00:00Z',
          publishedAtOrVersion: 'SUPPORTED',
          rightsRef: 'NEXEDU_PUBLIC_CATALOG',
        },
      ],
      conflicts: [],
      limitations: [],
      asOf: '2026-11-22T00:00:00Z',
    };

    const prismaMock = {
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({
        $queryRaw: vi.fn(async () => []),
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: {
          findUnique: vi.fn(async () => ({
            id: taskId, ownerId: 'user-1', conversationId: convId, parentRequestId,
            status: 'COMPLETED', handoffStatus: 'PENDING', workflowEpoch: 1, revision: 2,
            handoffRevision: 0, writerGeneration: 1, profileVersion: 'research-gemini-free-v1',
            requestHash: 'b'.repeat(64), resultHash: serviceBodyHash(result), result,
            input: {
              requestId: parentRequestId, goal: 'Build learning app', seeds: [], language: 'vi',
              consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
            },
          })),
          updateMany: vi.fn(async () => ({ count: 1 })),
        },
        learningCompanionConversation: {
          findUnique: vi.fn(async () => ({
            id: convId,
            ownerId: 'user-1',
            revision: 1,
            nextSequence: 2,
            status: 'ACTIVE',
            payloadExpiresAt: new Date(Date.now() + 60_000),
            metadataExpiresAt: new Date(Date.now() + 60_000),
          })),
          update: vi.fn(async () => ({})),
        },
        learningCompanionTurn: {
          findUnique: vi.fn(async () => null),
          create: vi.fn(async ({ data }: { data: { result: Record<string, unknown> } }) => {
            createdTurns.push({ result: data.result });
            return data;
          }),
        },
      })),
    };

    const handoff = new ResearchHandoffService(prismaMock as never);
    const outcome = await handoff.joinResearch({
      schemaVersion: 3, jobId: randomUUID(), kind: 'JOIN_RESEARCH', targetId: taskId,
      targetRevision: 2, deliveryRevision: 1, writerGeneration: 1, workflowEpoch: 1,
      profileVersion: 'research-gemini-free-v1', expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    expect(outcome).toBe('JOINED');
    expect(createdTurns).toHaveLength(1);
    const answerObj = createdTurns[0]!.result.answer as { blocks?: Array<{ text: string }> } | undefined;
    const blocks = answerObj?.blocks ?? [];
    const summaryText = blocks.map((b) => b.text).join('\n');
    expect(summaryText.length).toBeGreaterThan(20);
    for (const rawToken of [
      'APP_BLUEPRINT',
      'FRONTEND',
      'BACKEND',
      'EXTERNAL_ONLY',
      'SUPPORTED',
      'PREVIEW',
      'CORE',
      'RECOMMENDED',
      'POSTGRESQL_DOC_LICENSE',
      'NEXEDU_PUBLIC_CATALOG',
      'postgresql-docs',
      'nexedu-public-catalog',
    ]) {
      expect(summaryText).not.toContain(rawToken);
    }
    const kbObj = createdTurns[0]!.result.knowledgeBundle as { relatedLearning?: Array<{ reason: string }> } | undefined;
    const related = kbObj?.relatedLearning ?? [];
    expect(related.length).toBeGreaterThan(0);
    for (const card of related) {
      expect(card.reason).not.toContain('SUPPORTED');
      expect(card.reason).not.toContain('PREVIEW');
    }
  });

  it('enforces PDF download guard order: 404 wrong owner -> 410 REPORT_EXPIRED (even when result is null) -> 409 REPORT_NOT_READY -> 200 application/pdf', async () => {
    const taskId = randomUUID();
    const convId = randomUUID();
    const now = new Date();
    const future = new Date(now.getTime() + 7 * 86_400_000);
    const past = new Date(now.getTime() - 60_000);

    const validResult = {
      version: 1,
      status: 'COMPLETE',
      summary: 'Tóm tắt kết quả nghiên cứu đã xác minh.',
      findings: [],
      sources: [],
      conflicts: [],
      limitations: [],
      asOf: now.toISOString(),
    };

    const makeRow = (overrides: Record<string, unknown> = {}) => ({
      id: taskId,
      ownerId: 'user-1',
      conversationId: convId,
      status: 'COMPLETED',
      phase: 'TERMINAL',
      input: { goal: 'Nghiên cứu PostgreSQL', language: 'vi', researchMode: 'APP_BLUEPRINT' },
      result: validResult,
      acceptedAt: now,
      updatedAt: now,
      workingExpiresAt: future,
      ...overrides,
    });

    let currentRow: Record<string, unknown> | null = null;
    const prismaMock = {
      researchTask: {
        findFirst: vi.fn(async ({ where }: { where: { id: string; ownerId: string; conversationId?: string } }) => {
          if (!currentRow) return null;
          if (currentRow.id !== where.id || currentRow.ownerId !== where.ownerId) return null;
          if (where.conversationId && currentRow.conversationId !== where.conversationId) return null;
          return currentRow;
        }),
      },
    };

    const service = new ResearchTaskService(prismaMock as never);
    const mockPdfRenderer = {
      renderReportPdf: vi.fn(async () => ({
        buffer: Buffer.from('%PDF-1.3\n%mock', 'ascii'),
        filename: `nexedu-research-${taskId.slice(0, 8)}.pdf`,
      })),
    };
    const controller = new ResearchController(service, mockPdfRenderer as never);

    // 1. Wrong owner -> 404 NOT_FOUND
    currentRow = makeRow();
    await expect(service.getResearchTaskForPdf('other-user', taskId, convId)).rejects.toMatchObject({
      code: 'NOT_FOUND',
      statusCode: 404,
    });

    // 2. Expired workingExpiresAt (> 7d) even with result: null -> 410 REPORT_EXPIRED
    currentRow = makeRow({ workingExpiresAt: past, result: null, status: 'EXPIRED' });
    await expect(service.getResearchTaskForPdf('user-1', taskId, convId)).rejects.toMatchObject({
      code: 'REPORT_EXPIRED',
      statusCode: 410,
    });

    // 3. Active / failed without result -> 409 REPORT_NOT_READY
    currentRow = makeRow({ status: 'PLANNING', result: null });
    await expect(service.getResearchTaskForPdf('user-1', taskId, convId)).rejects.toMatchObject({
      code: 'REPORT_NOT_READY',
      statusCode: 409,
    });

    // 4. Valid COMPLETED task -> 200 application/pdf + security headers
    currentRow = makeRow({ status: 'COMPLETED', result: validResult });
    const resHeaders: Record<string, string> = {};
    let sentBuffer: Buffer | null = null;
    let statusCode = 0;
    const resMock = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      setHeader(name: string, value: string) {
        resHeaders[name.toLowerCase()] = value;
        return this;
      },
      send(body: Buffer) {
        sentBuffer = body;
        return this;
      },
    };

    await controller.getConversationResearchPdf(
      { headers: { 'x-user-id': 'user-1', 'x-trace-id': 'trace-pdf' } },
      convId,
      taskId,
      resMock as never,
    );

    expect(statusCode).toBe(200);
    expect(resHeaders['content-type']).toBe('application/pdf');
    expect(resHeaders['cache-control']).toBe('private, no-store');
    expect(resHeaders['x-content-type-options']).toBe('nosniff');
    expect(resHeaders['content-disposition']).toContain(`nexedu-research-${taskId.slice(0, 8)}.pdf`);
    expect(sentBuffer?.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });

  it('keeps initial V2 journal taskWorkflowEpoch aligned with workflowEpoch=1 even when writerGeneration > 1', async () => {
    let capturedCreateData: any;
    let capturedOutbox: any;
    const prismaMock = {
      $transaction: vi.fn(async (fn: any) => fn(prismaMock)),
      $executeRaw: vi.fn(async () => 1),
      researchTask: {
        count: vi.fn(async () => 0),
        findUnique: vi.fn(async () => null),
        findFirst: vi.fn(async () => null),
        create: vi.fn(async ({ data }: any) => {
          capturedCreateData = data;
          return {
            id: randomUUID(),
            ...data,
            reason: null,
            result: null,
            handoff: null,
            acceptedAt: new Date(),
            updatedAt: new Date(),
          };
        }),
      },
      aiRuntimeAuthority: {
        findUnique: vi.fn(async () => ({ generation: 7, state: 'ACTIVE' })),
      },
      aiAgentJobOutbox: {
        create: vi.fn(async ({ data }: any) => ({ id: randomUUID(), ...data })),
        createMany: vi.fn(async ({ data }: any) => {
          capturedOutbox = Array.isArray(data) ? data[0] : data;
          return { count: 1 };
        }),
        findUnique: vi.fn(async () => capturedOutbox ?? { id: randomUUID(), job: {} }),
      },
    };
    const prevV2 = process.env.NEXEDU_RESEARCH_V2_ENABLED;
    const prevGraph = process.env.NEXEDU_RESEARCH_GRAPH_ENABLED;
    process.env.NEXEDU_RESEARCH_V2_ENABLED = 'true';
    process.env.NEXEDU_RESEARCH_GRAPH_ENABLED = 'true';
    try {
      const svc = new ResearchTaskService(prismaMock as never, undefined, {
        evaluateCapabilityRoutes: vi.fn(async () => ({ routes: [{ profile: { enabled: true, provider: 'deepseek',
          logicalModelId: 'deepseek-v4-flash', profileVersion: 'research-deepseek-v1', termsVersion: 'research-deepseek-terms-v1' } }] })),
      } as never);
      await svc.startResearch(
        'user-v2-epoch',
        {
          requestId: randomUUID(),
          goal: 'Verify PostgreSQL 16 indexing performance against official documentation.',
          seeds: [],
          language: 'en',
          consent: {
            accepted: true,
            termsVersion: 'research-deepseek-terms-v1',
            profileVersion: 'research-deepseek-v1',
          },
        },
        { traceId: 'trace-v2-epoch' },
      );
      expect(capturedCreateData.writerGeneration).toBe(7);
      expect(capturedCreateData.workflowEpoch).toBe(1);
      expect(capturedCreateData.usageJournal.engine).toBe('LANGGRAPH_V2');
      expect(capturedCreateData.usageJournal.providerPin).toBe('deepseek');
      expect(capturedCreateData.usageJournal.taskWorkflowEpoch).toBe(1);
    } finally {
      if (prevV2 === undefined) delete process.env.NEXEDU_RESEARCH_V2_ENABLED;
      else process.env.NEXEDU_RESEARCH_V2_ENABLED = prevV2;
      if (prevGraph === undefined) delete process.env.NEXEDU_RESEARCH_GRAPH_ENABLED;
      else process.env.NEXEDU_RESEARCH_GRAPH_ENABLED = prevGraph;
    }
  });

  it('rejects INVALID and NO_PUBLICATION V4 research rows fail-closed in getResearchTaskForPdf', async () => {
    const taskId = randomUUID();
    const convId = randomUUID();
    const now = new Date();
    const future = new Date(now.getTime() + 86_400_000);
    const asOf = now.toISOString();
    const v4Journal = createInitialLangGraphQualityJournalV2(1, asOf, 'deepseek');
    v4Journal.quality!.brief = {
      version: 1,
      objective: 'Verify V4 PDF gate',
      audience: 'Engineers',
      language: 'en',
      scope: 'V4 integrity',
      exclusions: [],
      assumptions: [],
      deliverables: [{ deliverableId: 'report', title: 'Report' }],
      goals: [{ goalId: 'q1', question: 'What is verified?', priority: 'CORE', answerCriteria: ['Cite official docs'], evidenceNeeds: [], deliverableIds: ['report'] }],
      queryPlan: [{ queryId: 'query-1', goalIds: ['q1'], query: 'official docs', publisherFamilies: ['nodejs-docs'], purpose: 'implementation' }],
    };
    v4Journal.quality!.goalCoverage = [{
      goalId: 'q1',
      evidenceState: 'UNAVAILABLE',
      answerState: 'MISSING',
      evidenceIds: [],
      searchedQueryIds: ['query-1'],
      missingCriteria: ['q1:criterion-1'],
    }];
    const noPubResult = researchResultV1Schema.parse({
      version: 1,
      status: 'INSUFFICIENT_EVIDENCE',
      summary: 'A report could not be finalized within the available research budget.',
      findings: [{ findingId: 'f-1', questionId: 'q1', claim: 'Insufficient evidence', status: 'INSUFFICIENT', evidenceIds: [], scopeOrVersion: 'current', provenance: 'MODEL_KNOWLEDGE_UNVERIFIED' }],
      sources: [],
      conflicts: [],
      limitations: ['No safe synthesis slot remained.'],
      asOf,
      reportMeta: { researchMode: 'GENERAL_RESEARCH', finalizationVersion: 1, provenanceMode: 'MODEL_ONLY_ADVISORY', generatedAt: asOf },
    });
    v4Journal.resultCandidate = noPubResult;

    let currentRow: any;
    const service = new ResearchTaskService({
      researchTask: { findFirst: vi.fn(async () => currentRow) },
    } as never);

    currentRow = {
      id: taskId,
      ownerId: 'user-1',
      conversationId: convId,
      status: 'PARTIAL',
      reason: 'INSUFFICIENT_EVIDENCE',
      input: { goal: 'Verify V4 PDF gate', language: 'en', seeds: [], requestId: randomUUID(), consent: { accepted: true, termsVersion: 'v1', profileVersion: 'v1' } },
      result: noPubResult,
      resultHash: serviceBodyHash(noPubResult),
      usageJournal: v4Journal,
      workingExpiresAt: future,
      acceptedAt: now,
      updatedAt: now,
    };
    expect(classifyResearchPublicationIntegrity({
      taskStatus: currentRow.status,
      taskReason: currentRow.reason,
      result: currentRow.result,
      resultHash: currentRow.resultHash,
      journal: currentRow.usageJournal,
    })).toBe('NO_PUBLICATION');
    await expect(service.getResearchTaskForPdf('user-1', taskId, convId)).rejects.toMatchObject({
      code: 'REPORT_NOT_READY',
      statusCode: 409,
    });

    currentRow = {
      ...currentRow,
      resultHash: 'f'.repeat(64),
    };
    expect(classifyResearchPublicationIntegrity({
      taskStatus: currentRow.status,
      taskReason: currentRow.reason,
      result: currentRow.result,
      resultHash: currentRow.resultHash,
      journal: currentRow.usageJournal,
    })).toBe('INVALID');
    await expect(service.getResearchTaskForPdf('user-1', taskId, convId)).rejects.toMatchObject({
      code: 'REPORT_NOT_READY',
      statusCode: 409,
    });
  });

  it('fails closed when standalone Research admission has no runtime authority row', async () => {
    const createTask = vi.fn(async () => { throw new Error('TASK_WRITE_REACHED'); });
    const createOutbox = vi.fn(async () => ({ count: 1 }));
    const prismaMock: any = {
      $transaction: vi.fn(async (fn: any) => fn(prismaMock)),
      $queryRaw: vi.fn(async () => []),
      $executeRaw: vi.fn(async () => 1),
      researchTask: {
        findUnique: vi.fn(async () => null),
        findFirst: vi.fn(async () => null),
        count: vi.fn(async () => 0),
        create: createTask,
      },
      aiRuntimeAuthority: { findUnique: vi.fn(async () => null) },
      aiAgentJobOutbox: { createMany: createOutbox },
    };
    vi.stubEnv('NEXEDU_RESEARCH_V2_ENABLED', 'true');
    vi.stubEnv('NEXEDU_RESEARCH_GRAPH_ENABLED', 'true');
    const capabilityMock = {
      evaluateCapabilityRoutes: vi.fn(async () => ({ routes: [{
        profile: { enabled: true, provider: 'deepseek', profileVersion: 'research-route-v1', termsVersion: 'research-terms-v1' },
        capacityState: 'AVAILABLE',
      }] })),
    };
    const service = new ResearchTaskService(prismaMock, undefined, capabilityMock as never);

    await expect(service.startResearch('actor-missing-authority', {
      requestId: randomUUID(),
      goal: 'Compare PostgreSQL indexing approaches for time-series data using current official documentation.',
      seeds: [],
      language: 'en',
      consent: { accepted: true, profileVersion: 'research-route-v1', termsVersion: 'research-terms-v1' },
    }, { traceId: 'trace-missing-authority' })).rejects.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });

    expect(createTask).not.toHaveBeenCalled();
    expect(createOutbox).not.toHaveBeenCalled();
  });

  it('probes evaluateCapabilityRoutes before opening the startResearch admission transaction', async () => {
    const events: string[] = [];
    let capturedOutbox: any;
    const prismaMock = {
      $transaction: vi.fn(async (fn: any) => {
        events.push('tx:start');
        return fn(prismaMock);
      }),
      $queryRaw: vi.fn(async () => {
        events.push('lock:authority');
        return [];
      }),
      $executeRaw: vi.fn(async (strings: TemplateStringsArray) => {
        const sql = strings.join('');
        events.push(sql.includes('learning-operator:admission:v1') ? 'lock:operator' : 'lock:research');
        return 1;
      }),
      researchTask: {
        findUnique: vi.fn(async () => null),
        findFirst: vi.fn(async () => null),
        count: vi.fn(async () => 0),
        create: vi.fn(async ({ data }: any) => ({
          id: randomUUID(),
          ...data,
          reason: null,
          result: null,
          handoff: null,
          acceptedAt: new Date(),
          updatedAt: new Date(),
        })),
      },
      aiRuntimeAuthority: {
        findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })),
      },
      aiAgentJobOutbox: {
        createMany: vi.fn(async ({ data }: any) => {
          capturedOutbox = Array.isArray(data) ? data[0] : data;
          return { count: 1 };
        }),
        findUnique: vi.fn(async () => capturedOutbox ?? { id: randomUUID(), job: {} }),
      },
    };
    vi.stubEnv('NEXEDU_RESEARCH_V2_ENABLED', 'true');
    vi.stubEnv('NEXEDU_RESEARCH_GRAPH_ENABLED', 'true');
    const capabilityMock = {
      evaluateCapabilityRoutes: vi.fn(async () => {
        events.push('probe:routes');
        return {
          routes: [{
            profile: {
              enabled: true,
              provider: 'deepseek',
              logicalModelId: 'deepseek-v4-flash',
              profileVersion: 'research-deepseek-v1',
              termsVersion: 'research-deepseek-terms-v1',
            },
          }],
        };
      }),
    };
    const svc = new ResearchTaskService(prismaMock as never, undefined, capabilityMock as never);

    await svc.startResearch(
      'user-pre-tx',
      {
        requestId: randomUUID(),
        goal: 'Compare PostgreSQL indexing strategies for time-series workloads.',
        seeds: [],
        language: 'en',
        consent: {
          accepted: true,
          termsVersion: 'research-deepseek-terms-v1',
          profileVersion: 'research-deepseek-v1',
        },
      },
      { traceId: 'trace-pre-tx' },
    );

    expect(events.indexOf('probe:routes')).toBe(0);
    expect(events.indexOf('tx:start')).toBeGreaterThan(events.indexOf('probe:routes'));
    expect(events.indexOf('lock:authority')).toBeGreaterThan(events.indexOf('tx:start'));
    expect(events.indexOf('lock:authority')).toBeLessThan(events.indexOf('lock:operator'));
    expect(events.indexOf('lock:operator')).toBeLessThan(events.indexOf('lock:research'));
  });

  it('rejects admission when governance changed after the route preflight snapshot', async () => {
    let capturedOutbox: any;
    const createTask = vi.fn(async ({ data }: any) => ({ id: randomUUID(), ...data,
      reason: null, result: null, handoff: null, acceptedAt: new Date(), updatedAt: new Date() }));
    const prismaMock: any = {
      $transaction: vi.fn(async (fn: any) => fn(prismaMock)),
      $executeRaw: vi.fn(async () => 1),
      researchTask: {
        findUnique: vi.fn(async () => null),
        findFirst: vi.fn(async () => null),
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
        create: createTask,
      },
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
      aiGovernanceConfig: { findUnique: vi.fn(async () => ({ revision: 2 })) },
      aiAgentJobOutbox: {
        createMany: vi.fn(async ({ data }: any) => {
          capturedOutbox = Array.isArray(data) ? data[0] : data;
          return { count: 1 };
        }),
        findUnique: vi.fn(async () => capturedOutbox ?? null),
      },
    };
    const capabilityMock = {
      evaluateCapabilityRoutes: vi.fn(async () => ({ governanceRevision: 1, routes: [{
        profile: { enabled: true, provider: 'deepseek', logicalModelId: 'deepseek-v4-flash',
          profileVersion: 'research-route-v1', termsVersion: 'research-terms-v1' },
      }] })),
    };
    vi.stubEnv('NEXEDU_RESEARCH_V2_ENABLED', 'true');
    vi.stubEnv('NEXEDU_RESEARCH_GRAPH_ENABLED', 'true');
    const service = new ResearchTaskService(prismaMock, undefined, capabilityMock as never);

    await expect(service.startResearch('actor-1', {
      requestId: randomUUID(),
      goal: 'Compare PostgreSQL indexing strategies for time-series workloads.',
      seeds: [],
      language: 'en',
      consent: { accepted: true, profileVersion: 'research-route-v1', termsVersion: 'research-terms-v1' },
    }, { traceId: 'trace-stale-route' })).rejects.toMatchObject({ code: 'CONSENT_STALE' });

    expect(prismaMock.aiGovernanceConfig.findUnique).toHaveBeenCalledWith({ where: { id: 'ai' }, select: { revision: true } });
    expect(createTask).not.toHaveBeenCalled();
    expect(prismaMock.aiAgentJobOutbox.createMany).not.toHaveBeenCalled();
  });

  it('uniformly hides foreign Research detail and cancel targets before writes', async () => {
    const taskId = randomUUID();
    const conversationId = randomUUID();
    const findFirst = vi.fn(async () => null);
    const updateMany = vi.fn();
    const svc = new ResearchTaskService({ researchTask: { findFirst, updateMany } } as never);

    await expect(svc.getResearchTask('actor-foreign', taskId, conversationId)).rejects.toMatchObject({
      code: 'NOT_FOUND',
      statusCode: 404,
    });
    await expect(svc.getResearchTask('actor-unknown', taskId, conversationId)).rejects.toMatchObject({
      code: 'NOT_FOUND',
      statusCode: 404,
    });
    await expect(svc.cancelResearchTask('actor-foreign', taskId, {}, conversationId)).rejects.toMatchObject({
      code: 'NOT_FOUND',
      statusCode: 404,
    });

    expect(findFirst).toHaveBeenCalledWith({
      where: { id: taskId, ownerId: 'actor-foreign', conversationId },
      include: { delegation: { select: { originTurnId: true } } },
    });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('retries cancellation after a concurrent claim revision when no revision precondition was supplied', async () => {
    const taskId = randomUUID();
    const now = new Date();
    const initial = { id: taskId, ownerId: 'actor-1', requestId: randomUUID(), conversationId: null,
      status: 'PLANNING', phase: 'PLANNING', revision: 1, workflowEpoch: 1, handoffStatus: 'NONE', handoffRevision: 0,
      input: null, result: null, handoff: null, reason: null, acceptedAt: now, updatedAt: now,
      deadlineAt: new Date(now.getTime() + 60_000) };
    const claimed = { ...initial, revision: 2 };
    const cancelled = { ...initial, status: 'CANCELLED', phase: 'TERMINAL', revision: 3, workflowEpoch: 2,
      handoffStatus: 'NONE' };
    const findFirst = vi.fn().mockResolvedValueOnce(initial).mockResolvedValueOnce(claimed);
    const updateMany = vi.fn()
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });
    const findUnique = vi.fn().mockResolvedValueOnce(cancelled);
    const svc = new ResearchTaskService({ researchTask: {
      findFirst, updateMany, findUnique,
    } } as never);

    await expect(svc.cancelResearchTask('actor-1', taskId, {})).resolves.toMatchObject({ status: 'CANCELLED' });

    expect(updateMany).toHaveBeenCalledTimes(2);
    expect(updateMany.mock.calls[1]?.[0]).toMatchObject({ where: { id: taskId, ownerId: 'actor-1', revision: 2, workflowEpoch: 1 } });
    expect(updateMany.mock.calls[1]?.[0].data).toMatchObject({ workflowEpoch: { increment: 1 }, workerSlot: null, leaseUntil: null });
    expect(findFirst).toHaveBeenLastCalledWith({
      where: { id: taskId, ownerId: 'actor-1' },
      include: { delegation: { select: { originTurnId: true } } },
    });
  });

  it('keeps an explicit stale cancellation revision as a conflict without retrying', async () => {
    const taskId = randomUUID();
    const now = new Date();
    const existing = { id: taskId, ownerId: 'actor-1', status: 'PLANNING', phase: 'PLANNING', revision: 1,
      workflowEpoch: 1, handoffStatus: 'NONE', acceptedAt: now, updatedAt: now, deadlineAt: new Date(now.getTime() + 60_000) };
    const findFirst = vi.fn().mockResolvedValueOnce(existing).mockResolvedValueOnce({ ...existing, revision: 2 });
    const updateMany = vi.fn().mockResolvedValueOnce({ count: 0 });
    const svc = new ResearchTaskService({ researchTask: { findFirst, updateMany } } as never);

    await expect(svc.cancelResearchTask('actor-1', taskId, { expectedRevision: 1 })).rejects.toMatchObject({ code: 'CONFLICT' });

    expect(findFirst).toHaveBeenCalledTimes(2);
    expect(updateMany).toHaveBeenCalledOnce();
  });

  it('supports optional clamped limit parameter on listResearchTasks (1..20, default 20)', async () => {
    const baseTime = Date.now();
    const makeListRow = (idx: number) => ({
      id: randomUUID(),
      requestId: randomUUID(),
      conversationId: null,
      status: 'COMPLETED',
      phase: 'TERMINAL',
      revision: 1,
      workflowEpoch: 1,
      handoffStatus: 'NONE',
      handoffRevision: 0,
      input: { goal: `Goal ${idx}`, language: 'en', seeds: [], requestId: randomUUID(), consent: { accepted: true, termsVersion: 'v1', profileVersion: 'v1' } },
      result: null,
      handoff: null,
      reason: null,
      acceptedAt: new Date(baseTime - idx * 1000),
      updatedAt: new Date(baseTime - idx * 1000),
      deadlineAt: new Date(baseTime + 60_000),
    });
    const findMany = vi.fn(async ({ take }: { take: number }) =>
      Array.from({ length: take }, (_, idx) => makeListRow(idx)),
    );
    const svc = new ResearchTaskService({ researchTask: { findMany } } as never);

    const bounded = await svc.listResearchTasks('user-1', undefined, undefined, 'all', 5);
    expect(findMany).toHaveBeenLastCalledWith(expect.objectContaining({ take: 6 }));
    expect(bounded.items).toHaveLength(5);
    expect(bounded.nextCursor).toBeTruthy();

    await svc.listResearchTasks('user-1', undefined, undefined, 'all', 0);
    expect(findMany).toHaveBeenLastCalledWith(expect.objectContaining({ take: 2 }));

    await svc.listResearchTasks('user-1', undefined, undefined, 'all', 99);
    expect(findMany).toHaveBeenLastCalledWith(expect.objectContaining({ take: 21 }));
  });

  it('uniformly rejects foreign and unknown conversations before listing research tasks', async () => {
    const conversationId = randomUUID();
    const findConversation = vi.fn(async () => null);
    const findMany = vi.fn(async () => []);
    const svc = new ResearchTaskService({
      learningCompanionConversation: { findFirst: findConversation },
      researchTask: { findMany },
    } as never);

    await expect(svc.listResearchTasks('actor-foreign', conversationId)).rejects.toMatchObject({
      code: 'NOT_FOUND',
      statusCode: 404,
    });
    await expect(svc.listResearchTasks('actor-unknown', conversationId)).rejects.toMatchObject({
      code: 'NOT_FOUND',
      statusCode: 404,
    });

    expect(findConversation).toHaveBeenNthCalledWith(1, {
      where: { id: conversationId, ownerId: 'actor-foreign' },
      select: { id: true },
    });
    expect(findConversation).toHaveBeenNthCalledWith(2, {
      where: { id: conversationId, ownerId: 'actor-unknown' },
      select: { id: true },
    });
    expect(findMany).not.toHaveBeenCalled();
  });

  it('allows an owned conversation with an empty Research list', async () => {
    const conversationId = randomUUID();
    const findMany = vi.fn(async () => []);
    const svc = new ResearchTaskService({
      learningCompanionConversation: { findFirst: vi.fn(async () => ({ id: conversationId })) },
      researchTask: { findMany },
    } as never);

    await expect(svc.listResearchTasks('actor-1', conversationId)).resolves.toMatchObject({
      items: [],
      nextCursor: null,
    });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { ownerId: 'actor-1', conversationId },
    }));
  });
});
