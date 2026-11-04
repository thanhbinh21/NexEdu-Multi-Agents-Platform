import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import type { AiCapabilityRequest } from '@lms/types';
import { AiCapabilityService } from '../../src/capabilities/ai-capability.service.js';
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

  let prisma: PrismaService | undefined;
  let service: AiCapabilityService;

  beforeAll(() => {
    prisma = new PrismaService();
    const authority = { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) };
    const transactionProxy = (tx: object) => new Proxy(tx, { get(target, property, receiver) {
      return property === 'aiRuntimeAuthority' ? authority : Reflect.get(target, property, receiver);
    } });
    const databasePort = new Proxy(prisma, { get(target, property, receiver) {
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
    const rows = await prisma.aiProviderRequest.findMany({ where: { callerService: caller, requestId }, select: { id: true } });
    await prisma.aiProviderAttempt.deleteMany({ where: { requestRowId: { in: rows.map((row) => row.id) } } });
    await prisma.aiProviderRequest.deleteMany({ where: { callerService: caller, requestId } });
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
});
