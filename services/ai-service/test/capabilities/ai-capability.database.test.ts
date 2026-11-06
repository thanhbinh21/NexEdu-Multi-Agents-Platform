import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import type { AiCapabilityRequest } from '@lms/types';
import { AiCapabilityService } from '../../src/capabilities/ai-capability.service.js';
import { GeminiProviderError } from '../../src/infrastructure/llm/gemini-transport.js';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service.js';

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('AI capability request persistence in the owner database', () => {
  const caller = 'wp05-ai-database-test';
  const requestId = randomUUID();
  const input = { prompt: 'Write a short title', schema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] } };
  const request: AiCapabilityRequest = {
    requestId, purpose: 'creator-metadata', resource: { kind: 'COURSE', id: randomUUID() },
    provenance: { source: 'COURSE_FACADE', requestId }, inputHash: serviceBodyHash(input), inputSchema: 'gemini.text.v1',
    dataPolicy: 'GENERAL', consent: { accepted: true, termsVersion: 'disabled-test-v1', profileVersion: 'disabled-test-v1' },
    input, options: { maxOutputTokens: 64 }, deadlineAt: new Date(Date.now() + 30_000).toISOString(),
  };
  const responseRequestId = randomUUID();
  const responseRequest: AiCapabilityRequest = { ...request, requestId: responseRequestId,
    resource: { kind: 'COURSE', id: randomUUID() }, provenance: { source: 'COURSE_FACADE', requestId: responseRequestId },
    consent: { accepted: true, termsVersion: 'fixture-v1', profileVersion: 'fixture-v1' } };

  let prisma: PrismaService | undefined;
  let databasePort: PrismaService;
  let service: AiCapabilityService;

  beforeAll(() => {
    prisma = new PrismaService();
    const authority = { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) };
    const transactionProxy = (tx: object) => new Proxy(tx, { get(target, property, receiver) {
      return property === 'aiRuntimeAuthority' ? authority : Reflect.get(target, property, receiver);
    } });
    databasePort = new Proxy(prisma, { get(target, property, receiver) {
      if (property === 'aiRuntimeAuthority') return authority;
      if (property === '$transaction') return (operation: (tx: unknown) => unknown) => target.$transaction((tx) => operation(transactionProxy(tx)) as never);
      const value = Reflect.get(target, property, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    } }) as PrismaService;
    const profile = { capability: 'creator-metadata', enabled: false, configured: false, provider: 'disabled', model: null,
      projectId: null, apiKey: null, routeVersion: null, profileVersion: 'disabled-test-v1', termsVersion: 'disabled-test-v1',
      policyVersion: 'disabled-test-v1', requiredScope: 'ai:metadata:generate', timeoutMs: 30_000, maxPromptBytes: 24_000,
      maxSchemaBytes: 16_000, maxInputTokens: 0, maxOutputTokens: 0, limits: null,
      pricing: { version: 'disabled-test-v1', inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n, requestMicros: 0n,
        actorDailyUsdMicros: 0n, projectDailyUsdMicros: 0n, globalDailyUsdMicros: 0n }, disclosure: '' };
    const registry = { getCapabilityProfile: vi.fn(() => profile), getCapabilityCandidates: vi.fn(() => [profile]), prepare: vi.fn(), extract: vi.fn() };
    const transport = { countTokens: vi.fn(async () => { throw new Error('must not call provider'); }),
      generate: vi.fn(async () => { throw new Error('must not call provider'); }) };
    service = new AiCapabilityService(databasePort, registry as any, {} as any, transport as any);
  });

  afterAll(async () => {
    if (!prisma) return;
    const requestIds = [requestId, responseRequestId];
    const rows = await prisma.aiProviderRequest.findMany({ where: { callerService: caller, requestId: { in: requestIds } }, select: { id: true } });
    await prisma.aiProviderAttempt.deleteMany({ where: { requestRowId: { in: rows.map((row) => row.id) } } });
    await prisma.aiProviderRequest.deleteMany({ where: { callerService: caller, requestId: { in: requestIds } } });
    await prisma.$disconnect();
  });

  it('persists one caller/request row across concurrent submits and rejects a changed payload', async () => {
    const scopes = ['ai:metadata:generate'];
    await Promise.all([service.submitCapability(caller, request, scopes), service.submitCapability(caller, request, scopes)]);

    const rows = await prisma!.aiProviderRequest.findMany({ where: { callerService: caller, requestId }, include: { attempts: true } });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.status).toBe('FAILED');
    expect(rows[0]!.attempts).toHaveLength(0);
    const replay = await service.submitCapability(caller, { ...request, deadlineAt: new Date(0).toISOString() }, scopes);
    expect(replay).toMatchObject({ requestId, status: 'FAILED', reason: 'UNAVAILABLE' });

    const changedInput = { ...input, prompt: 'A different title' };
    await expect(service.submitCapability(caller, { ...request, input: changedInput, inputHash: serviceBodyHash(changedInput) }, scopes))
      .rejects.toMatchObject({ code: 'REQUEST_MISMATCH', statusCode: 409 });
  });

  it('persists provider HTTP status and SENT certainty while keeping a failed request non-replayable', async () => {
    const profile = { capability: 'creator-metadata', enabled: true, configured: true, provider: 'gemini',
      model: 'gemini-3.5-flash-lite', projectId: 'wp05-synthetic-project', apiKey: 'fixture-only', routeVersion: 'fixture-v1',
      profileVersion: 'fixture-v1', termsVersion: 'fixture-v1', policyVersion: 'fixture-v1', requiredScope: 'ai:metadata:generate',
      timeoutMs: 30_000, maxPromptBytes: 24_000, maxSchemaBytes: 16_000, maxInputTokens: 4_000, maxOutputTokens: 64,
      limits: { rpm: 15, tpm: 250_000, rpd: 500 },
      pricing: { version: 'fixture-v1', inputMicrosPerMillion: 1n, outputMicrosPerMillion: 1n, requestMicros: 0n,
        actorDailyUsdMicros: 1_000_000n, projectDailyUsdMicros: 1_000_000n, globalDailyUsdMicros: 1_000_000n }, disclosure: '' };
    const registry = { getCapabilityCandidates: vi.fn(() => [profile]), getCapabilityProfile: vi.fn(() => profile),
      prepare: vi.fn(() => ({ generationBody: '{}', countTokensBody: '{}', maxOutputTokens: 64 })), extract: vi.fn() };
    const quota = { inspectCapacity: vi.fn(async () => ({ available: true })), reserveCall: vi.fn(async () => ({ reserved: true })),
      recordCooldown: vi.fn(async () => {}) };
    const transport = { countTokens: vi.fn(async () => { throw new GeminiProviderError('COUNT_TOKENS', 503, undefined, 'TRANSIENT_SERVER_ERROR', undefined, [], undefined, undefined, 'SENT'); }),
      generate: vi.fn() };
    const responseService = new AiCapabilityService(databasePort, registry as any, quota as any, transport as any);
    const scopes = ['ai:metadata:generate'];

    const first = await responseService.submitCapability(caller, responseRequest, scopes);
    const replay = await responseService.submitCapability(caller, responseRequest, scopes);
    const row = await prisma!.aiProviderRequest.findUnique({ where: { callerService_requestId: { callerService: caller,
      requestId: responseRequestId } }, include: { attempts: true } });
    const count = row!.attempts.find(attempt => attempt.phase === 'COUNT_TOKENS')!;
    const projection = await responseService.getUsageProjection(caller, responseRequestId);

    expect(first).toMatchObject({ status: 'FAILED', reason: 'UNAVAILABLE', harness: { dispatchCertainty: 'SENT' } });
    expect(replay).toEqual(first);
    expect(row?.attempts).toHaveLength(2);
    expect(count.dispatchState).toBe('UNKNOWN');
    expect(count.outcome).toMatch(new RegExp(`^COUNT_TOKENS_TRANSIENT_SERVER_ERROR_503\\|COOLDOWN_UNTIL=\\d+\\|ORIGIN=GEMINI\\|HOP=AI_GEMINI_TRANSPORT\\|HTTP=503\\|NETWORK=NONE\\|ABORT=NONE\\|ELAPSED_MS=\\d+\\|REMAINING_MS=\\d+\\|REQUEST_ID=${responseRequestId}\\|ATTEMPT_ID=${count.attemptId}\\|CERTAINTY=SENT$`, 'u'));
    expect(projection).toMatchObject({ dispatchCertainty: 'SENT', generateDispatchState: 'NOT_SENT',
      providerFailure: { phase: 'COUNT_TOKENS', category: 'TRANSIENT_SERVER_ERROR', providerStatus: 503 } });
    expect(transport.countTokens).toHaveBeenCalledOnce();
    expect(transport.generate).not.toHaveBeenCalled();
  });
});
