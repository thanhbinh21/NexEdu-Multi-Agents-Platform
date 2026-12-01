import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import {
  AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL,
  RESEARCH_BOUNDS,
  parseAiBackgroundJobEnvelope,
  researchCapabilityViewV1Schema,
  researchViewV1Schema,
  startResearchInputV1Schema,
} from '@lms/types';
import { serviceBodyHash } from '@lms/nestjs-common';
import { ResearchHandoffService } from '../../src/learning-research/research-handoff.service.js';
import { ResearchRunnerService } from '../../src/learning-research/research-runner.service.js';
import { ResearchTaskService, toResearchView } from '../../src/learning-research/research-task.service.js';
import { ResearchController } from '../../src/learning-research/research.controller.js';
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
    const svc = new ResearchTaskService(prismaMock as never);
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

  it('locks runtime authority before the task and rejects a result whose raw payload no longer matches resultHash', async () => {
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
    expect(lockOrder[1]).toContain('research_tasks');
    expect(taskUpdates.some((update) => update.handoffStatus === 'REJECTED')).toBe(true);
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

    const svc = new ResearchTaskService(prismaMock as never);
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
      NEXEDU_AI_HYDROGEN_ROUTING: 'true',
      NEXEDU_GROQ_FREE_TIER_VERIFIED: 'true',
      NEXEDU_GROQ_ZDR_VERIFIED: 'true',
      NEXEDU_GROQ_QUALIFIED_MODEL: 'openai/gpt-oss-120b',
      NEXEDU_GROQ_RESEARCH_QUALIFIED: 'true',
      NEXEDU_GROQ_ACCOUNT_ALIAS: 'nexedu-dev-groq',
      GROQ_API_KEY: 'fixture-groq-key-should-never-leak',
      GEMINI_API_KEY_2: 'fake-gemini-key-2',
      NEXEDU_GEMINI_PROJECTS_JSON: JSON.stringify([
        {
          projectId: 'proj-disabled-1',
          apiKeyEnv: 'GEMINI_API_KEY_1',
          enabled: false,
          verified: true,
          authorized: true,
          freeTier: true,
        },
        {
          projectId: 'proj-enabled-2',
          apiKeyEnv: 'GEMINI_API_KEY_2',
          enabled: true,
          verified: true,
          authorized: true,
          freeTier: true,
          modelLimits: { 'gemini-4-hydrogen': { rpm: 5, tpm: 250_000, rpd: 20 } },
        },
      ]),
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
          companion: { model: 'gemini-3.5-flash-lite', projectId: 'proj-enabled-2', profileVersion: 'p', termsVersion: 't' },
          operator: { model: 'gemini-3.8-flash', projectId: 'proj-enabled-2', profileVersion: 'p', termsVersion: 't' },
        },
      },
    } as any);
    try {
      const onView = await (svc as any).getCapabilities('user-1', onEnv);
      const parsedOn = researchCapabilityViewV1Schema.parse(onView);
      expect(parsedOn.primary.available).toBe(true); // Multi-project [0] disabled, [1] enabled
      expect(parsedOn.backup.available).toBe(true);
      expect(parsedOn.backup.profileVersion).toMatch(/^groq-v1@[a-f0-9]{32}$/u);
      expect(parsedOn.backup.termsVersion).toBe('groq-zdr-general-v1');
      expect(parsedOn.backup.disclosure).toBeTruthy();
      const serialized = JSON.stringify(parsedOn);
      expect(serialized).not.toContain('fixture-groq-key-should-never-leak');
      expect(serialized).not.toContain('nexedu-dev-groq');
      expect(serialized).not.toContain('openai/gpt-oss-120b');
      expect(serialized).not.toContain('api.groq.com');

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

    const svc = new ResearchTaskService(prismaMock as never);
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

    const svc = new ResearchTaskService(prismaMock as never);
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
});
